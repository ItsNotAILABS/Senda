//! Immutable, fully funded SENDA vesting custody; no admin or cancellation path.
use solana_program::{account_info::AccountInfo, clock::Clock, entrypoint, entrypoint::ProgramResult,
    program::{invoke, invoke_signed}, program_error::ProgramError, program_pack::Pack,
    pubkey::Pubkey, rent::Rent, system_instruction, system_program, sysvar::Sysvar};
use spl_token::state::{Account, AccountState, Mint, Multisig};
entrypoint!(process_instruction);
const SEED: &[u8] = b"senda-vesting-v1";
const MAGIC: &[u8;8] = b"SENDAV01";
const LEN: usize = 248;
const SUPPLY: u64 = 100_000_000_000_000;
const MONTH: i64 = 2_592_000;
const DECIMALS: u8 = 6;
const TERMS: [(u64,u64,i64,i64);5] = [
    (35_000_000_000_000,2_000_000_000_000,1,48),
    (25_000_000_000_000,0,12,48),
    (15_000_000_000_000,8_000_000_000_000,1,12),
    (15_000_000_000_000,0,12,48),
    (10_000_000_000_000,0,3,36),
];
const ATA_PROGRAM: Pubkey = solana_program::pubkey!("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
fn invalid() -> ProgramError { ProgramError::InvalidAccountData }
fn ata(owner:&Pubkey,mint:&Pubkey)->Pubkey { Pubkey::find_program_address(&[owner.as_ref(),spl_token::id().as_ref(),mint.as_ref()],&ATA_PROGRAM).0 }
fn read_mint(info:&AccountInfo)->Result<Mint,ProgramError>{
    if info.owner!=&spl_token::id(){return Err(ProgramError::IncorrectProgramId)}
    let m=Mint::unpack(&info.try_borrow_data()?)?;
    if m.decimals!=DECIMALS||m.mint_authority.is_some()||m.freeze_authority.is_some()||m.supply>SUPPLY{return Err(invalid())} Ok(m)
}
fn escrow_account(info:&AccountInfo,owner:&Pubkey,mint:&Pubkey)->Result<Account,ProgramError>{
    if info.owner!=&spl_token::id()||info.key!=&ata(owner,mint){return Err(invalid())}
    let a=Account::unpack(&info.try_borrow_data()?)?;
    if a.owner!=*owner||a.mint!=*mint||a.state!=AccountState::Initialized||a.delegate.is_some()||a.close_authority.is_some()||a.is_native.is_some(){return Err(invalid())} Ok(a)
}
fn valid_multisig(info:&AccountInfo)->ProgramResult{
    if info.owner!=&spl_token::id(){return Err(invalid())}
    let m=Multisig::unpack(&info.try_borrow_data()?)?; let n=m.n as usize;
    if m.m<2||m.m>m.n||n>m.signers.len(){return Err(invalid())}
    for(i,s)in m.signers[..n].iter().enumerate(){if *s==Pubkey::default()||m.signers[..i].contains(s){return Err(invalid())}} Ok(())
}
fn u64_at(d:&[u8],o:usize)->u64{u64::from_le_bytes(d[o..o+8].try_into().unwrap())}
fn key_at(d:&[u8],o:usize)->Pubkey{Pubkey::new_from_array(d[o..o+32].try_into().unwrap())}
fn due(index:usize,genesis:i64,now:i64)->u64{
    let(total,initial,cliff,end)=TERMS[index];
    if now<genesis{return 0} let month=now.saturating_sub(genesis)/MONTH;
    if month==0||month<cliff{return initial} if month>=end{return total}
    initial+((total-initial)as u128*month as u128/end as u128)as u64
}
pub fn process_instruction(program_id:&Pubkey,accounts:&[AccountInfo],data:&[u8])->ProgramResult{
    match data{[0,rest@..]if rest.len()==8=>initialize(program_id,accounts,i64::from_le_bytes(rest.try_into().unwrap())),[1,index]if *index<5=>claim(program_id,accounts,*index as usize),_=>Err(ProgramError::InvalidInstructionData)}
}
fn initialize(program_id:&Pubkey,accounts:&[AccountInfo],genesis:i64)->ProgramResult{
    let [payer,state,mint,escrow,system,b0,b1,b2,b3,b4]=accounts else{return Err(ProgramError::NotEnoughAccountKeys)};
    let beneficiaries=[b0,b1,b2,b3,b4];
    if !payer.is_signer||!payer.is_writable||!state.is_writable||*system.key!=system_program::id(){return Err(invalid())}
    let(expected,bump)=Pubkey::find_program_address(&[SEED,mint.key.as_ref()],program_id);
    if state.key!=&expected||state.owner!=&system_program::id()||!state.data_is_empty(){return Err(invalid())}
    let now=Clock::get()?.unix_timestamp;
    if genesis<now||genesis>now.saturating_add(MONTH){return Err(ProgramError::InvalidInstructionData)}
    if read_mint(mint)?.supply!=SUPPLY||escrow_account(escrow,state.key,mint.key)?.amount!=SUPPLY{return Err(invalid())}
    for(i,b)in beneficiaries.iter().enumerate(){if *b.key==Pubkey::default()||b.key==state.key||b.key==mint.key||b.key==escrow.key||b.key==program_id||beneficiaries[..i].iter().any(|p|p.key==b.key){return Err(invalid())}}
    valid_multisig(b1)?;
    let rent=Rent::get()?.minimum_balance(LEN);let seeds:&[&[u8]]=&[SEED,mint.key.as_ref(),&[bump]];
    // Handle prefunded system PDA without a dust denial of service.
    let balance=state.lamports();if balance<rent{invoke(&system_instruction::transfer(payer.key,state.key,rent-balance),&[payer.clone(),state.clone(),system.clone()])?}
    invoke_signed(&system_instruction::allocate(state.key,LEN as u64),&[state.clone(),system.clone()],&[seeds])?;
    invoke_signed(&system_instruction::assign(state.key,program_id),&[state.clone(),system.clone()],&[seeds])?;
    let mut out=state.try_borrow_mut_data()?;out[..8].copy_from_slice(MAGIC);out[8..40].copy_from_slice(mint.key.as_ref());out[40..48].copy_from_slice(&genesis.to_le_bytes());
    for(i,b)in beneficiaries.iter().enumerate(){out[48+i*32..80+i*32].copy_from_slice(b.key.as_ref())} out[208..248].fill(0);Ok(())
}
fn claim(program_id:&Pubkey,accounts:&[AccountInfo],index:usize)->ProgramResult{
    let [state,mint,escrow,destination,token]=accounts else{return Err(ProgramError::NotEnoughAccountKeys)};
    if state.owner!=program_id||!state.is_writable||!escrow.is_writable||!destination.is_writable||token.key!=&spl_token::id()||!token.executable{return Err(invalid())}
    let(expected,bump)=Pubkey::find_program_address(&[SEED,mint.key.as_ref()],program_id);if *state.key!=expected{return Err(ProgramError::InvalidSeeds)}
    read_mint(mint)?;let source=escrow_account(escrow,state.key,mint.key)?;
    let(recipient,amount,old)={let d=state.try_borrow_data()?;
        if d.len()!=LEN||&d[..8]!=MAGIC||key_at(&d,8)!=*mint.key{return Err(invalid())}
        let genesis=i64::from_le_bytes(d[40..48].try_into().unwrap());let old=u64_at(&d,208+index*8);
        let mut outstanding=SUPPLY;for i in 0..5{let released=u64_at(&d,208+i*8);if released>TERMS[i].0{return Err(invalid())}outstanding=outstanding.checked_sub(released).ok_or_else(invalid)?;}
        if source.amount<outstanding{return Err(invalid())}
        (key_at(&d,48+index*32),due(index,genesis,Clock::get()?.unix_timestamp).checked_sub(old).ok_or_else(invalid)?,old)};
    if amount==0{return Err(ProgramError::Custom(1))}
    if destination.key!=&ata(&recipient,mint.key)||destination.owner!=&spl_token::id(){return Err(invalid())}
    let dest=Account::unpack(&destination.try_borrow_data()?)?;if dest.owner!=recipient||dest.mint!=*mint.key||dest.state!=AccountState::Initialized{return Err(invalid())}
    let ix=spl_token::instruction::transfer_checked(&spl_token::id(),escrow.key,mint.key,destination.key,state.key,&[],amount,DECIMALS)?;
    invoke_signed(&ix,&[escrow.clone(),mint.clone(),destination.clone(),state.clone(),token.clone()],&[&[SEED,mint.key.as_ref(),&[bump]]])?;
    state.try_borrow_mut_data()?[208+index*8..216+index*8].copy_from_slice(&old.checked_add(amount).ok_or_else(invalid)?.to_le_bytes());Ok(())
}
#[cfg(test)]mod tests{use super::*;
#[test]fn supply_tge(){assert_eq!(TERMS.iter().map(|t|t.0).sum::<u64>(),SUPPLY);assert_eq!((0..5).map(|i|due(i,100,100)).sum::<u64>(),10_000_000_000_000);assert!((0..5).all(|i|due(i,100,99)==0));}
#[test]fn cliffs_and_end(){for(i,&(total,initial,cliff,end))in TERMS.iter().enumerate(){assert_eq!(due(i,100,100+cliff*MONTH-1),initial);assert_eq!(due(i,100,100+end*MONTH),total);for m in 1..=60{assert!(due(i,100,100+m*MONTH)>=due(i,100,100+(m-1)*MONTH));}}assert_eq!(due(1,100,100+12*MONTH),6_250_000_000_000);}
#[test]fn bad_instruction(){let id=Pubkey::new_unique();for d in [&[][..],&[2],&[1,5],&[0,1]]{assert_eq!(process_instruction(&id,&[],d),Err(ProgramError::InvalidInstructionData));}}}
