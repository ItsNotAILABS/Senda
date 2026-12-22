//! SENDA-BILL-1. Seven lines, in this order, in every language.

use sha2::{Digest, Sha512};

pub const SCHEMA: &str = "SENDA-BILL-1";
pub fn genesis() -> String {
    "0".repeat(128)
}
const ALPH: &[u8; 58] = b"123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

pub fn b58decode(text: &str) -> Result<Vec<u8>, &'static str> {
    if text.is_empty() {
        return Err("base58");
    }
    let mut result = vec![0u8];
    for c in text.bytes() {
        let val = ALPH.iter().position(|byte| *byte == c).ok_or("base58")?;
        let mut carry = val;
        for byte in result.iter_mut() {
            carry += (*byte as usize) * 58;
            *byte = (carry % 256) as u8;
            carry /= 256;
        }
        while carry > 0 {
            result.push((carry % 256) as u8);
            carry /= 256;
        }
    }
    let zeros = text.bytes().take_while(|byte| *byte == b'1').count();
    let mut out = vec![0u8; zeros];
    out.extend(result.into_iter().rev().skip_while(|byte| *byte == 0));
    Ok(out)
}

pub fn b58encode(raw: &[u8]) -> String {
    let zeros = raw.iter().take_while(|byte| **byte == 0).count();
    let mut digits = raw[zeros..].to_vec();
    let mut out = Vec::new();
    while !digits.is_empty() {
        let mut rem = 0u32;
        let mut next = Vec::new();
        for byte in digits {
            let acc = rem * 256 + byte as u32;
            let quot = acc / 58;
            rem = acc % 58;
            if !next.is_empty() || quot != 0 {
                next.push(quot as u8);
            }
        }
        out.push(ALPH[rem as usize] as char);
        digits = next;
    }
    format!("{}{}", "1".repeat(zeros), out.into_iter().rev().collect::<String>())
}

pub fn atoms_from_usd(usd: &str) -> Result<String, &'static str> {
    let text = usd.trim();
    if text.is_empty() || text.starts_with('-') || text.matches('.').count() > 1 {
        return Err("amount");
    }
    let (whole, frac) = match text.split_once('.') {
        Some((whole, frac)) => {
            if frac.is_empty() || frac.len() > 2 || !frac.bytes().all(|byte| byte.is_ascii_digit()) {
                return Err("amount");
            }
            (whole, frac)
        }
        None => (text, ""),
    };
    if whole.is_empty() || !whole.bytes().all(|byte| byte.is_ascii_digit()) {
        return Err("amount");
    }
    let frac = format!("{frac:0<2}");
    let cents = whole.parse::<u64>().map_err(|_| "amount")? * 100 + frac.parse::<u64>().map_err(|_| "amount")?;
    if !(1..=10_000).contains(&cents) {
        return Err("amount");
    }
    Ok((cents * 10_000).to_string())
}

fn field(text: &str, size: usize) -> Result<String, &'static str> {
    let raw = b58decode(text.trim())?;
    if raw.len() != size {
        return Err("base58");
    }
    Ok(b58encode(&raw))
}

pub fn bill(kind: &str, agent: &str, pay_to: &str, amount: &str, resource: &str, transaction: &str) -> Result<String, &'static str> {
    if kind != "platform" && kind != "third-party" {
        return Err("kind");
    }
    let name = agent.trim();
    if name.is_empty() || name.len() > 48 || !name.bytes().all(|byte| (32..=126).contains(&byte)) {
        return Err("agent");
    }
    let pay = field(pay_to, 32).map_err(|_| "payee")?;
    if amount.is_empty() || amount.starts_with('0') || !amount.bytes().all(|byte| byte.is_ascii_digit()) {
        return Err("amount");
    }
    let atoms: u64 = amount.parse().map_err(|_| "amount")?;
    if !(10_000..=100_000_000).contains(&atoms) || atoms % 10_000 != 0 {
        return Err("amount");
    }
    let path = resource.trim();
    if !path.starts_with('/') || path.len() < 2 || path.len() > 64 || path.bytes().any(|byte| byte.is_ascii_whitespace()) {
        return Err("resource");
    }
    let tx_clean = transaction.trim();
    let signature = if tx_clean.is_empty() {
        String::new()
    } else if tx_clean.len() == 64 && tx_clean.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f')) {
        tx_clean.to_string()
    } else {
        field(tx_clean, 64).map_err(|_| "signature")?
    };
    Ok(format!("{SCHEMA}\n{kind}\n{name}\n{pay}\n{amount}\n{path}\n{signature}"))
}

pub fn entry_hash(n: u64, prev: &str, body: &str) -> Result<String, &'static str> {
    if n < 1 || prev.len() != 128 {
        return Err("link");
    }
    let text = format!("{n}\n{prev}\n{body}");
    Ok(hex(&Sha512::digest(text.as_bytes())))
}

pub fn checkpoint_due(n: u64) -> bool {
    n > 0 && n % 100 == 0
}

pub fn verify_chain(rows: &[(u64, &str, &str, &str)]) -> Result<(), &'static str> {
    let mut prev = genesis();
    for (n, link, body, hash) in rows {
        if *n < 1 || *link != prev {
            return Err("link");
        }
        bill_ok(body)?;
        let next = entry_hash(*n, link, body)?;
        if next != *hash {
            return Err("hash");
        }
        prev = next;
    }
    Ok(())
}

fn bill_ok(body: &str) -> Result<(), &'static str> {
    let lines: Vec<&str> = body.split('\n').collect();
    if lines.len() != 7 || lines[0] != SCHEMA {
        return Err("schema");
    }
    let written = bill(lines[1], lines[2], lines[3], lines[4], lines[5], lines[6])?;
    if written != body {
        return Err("canonical");
    }
    Ok(())
}

fn hex(bytes: &[u8]) -> String {
    const DIGITS: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        out.push(DIGITS[(byte >> 4) as usize] as char);
        out.push(DIGITS[(byte & 0x0f) as usize] as char);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_dollar_is_one_million_atoms_and_the_mint_is_32_bytes() {
        assert_eq!(atoms_from_usd("1.00").unwrap(), "1000000");
        assert_eq!(atoms_from_usd("0.10").unwrap(), "100000");
        assert!(atoms_from_usd("100.01").is_err());
        let mint = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
        assert_eq!(b58decode(mint).unwrap().len(), 32);
        assert_eq!(b58encode(&b58decode(mint).unwrap()), mint);
        let body = bill("platform", "Desk", mint, "1000000", "/agents", "").unwrap();
        assert_eq!(
            entry_hash(1, &genesis(), &body).unwrap(),
            "ec82887b416463d9fbca755ebf5dc90a8b97cb6fee8cd9ed08fa1f90baa5442b5ed732824c2c13007298b3b4f4d69de746a45e81d8d44b7ed634d0ca4ecd1a69"
        );
        let first = entry_hash(1, &genesis(), &body).unwrap();
        let outside = bill("third-party", "Outside", mint, "100000", "/agents", "").unwrap();
        let second = entry_hash(2, &first, &outside).unwrap();
        assert!(verify_chain(&[(1, &genesis(), &body, &first), (2, &first, &outside, &second)]).is_ok());
        assert!(verify_chain(&[(2, &"1".repeat(128), &outside, &second)]).is_err());
        assert!(!checkpoint_due(99));
        assert!(checkpoint_due(100));
    }
}
