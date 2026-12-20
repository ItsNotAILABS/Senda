//! What cannot change while outside money is in the vault, and what can change after the unlock wait.

pub const LOCKUP_SECONDS: i64 = 604_800;
pub const ENTRY_FEE_BPS: u16 = 25;
pub const EXIT_FEE_BPS: u16 = 25;
pub const PERF_FEE_BPS: u16 = 1_000;
pub const BPS: u128 = 10_000;
pub const V_SHARES: u128 = 1_000_000;
pub const V_ASSETS: u128 = 1_000_000;
pub const MAX_DESKS: u64 = 8;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum Rule {
    ZeroWithdraw = 1,
    ShareMath = 2,
    RedeemRight = 3,
    OracleGate = 4,
    Desks = 5,
    Venues = 6,
    RiskLimits = 7,
    FutureFees = 8,
    Drawdown = 9,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Class {
    Locked,
    Timelock,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Terms {
    pub entry_fee_bps: u16,
    pub exit_fee_bps: u16,
    pub perf_fee_bps: u16,
    pub max_leverage_bps: u16,
    pub drawdown_limit_bps: u16,
    pub desk_count: u8,
    pub venue_count: u8,
    pub lockup_seconds: i64,
    pub shares: u128,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Proposal {
    pub rule: Rule,
    pub value: u64,
    pub proposed_ts: i64,
    pub eta: i64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MandateError {
    Immutable,
    Lockup,
    Clock,
    TooSoon,
    DeskCap,
    Fee,
    Zero,
    TraderWithdraw,
    Unknown,
}

pub fn classify(rule: Rule) -> Class {
    match rule {
        Rule::ZeroWithdraw | Rule::ShareMath | Rule::RedeemRight | Rule::OracleGate => Class::Locked,
        Rule::Desks | Rule::Venues | Rule::RiskLimits | Rule::FutureFees | Rule::Drawdown => Class::Timelock,
    }
}

pub fn opening_terms() -> Terms {
    Terms {
        entry_fee_bps: ENTRY_FEE_BPS,
        exit_fee_bps: EXIT_FEE_BPS,
        perf_fee_bps: PERF_FEE_BPS,
        max_leverage_bps: 20_000,
        drawdown_limit_bps: 2_000,
        desk_count: 0,
        venue_count: 0,
        lockup_seconds: LOCKUP_SECONDS,
        shares: 0,
    }
}

pub fn propose(rule: Rule, value: u64, now: i64, lockup_seconds: i64) -> Result<Proposal, MandateError> {
    if classify(rule) == Class::Locked {
        return Err(MandateError::Immutable);
    }
    if lockup_seconds < LOCKUP_SECONDS {
        return Err(MandateError::Lockup);
    }
    if rule == Rule::Desks && value > MAX_DESKS {
        return Err(MandateError::DeskCap);
    }
    if rule == Rule::Venues && value > 3 {
        return Err(MandateError::DeskCap);
    }
    if rule == Rule::FutureFees && (value & 0xffff) > u64::from(u16::MAX) {
        return Err(MandateError::Fee);
    }
    if rule == Rule::FutureFees && ((value >> 16) & 0xff) > 2 {
        return Err(MandateError::Fee);
    }
    if rule == Rule::FutureFees && (value & 0xffff) > 10_000 {
        return Err(MandateError::Fee);
    }
    let eta = now.checked_add(lockup_seconds).ok_or(MandateError::Clock)?;
    Ok(Proposal { rule, value, proposed_ts: now, eta })
}

pub fn execute(terms: &mut Terms, proposal: Proposal, now: i64) -> Result<(), MandateError> {
    if classify(proposal.rule) == Class::Locked {
        return Err(MandateError::Immutable);
    }
    if now < proposal.eta {
        return Err(MandateError::TooSoon);
    }
    if proposal.eta.saturating_sub(proposal.proposed_ts) < LOCKUP_SECONDS {
        return Err(MandateError::Lockup);
    }
    let before = terms.shares;
    match proposal.rule {
        Rule::Desks => terms.desk_count = proposal.value as u8,
        Rule::Venues => terms.venue_count = proposal.value as u8,
        Rule::RiskLimits => terms.max_leverage_bps = proposal.value as u16,
        Rule::Drawdown => terms.drawdown_limit_bps = proposal.value as u16,
        Rule::FutureFees => {
            let bps = (proposal.value & 0xffff) as u16;
            match (proposal.value >> 16) & 0xff {
                0 => terms.entry_fee_bps = bps,
                1 => terms.exit_fee_bps = bps,
                _ => terms.perf_fee_bps = bps,
            }
        }
        _ => return Err(MandateError::Unknown),
    }
    if terms.shares != before {
        return Err(MandateError::Immutable);
    }
    Ok(())
}

pub fn shares_for_deposit(gross_in: u64, entry_fee_bps: u16, total_shares: u128, total_nav: u128) -> Result<u128, MandateError> {
    if u128::from(entry_fee_bps) > BPS {
        return Err(MandateError::Fee);
    }
    let net = u128::from(gross_in) * (BPS - u128::from(entry_fee_bps)) / BPS;
    let shares = net
        .checked_mul(total_shares.checked_add(V_SHARES).ok_or(MandateError::Clock)?)
        .ok_or(MandateError::Clock)?
        / total_nav.checked_add(V_ASSETS).ok_or(MandateError::Clock)?;
    if shares == 0 {
        return Err(MandateError::Zero);
    }
    Ok(shares)
}

pub fn may_claim(now: i64, unlock_ts: i64) -> bool {
    now >= unlock_ts
}

pub fn can_exit_before(now: i64, eta: i64) -> bool {
    now < eta
}

pub fn authorize_desk(withdraw: bool) -> Result<(), MandateError> {
    if withdraw {
        Err(MandateError::TraderWithdraw)
    } else {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn locked_rules_never_propose() {
        for rule in [Rule::ZeroWithdraw, Rule::ShareMath, Rule::RedeemRight, Rule::OracleGate] {
            assert_eq!(propose(rule, 1, 0, LOCKUP_SECONDS), Err(MandateError::Immutable));
        }
    }

    #[test]
    fn a_change_waits_the_full_unlock() {
        assert_eq!(propose(Rule::Desks, 1, 10, LOCKUP_SECONDS - 1), Err(MandateError::Lockup));
        let proposal = propose(Rule::RiskLimits, 15_000, 10, LOCKUP_SECONDS).unwrap();
        let mut terms = opening_terms();
        assert_eq!(execute(&mut terms, proposal, proposal.eta - 1), Err(MandateError::TooSoon));
        execute(&mut terms, proposal, proposal.eta).unwrap();
        assert_eq!(terms.max_leverage_bps, 15_000);
        assert!(can_exit_before(proposal.eta - 1, proposal.eta));
        assert!(!can_exit_before(proposal.eta, proposal.eta));
    }

    #[test]
    fn a_short_wait_cannot_be_executed() {
        let mut proposal = propose(Rule::Desks, 1, 0, LOCKUP_SECONDS).unwrap();
        proposal.eta = proposal.proposed_ts + LOCKUP_SECONDS - 1;
        let mut terms = opening_terms();
        assert_eq!(execute(&mut terms, proposal, proposal.eta), Err(MandateError::Lockup));
    }

    #[test]
    fn fee_change_does_not_rewrite_shares() {
        let mut terms = opening_terms();
        terms.shares = 4_000_000;
        let proposal = propose(Rule::FutureFees, 50, 0, LOCKUP_SECONDS).unwrap();
        execute(&mut terms, proposal, proposal.eta).unwrap();
        assert_eq!(terms.entry_fee_bps, 50);
        assert_eq!(terms.shares, 4_000_000);
    }

    #[test]
    fn fee_above_one_hundred_percent_is_rejected() {
        assert_eq!(propose(Rule::FutureFees, 10_001, 0, LOCKUP_SECONDS), Err(MandateError::Fee));
    }

    #[test]
    fn eighth_desk_fits_and_the_ninth_does_not() {
        assert!(propose(Rule::Desks, 8, 0, LOCKUP_SECONDS).is_ok());
        assert_eq!(propose(Rule::Desks, 9, 0, LOCKUP_SECONDS), Err(MandateError::DeskCap));
    }

    #[test]
    fn a_desk_key_cannot_withdraw() {
        assert_eq!(authorize_desk(true), Err(MandateError::TraderWithdraw));
        assert!(authorize_desk(false).is_ok());
    }

    #[test]
    fn first_deposit_uses_the_virtual_offset() {
        let shares = shares_for_deposit(1_000_000, 25, 0, 0).unwrap();
        assert_eq!(shares, 997_500);
    }

    #[test]
    fn a_donation_cannot_mint_the_vault_for_one_atom() {
        assert_eq!(shares_for_deposit(1, 25, 0, 1_000_000_000_000), Err(MandateError::Zero));
    }

    #[test]
    fn a_claim_waits_seven_days() {
        assert!(!may_claim(100, 100 + LOCKUP_SECONDS));
        assert!(may_claim(100 + LOCKUP_SECONDS, 100 + LOCKUP_SECONDS));
    }
}
