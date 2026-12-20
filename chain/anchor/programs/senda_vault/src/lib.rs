//! Source program. Not deployed. A locked rule cannot be proposed. A desk key cannot withdraw.

use anchor_lang::prelude::*;
use vault_mandate::{authorize_desk, execute, propose, MandateError, Proposal, Rule, Terms, LOCKUP_SECONDS};

declare_id!("GWVRxi8nT7WvSTzFNNzUduFgM32kmvrnVexhTwP79eYk");

#[program]
pub mod senda_vault {
    use super::*;

    pub fn initialize_vault(ctx: Context<InitializeVault>, lockup_seconds: i64) -> Result<()> {
        require!(lockup_seconds >= LOCKUP_SECONDS, VaultError::Lockup);
        let vault = &mut ctx.accounts.vault;
        let open = vault_mandate::opening_terms();
        vault.bump = ctx.bumps.vault;
        vault.governance = ctx.accounts.governance.key();
        vault.entry_fee_bps = open.entry_fee_bps;
        vault.exit_fee_bps = open.exit_fee_bps;
        vault.perf_fee_bps = open.perf_fee_bps;
        vault.max_leverage_bps = open.max_leverage_bps;
        vault.drawdown_limit_bps = open.drawdown_limit_bps;
        vault.desk_count = 0;
        vault.venue_count = 0;
        vault.lockup_seconds = lockup_seconds;
        vault.proposal_nonce = 0;
        vault.paused = false;
        Ok(())
    }

    pub fn propose_amendment(ctx: Context<ProposeAmendment>, rule: u8, value: u64) -> Result<()> {
        let vault = &ctx.accounts.vault;
        let now = Clock::get()?.unix_timestamp;
        let proposal = propose(rule_of(rule)?, value, now, vault.lockup_seconds).map_err(map_err)?;
        let row = &mut ctx.accounts.amendment;
        row.bump = ctx.bumps.amendment;
        row.vault = vault.key();
        row.rule = rule;
        row.value = proposal.value;
        row.proposed_ts = proposal.proposed_ts;
        row.eta_ts = proposal.eta;
        row.executed = false;
        ctx.accounts.vault.proposal_nonce = ctx.accounts.vault.proposal_nonce.wrapping_add(1);
        Ok(())
    }

    pub fn execute_amendment(ctx: Context<ExecuteAmendment>) -> Result<()> {
        let row = &mut ctx.accounts.amendment;
        require!(!row.executed, VaultError::Done);
        let mut terms = terms_of(&ctx.accounts.vault);
        let proposal = Proposal {
            rule: rule_of(row.rule)?,
            value: row.value,
            proposed_ts: row.proposed_ts,
            eta: row.eta_ts,
        };
        execute(&mut terms, proposal, Clock::get()?.unix_timestamp).map_err(map_err)?;
        write_terms(&mut ctx.accounts.vault, &terms);
        row.executed = true;
        Ok(())
    }

    /// `withdraw` true is rejected. False does not send a swap. The venue CPI is not in this build.
    pub fn execute_desk_trade(_ctx: Context<DeskTrade>, withdraw: bool) -> Result<()> {
        authorize_desk(withdraw).map_err(map_err)?;
        err!(VaultError::NoVenue)
    }
}

fn rule_of(code: u8) -> Result<Rule> {
    match code {
        1 => Ok(Rule::ZeroWithdraw),
        2 => Ok(Rule::ShareMath),
        3 => Ok(Rule::RedeemRight),
        4 => Ok(Rule::OracleGate),
        5 => Ok(Rule::Desks),
        6 => Ok(Rule::Venues),
        7 => Ok(Rule::RiskLimits),
        8 => Ok(Rule::FutureFees),
        9 => Ok(Rule::Drawdown),
        _ => err!(VaultError::Unknown),
    }
}

fn terms_of(vault: &VaultMandate) -> Terms {
    Terms {
        entry_fee_bps: vault.entry_fee_bps,
        exit_fee_bps: vault.exit_fee_bps,
        perf_fee_bps: vault.perf_fee_bps,
        max_leverage_bps: vault.max_leverage_bps,
        drawdown_limit_bps: vault.drawdown_limit_bps,
        desk_count: vault.desk_count,
        venue_count: vault.venue_count,
        lockup_seconds: vault.lockup_seconds,
        shares: 0,
    }
}

