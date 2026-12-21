//! Bearer fund split. 10 basis points, integer.
//!
//! 9_999 atoms is a fee of 9. Under 1_000 atoms the fee is 0.
//! asm/fee_gate.s is this same cut, not a second fee.

pub const FEE_BPS: u64 = 10;

pub fn split_fund(raw: u64) -> Result<(u64, u64), &'static str> {
    if raw == 0 {
        return Err("empty");
    }
    let fee = raw.checked_mul(FEE_BPS).ok_or("overflow")? / 10_000;
    Ok((raw - fee, fee))
}

pub fn fund_steps(dest_exists: bool, fee: u64, fee_exists: bool) -> Vec<&'static str> {
    let mut steps = Vec::new();
    if !dest_exists {
        steps.push("create-dest");
    }
    if fee > 0 && !fee_exists {
        steps.push("create-fee");
    }
    steps.push("transfer-ticket");
    if fee > 0 {
        steps.push("transfer-fee");
    }
    if let (Some(open_at), Some(fee_at)) = (
        steps.iter().position(|step| *step == "create-fee"),
        steps.iter().position(|step| *step == "transfer-fee"),
    ) {
        if open_at > fee_at {
            panic!("fee before create");
        }
    }
    steps
}

pub fn witness(status: Option<&str>, err: bool, answered: bool) -> &'static str {
    if !answered {
        return "confirming";
    }
    if err {
        return "failed";
    }
    if status == Some("confirmed") || status == Some("finalized") {
        return "final";
    }
    "confirming"
}

/// Host interpreter for treasury/asm/fee_gate.s. Returns (code, fee, ticket).
pub fn run_fee_gate(raw: u64) -> (u64, u64, u64) {
    let program = include_str!("../../treasury/asm/fee_gate.s");
    let mut r = [0u64; 4];
    r[1] = raw;
    let lines: Vec<&str> = program
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && !line.starts_with('#'))
        .collect();
    let mut pc = 0usize;
    for _ in 0..32 {
        let line = lines[pc];
        if line == "exit" {
            return (r[0], r[2], r[3]);
        }
        if let Some(rest) = line.strip_prefix("jeq r1, 0, +") {
            let skip: usize = rest.parse().expect("skip");
            pc = if r[1] == 0 { pc + 1 + skip } else { pc + 1 };
            continue;
        }
        if let Some(rest) = line.strip_prefix("mov64 ") {
            let (dst, src) = rest.split_once(", ").expect("mov");
            let di = reg(dst);
            r[di] = if let Some(num) = src.strip_prefix('r') {
                r[num.parse::<usize>().expect("reg")]
            } else {
                src.parse().expect("imm")
            };
        } else if let Some(rest) = line.strip_prefix("mul64 ") {
            let (dst, src) = rest.split_once(", ").expect("mul");
            let di = reg(dst);
            r[di] = r[di].wrapping_mul(src.parse().expect("imm"));
        } else if let Some(rest) = line.strip_prefix("div64 ") {
            let (dst, src) = rest.split_once(", ").expect("div");
            let di = reg(dst);
            r[di] /= src.parse::<u64>().expect("imm");
        } else if let Some(rest) = line.strip_prefix("sub64 ") {
            let (dst, src) = rest.split_once(", ").expect("sub");
            let di = reg(dst);
            r[di] = r[di].wrapping_sub(r[reg(src)]);
        } else {
            panic!("unknown op {line}");
        }
        pc += 1;
    }
    panic!("fee gate did not exit");
}

fn reg(name: &str) -> usize {
    name.trim_start_matches('r').parse().expect("reg")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn split_fund_locks_ten_bps_and_empty() {
        assert_eq!(split_fund(9999), Ok((9990, 9)));
        assert_eq!(split_fund(999), Ok((999, 0)));
        assert!(split_fund(0).is_err());
    }

    #[test]
    fn the_assembly_matches_the_integer_cut() {
        for raw in [1u64, 999, 1_000, 9_999, 10_000, 1_000_000] {
            let (ticket, fee) = split_fund(raw).unwrap();
            let (code, asm_fee, asm_ticket) = run_fee_gate(raw);
            assert_eq!(code, 0);
            assert_eq!(asm_fee, fee);
            assert_eq!(asm_ticket, ticket);
            assert_eq!(asm_ticket + asm_fee, raw);
        }
        assert_eq!(split_fund(9_999).unwrap(), (9_990, 9));
        assert_eq!(split_fund(999).unwrap(), (999, 0));
        assert_eq!(run_fee_gate(0).0, 1);
        let fresh = fund_steps(false, 9, false);
        let open_at = fresh.iter().position(|step| *step == "create-fee").unwrap();
        let fee_at = fresh.iter().position(|step| *step == "transfer-fee").unwrap();
        assert!(open_at < fee_at);
        assert!(!fund_steps(true, 0, true).contains(&"create-fee"));
        assert_eq!(witness(None, false, false), "confirming");
        assert_eq!(witness(Some("processed"), false, true), "confirming");
        assert_eq!(witness(Some("finalized"), false, true), "final");
        assert_eq!(witness(Some("confirmed"), true, true), "failed");
    }
}
