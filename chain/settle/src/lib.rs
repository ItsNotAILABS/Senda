//! Settlement for a piece of software. The account is the work.
//!
//! Open writes the maker, the parent, the price, and the split.
//! Buy checks that price, then moves USDC. The maker share and the parent
//! share are two token transfers in the same instruction. The edition
//! account is the receipt. A client cannot change the destinations.
//!
//! Work, 155 bytes:
//! 0..8    SENDAWRK
//! 8       version 1
//! 9       bump
//! 10..42  maker
//! 42..74  parent work, or zeros
//! 74..82  price, USDC raw
//! 82..84  maker bps
//! 84..86  parent bps
//! 86..90  editions sold
//! 90..122 content hash
//! 122..154 name
//! 154     closed
//!
//! Receipt, 101 bytes:
//! 0..8    SENDARCT
//! 8       version 1
//! 9..41   work
//! 41..45  edition
//! 45..77  buyer
//! 77..85  price
//! 85..93  maker paid
//! 93..101 parent paid

use solana_program::{
    account_info::{next_account_info, AccountInfo},
    declare_id, entrypoint,
    entrypoint::ProgramResult,
    program::invoke,
    program::invoke_signed,
    program_error::ProgramError,
    pubkey::Pubkey,
    rent::Rent,
    system_instruction,
    system_program,
    sysvar::Sysvar,
};

declare_id!("FAL9BxENMTA4zubme3jRqFWbAUuJyhmFnxSzSx3qiiKE");
entrypoint!(process_instruction);