fn write_terms(vault: &mut VaultMandate, terms: &Terms) {
    vault.entry_fee_bps = terms.entry_fee_bps;
    vault.exit_fee_bps = terms.exit_fee_bps;
    vault.perf_fee_bps = terms.perf_fee_bps;
    vault.max_leverage_bps = terms.max_leverage_bps;
    vault.drawdown_limit_bps = terms.drawdown_limit_bps;
    vault.desk_count = terms.desk_count;
    vault.venue_count = terms.venue_count;
}

fn map_err(err: MandateError) -> Error {
    match err {
        MandateError::Immutable => error!(VaultError::Immutable),
        MandateError::Lockup => error!(VaultError::Lockup),
        MandateError::TooSoon => error!(VaultError::TooSoon),
        MandateError::DeskCap => error!(VaultError::DeskCap),
        MandateError::Fee => error!(VaultError::Fee),
        MandateError::TraderWithdraw => error!(VaultError::TraderWithdraw),
        MandateError::Zero => error!(VaultError::Zero),
        MandateError::Clock | MandateError::Unknown => error!(VaultError::Unknown),
    }
}

#[derive(Accounts)]
pub struct InitializeVault<'info> {
    #[account(mut)]
    pub governance: Signer<'info>,
    #[account(init, payer = governance, space = 8 + VaultMandate::SIZE, seeds = [b"vault", governance.key().as_ref()], bump)]
    pub vault: Account<'info, VaultMandate>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ProposeAmendment<'info> {
    #[account(mut)]
    pub governance: Signer<'info>,
    #[account(mut, has_one = governance)]
    pub vault: Account<'info, VaultMandate>,
    #[account(init, payer = governance, space = 8 + Amendment::SIZE, seeds = [b"amend", vault.key().as_ref(), &vault.proposal_nonce.to_le_bytes()], bump)]
    pub amendment: Account<'info, Amendment>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ExecuteAmendment<'info> {
    pub governance: Signer<'info>,
    #[account(mut, has_one = governance)]
    pub vault: Account<'info, VaultMandate>,
    #[account(mut, has_one = vault)]
    pub amendment: Account<'info, Amendment>,
}

#[derive(Accounts)]
pub struct DeskTrade<'info> {
    pub delegate: Signer<'info>,
    pub vault: Account<'info, VaultMandate>,
}

#[account]
pub struct VaultMandate {
    pub bump: u8,
    pub governance: Pubkey,
    pub entry_fee_bps: u16,
    pub exit_fee_bps: u16,
    pub perf_fee_bps: u16,
    pub max_leverage_bps: u16,
    pub drawdown_limit_bps: u16,
    pub desk_count: u8,
    pub venue_count: u8,
    pub lockup_seconds: i64,
    pub proposal_nonce: u64,
    pub paused: bool,
}

impl VaultMandate {
    pub const SIZE: usize = 1 + 32 + 2 + 2 + 2 + 2 + 2 + 1 + 1 + 8 + 8 + 1;
}

#[account]
pub struct Amendment {
    pub bump: u8,
    pub vault: Pubkey,
    pub rule: u8,
    pub value: u64,
    pub proposed_ts: i64,
    pub eta_ts: i64,
    pub executed: bool,
}

impl Amendment {
    pub const SIZE: usize = 1 + 32 + 1 + 8 + 8 + 8 + 1;
}

#[error_code]
pub enum VaultError {
    #[msg("That rule does not move while outside money can be in the vault.")]
    Immutable,
    #[msg("The wait is shorter than the seven-day redemption.")]
    Lockup,
    #[msg("The wait has not finished.")]
    TooSoon,
    #[msg("A vault holds eight desks, and four venues.")]
    DeskCap,
    #[msg("That fee is not a rate.")]
    Fee,
    #[msg("A desk key cannot withdraw.")]
    TraderWithdraw,
    #[msg("The amount rounds to nothing.")]
    Zero,
    #[msg("This build does not send the swap. A withdraw is the only call it answers, and it refuses.")]
    NoVenue,
    #[msg("That rule is not in the mandate.")]
    Unknown,
    #[msg("That amendment already ran.")]
    Done,
}
