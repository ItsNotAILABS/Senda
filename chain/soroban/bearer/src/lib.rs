#![no_std]

use soroban_sdk::{contract, contractimpl, contracttype, Address, Env, Symbol, token};

const FEE_BPS: i128 = 10;

#[contracttype]
enum Key {
    FeeTo,
    Open(Symbol),
}

/// Same 10 bps ticket as the Solidity bearer. Source only. This crate is not a deployed program.
#[contract]
pub struct BearerTicket;

#[contractimpl]
impl BearerTicket {
    pub fn init(env: Env, fee_to: Address) {
        if env.storage().instance().has(&Key::FeeTo) {
            panic!("already");
        }
        env.storage().instance().set(&Key::FeeTo, &fee_to);
    }

    pub fn fund(env: Env, id: Symbol, token_id: Address, from: Address, raw: i128) {
        from.require_auth();
        if raw <= 0 || env.storage().persistent().has(&Key::Open(id.clone())) {
            panic!("empty");
        }
        let fee = raw * FEE_BPS / 10_000;
        let keep = raw - fee;
        if keep <= 0 {
            panic!("empty");
        }
        let fee_to: Address = env.storage().instance().get(&Key::FeeTo).unwrap();
        let asset = token::Client::new(&env, &token_id);
        let here = env.current_contract_address();
        asset.transfer(&from, &here, &keep);
        if fee > 0 {
            asset.transfer(&from, &fee_to, &fee);
        }
        env.storage().persistent().set(&Key::Open(id), &keep);
    }
}