pub const WORK_MAGIC: &[u8; 8] = b"SENDAWRK";
pub const RECEIPT_MAGIC: &[u8; 8] = b"SENDARCT";
pub const WORK_LEN: usize = 155;
pub const RECEIPT_LEN: usize = 101;
pub const USDC: Pubkey = solana_program::pubkey!("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
pub const TOKEN: Pubkey = solana_program::pubkey!("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
pub const ASSOCIATED: Pubkey = solana_program::pubkey!("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Work {
    pub bump: u8,
    pub maker: Pubkey,
    pub parent: Pubkey,
    pub price: u64,
    pub maker_bps: u16,
    pub parent_bps: u16,
    pub editions: u32,
    pub hash: [u8; 32],
    pub name: [u8; 32],
    pub closed: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Receipt {
    pub work: Pubkey,
    pub edition: u32,
    pub buyer: Pubkey,
    pub price: u64,
    pub maker_paid: u64,
    pub parent_paid: u64,
}

pub fn work_seeds(maker: &Pubkey, name: &[u8; 32]) -> [&[u8]; 3] {
    [b"work", maker.as_ref(), name]
}

pub fn token_account(owner: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[owner.as_ref(), TOKEN.as_ref(), USDC.as_ref()], &ASSOCIATED).0
}

/// The two shares. Remainder stays in the payment, so a cent is not lost.
pub fn split(price: u64, maker_bps: u16, parent_bps: u16) -> Result<(u64, u64), ProgramError> {
    if price == 0 || u32::from(maker_bps) + u32::from(parent_bps) != 10_000 {
        return Err(ProgramError::InvalidInstructionData);
    }
    let maker = (u128::from(price) * u128::from(maker_bps) / 10_000) as u64;
    let parent = price.checked_sub(maker).ok_or(ProgramError::InvalidInstructionData)?;
    if parent_bps == 0 && parent != 0 {
        return Err(ProgramError::InvalidInstructionData);
    }
    Ok((maker, parent))
}

pub fn pack_work(row: &Work) -> [u8; WORK_LEN] {
    let mut out = [0u8; WORK_LEN];
    out[..8].copy_from_slice(WORK_MAGIC);
    out[8] = 1;
    out[9] = row.bump;
    out[10..42].copy_from_slice(row.maker.as_ref());
    out[42..74].copy_from_slice(row.parent.as_ref());
    out[74..82].copy_from_slice(&row.price.to_le_bytes());
    out[82..84].copy_from_slice(&row.maker_bps.to_le_bytes());
    out[84..86].copy_from_slice(&row.parent_bps.to_le_bytes());
    out[86..90].copy_from_slice(&row.editions.to_le_bytes());
    out[90..122].copy_from_slice(&row.hash);
    out[122..154].copy_from_slice(&row.name);
    out[154] = u8::from(row.closed);
    out
}

pub fn unpack_work(data: &[u8]) -> Result<Work, ProgramError> {
    if data.len() < WORK_LEN || &data[..8] != WORK_MAGIC.as_slice() || data[8] != 1 {
        return Err(ProgramError::InvalidAccountData);
    }
    Ok(Work {
        bump: data[9],
        maker: Pubkey::new_from_array(data[10..42].try_into().unwrap()),
        parent: Pubkey::new_from_array(data[42..74].try_into().unwrap()),
        price: u64::from_le_bytes(data[74..82].try_into().unwrap()),
        maker_bps: u16::from_le_bytes(data[82..84].try_into().unwrap()),
        parent_bps: u16::from_le_bytes(data[84..86].try_into().unwrap()),
        editions: u32::from_le_bytes(data[86..90].try_into().unwrap()),
        hash: data[90..122].try_into().unwrap(),
        name: data[122..154].try_into().unwrap(),
        closed: data[154] == 1,
    })
}

pub fn pack_receipt(row: &Receipt) -> [u8; RECEIPT_LEN] {
    let mut out = [0u8; RECEIPT_LEN];
    out[..8].copy_from_slice(RECEIPT_MAGIC);
    out[8] = 1;
    out[9..41].copy_from_slice(row.work.as_ref());
    out[41..45].copy_from_slice(&row.edition.to_le_bytes());
    out[45..77].copy_from_slice(row.buyer.as_ref());
    out[77..85].copy_from_slice(&row.price.to_le_bytes());
    out[85..93].copy_from_slice(&row.maker_paid.to_le_bytes());
    out[93..101].copy_from_slice(&row.parent_paid.to_le_bytes());
    out
}

pub fn process_instruction(program_id: &Pubkey, accounts: &[AccountInfo], data: &[u8]) -> ProgramResult {
    match data.first().copied() {
        Some(0) => open(program_id, accounts, data),
        Some(1) => buy(program_id, accounts, data),
        Some(2) => set_price(program_id, accounts, data),
        Some(3) => close(program_id, accounts),
        _ => Err(ProgramError::InvalidInstructionData),
    }
}

fn name_ok(name: &[u8; 32]) -> bool {
    let end = name.iter().position(|b| *b == 0).unwrap_or(32);
    end > 0
        && name[..end].iter().all(|b| b.is_ascii_alphanumeric() || *b == b' ' || *b == b'-' || *b == b'.')
        && name[end..].iter().all(|b| *b == 0)
}

fn open(program_id: &Pubkey, accounts: &[AccountInfo], data: &[u8]) -> ProgramResult {
    if data.len() != 109 {
        return Err(ProgramError::InvalidInstructionData);
    }
    let hash: [u8; 32] = data[1..33].try_into().unwrap();
    let name: [u8; 32] = data[33..65].try_into().unwrap();
    let price = u64::from_le_bytes(data[65..73].try_into().unwrap());
    let maker_bps = u16::from_le_bytes(data[73..75].try_into().unwrap());
    let parent_bps = u16::from_le_bytes(data[75..77].try_into().unwrap());
    let parent = Pubkey::new_from_array(data[77..109].try_into().unwrap());
    if !name_ok(&name) {
        return Err(ProgramError::InvalidInstructionData);
    }
    split(price, maker_bps, parent_bps)?;
    if parent == Pubkey::default() && parent_bps != 0 {
        return Err(ProgramError::InvalidInstructionData);
    }
    let accounts = &mut accounts.iter();
    let maker = next_account_info(accounts)?;
    let work = next_account_info(accounts)?;
    let system = next_account_info(accounts)?;
    if !maker.is_signer || system.key != &system_program::id() {
        return Err(ProgramError::MissingRequiredSignature);
    }
    let (expected, bump) = Pubkey::find_program_address(&work_seeds(maker.key, &name), program_id);
    if work.key != &expected {
        return Err(ProgramError::InvalidSeeds);
    }
    if work.data_is_empty() {
        let rent = Rent::get()?.minimum_balance(WORK_LEN);
        invoke_signed(
            &system_instruction::create_account(maker.key, work.key, rent, WORK_LEN as u64, program_id),
            &[maker.clone(), work.clone(), system.clone()],
            &[&[b"work", maker.key.as_ref(), name.as_ref(), &[bump]]],
        )?;
    }
    if work.data_len() < WORK_LEN || work.owner != program_id {
        return Err(ProgramError::AccountDataTooSmall);
    }
    if unpack_work(&work.try_borrow_data()?).is_ok() {
        return Err(ProgramError::AccountAlreadyInitialized);
    }
    let row = Work {
        bump,
        maker: *maker.key,
        parent,
        price,
        maker_bps,
        parent_bps,
        editions: 0,
        hash,
        name,
        closed: false,
    };
    work.try_borrow_mut_data()?[..WORK_LEN].copy_from_slice(&pack_work(&row));
    Ok(())
}

fn transfer_usdc(source: &AccountInfo, dest: &AccountInfo, authority: &AccountInfo, mint: &AccountInfo, token: &AccountInfo, amount: u64) -> ProgramResult {
    if amount == 0 {
        return Ok(());
    }
    let mut data = Vec::with_capacity(10);
    data.push(12);
    data.extend_from_slice(&amount.to_le_bytes());
    data.push(6);
    invoke(
        &solana_program::instruction::Instruction {
            program_id: TOKEN,
            accounts: vec![
                solana_program::instruction::AccountMeta::new(*source.key, false),
                solana_program::instruction::AccountMeta::new_readonly(*mint.key, false),
                solana_program::instruction::AccountMeta::new(*dest.key, false),
                solana_program::instruction::AccountMeta::new_readonly(*authority.key, true),
            ],
            data,
        },
        &[source.clone(), mint.clone(), dest.clone(), authority.clone(), token.clone()],
    )
}

fn buy(program_id: &Pubkey, accounts: &[AccountInfo], data: &[u8]) -> ProgramResult {
    if data.len() != 9 {
        return Err(ProgramError::InvalidInstructionData);
    }
    let shown = u64::from_le_bytes(data[1..9].try_into().unwrap());
    let accounts = &mut accounts.iter();
    let buyer = next_account_info(accounts)?;
    let work = next_account_info(accounts)?;
    let parent_work = next_account_info(accounts)?;
    let receipt = next_account_info(accounts)?;
    let source = next_account_info(accounts)?;
    let maker_ata = next_account_info(accounts)?;
    let parent_ata = next_account_info(accounts)?;
    let mint = next_account_info(accounts)?;
    let token = next_account_info(accounts)?;
    let system = next_account_info(accounts)?;
    if !buyer.is_signer || work.owner != program_id || system.key != &system_program::id() || token.key != &TOKEN || mint.key != &USDC {
        return Err(ProgramError::IncorrectProgramId);
    }
    let row = unpack_work(&work.try_borrow_data()?)?;
    if row.closed || row.price == 0 || row.price != shown {
        return Err(ProgramError::InvalidInstructionData);
    }
    if parent_work.key != &row.parent && !(row.parent == Pubkey::default() && parent_work.key == work.key) {
        return Err(ProgramError::InvalidAccountData);
    }
    if row.parent != Pubkey::default() && parent_work.owner != program_id {
        return Err(ProgramError::IllegalOwner);
    }
    if source.key != &token_account(buyer.key) || maker_ata.key != &token_account(&row.maker) {
        return Err(ProgramError::InvalidAccountData);
    }
    let parent_owner = if row.parent == Pubkey::default() { row.maker } else { unpack_work(&parent_work.try_borrow_data()?)?.maker };
    if parent_ata.key != &token_account(&parent_owner) {
        return Err(ProgramError::InvalidAccountData);
    }
    let (maker_paid, parent_paid) = split(row.price, row.maker_bps, row.parent_bps)?;
    let edition = row.editions.checked_add(1).ok_or(ProgramError::InvalidInstructionData)?;
    let (expected, bump) = Pubkey::find_program_address(&[b"edition", work.key.as_ref(), &edition.to_le_bytes()], program_id);
    if receipt.key != &expected || !receipt.data_is_empty() {
        return Err(ProgramError::InvalidSeeds);
    }
    let rent = Rent::get()?.minimum_balance(RECEIPT_LEN);
    invoke_signed(
        &system_instruction::create_account(buyer.key, receipt.key, rent, RECEIPT_LEN as u64, program_id),
        &[buyer.clone(), receipt.clone(), system.clone()],
        &[&[b"edition", work.key.as_ref(), &edition.to_le_bytes(), &[bump]]],
    )?;
    transfer_usdc(source, maker_ata, buyer, mint, token, maker_paid)?;
    if parent_paid > 0 {
        transfer_usdc(source, parent_ata, buyer, mint, token, parent_paid)?;
    }
    let mut next = row;
    next.editions = edition;
    work.try_borrow_mut_data()?[..WORK_LEN].copy_from_slice(&pack_work(&next));
    let slip = Receipt { work: *work.key, edition, buyer: *buyer.key, price: row.price, maker_paid, parent_paid };
    receipt.try_borrow_mut_data()?[..RECEIPT_LEN].copy_from_slice(&pack_receipt(&slip));
    Ok(())
}

fn set_price(program_id: &Pubkey, accounts: &[AccountInfo], data: &[u8]) -> ProgramResult {
    if data.len() != 9 {
        return Err(ProgramError::InvalidInstructionData);
    }
    let price = u64::from_le_bytes(data[1..9].try_into().unwrap());
    if price == 0 {
        return Err(ProgramError::InvalidInstructionData);
    }
    let accounts = &mut accounts.iter();
    let maker = next_account_info(accounts)?;
    let work = next_account_info(accounts)?;
    if !maker.is_signer || work.owner != program_id {
        return Err(ProgramError::MissingRequiredSignature);
    }
    let mut row = unpack_work(&work.try_borrow_data()?)?;
    if maker.key != &row.maker {
        return Err(ProgramError::MissingRequiredSignature);
    }
    split(price, row.maker_bps, row.parent_bps)?;
    row.price = price;
    work.try_borrow_mut_data()?[..WORK_LEN].copy_from_slice(&pack_work(&row));
    Ok(())
}

fn close(program_id: &Pubkey, accounts: &[AccountInfo]) -> ProgramResult {
    let accounts = &mut accounts.iter();
    let maker = next_account_info(accounts)?;
    let work = next_account_info(accounts)?;
    if !maker.is_signer || work.owner != program_id {
        return Err(ProgramError::MissingRequiredSignature);
    }
    let mut row = unpack_work(&work.try_borrow_data()?)?;
    if maker.key != &row.maker {
        return Err(ProgramError::MissingRequiredSignature);
    }
    row.closed = true;
    work.try_borrow_mut_data()?[..WORK_LEN].copy_from_slice(&pack_work(&row));
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_sale_pays_the_maker_and_the_parent_and_keeps_the_cent() {
        let (maker, parent) = split(1_000_001, 7_000, 3_000).unwrap();
        assert_eq!(maker + parent, 1_000_001);
        assert_eq!(maker, 700_000);
        assert_eq!(parent, 300_001);
        assert!(split(0, 10_000, 0).is_err());
        assert!(split(1, 9_000, 0).is_err());
        let (all, none) = split(2_500_000, 10_000, 0).unwrap();
        assert_eq!(all, 2_500_000);
        assert_eq!(none, 0);
    }

    #[test]
    fn another_program_can_read_the_work_and_the_receipt() {
        let maker = Pubkey::new_unique();
        let parent = Pubkey::new_unique();
        let mut name = [0u8; 32];
        name[..4].copy_from_slice(b"desk");
        let row = Work {
            bump: 4,
            maker,
            parent,
            price: 1_500_000,
            maker_bps: 8_000,
            parent_bps: 2_000,
            editions: 3,
            hash: [9u8; 32],
            name,
            closed: false,
        };
        let packed = pack_work(&row);
        assert_eq!(&packed[..8], b"SENDAWRK");
        let read = unpack_work(&packed).unwrap();
        assert_eq!(read.price, 1_500_000);
        assert_eq!(read.editions, 3);
        assert_eq!(read.parent, parent);
        let receipt = pack_receipt(&Receipt {
            work: parent,
            edition: 3,
            buyer: maker,
            price: 1_500_000,
            maker_paid: 1_200_000,
            parent_paid: 300_000,
        });
        assert_eq!(&receipt[..8], b"SENDARCT");
        assert_eq!(u64::from_le_bytes(receipt[85..93].try_into().unwrap()), 1_200_000);
        assert_eq!(u64::from_le_bytes(receipt[93..101].try_into().unwrap()), 300_000);
    }
}
