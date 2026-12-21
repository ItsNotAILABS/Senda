# Senda

Production desk. People connect a wallet and trade. Web3, money, and intelligence. Users are real.

A change to a fee, an order, a receipt, a bearer cut, a chain read, or an intelligence read is not finished in TypeScript.

The rule stays in the language that already owns it.

- Python engines decide the cut, the rail, the receipt, and the read.
- Go fetches the books and the chain. It does not hold a key.
- Rust is the program on the chain. The desk does not reimplement that program in the browser.
- SQL is the record that has to be there when the same wallet opens on another phone. The phone's storage is not the account.

The screen can show the result. It does not decide it a second time.

A small change is a small edit. Never replace a whole file to change a few lines. The swap file is one of those files. If a write would erase it, stop and put the file back before doing anything else.

Surgical pass is the protocol. Read [PROTOCOL.md](PROTOCOL.md) before writing code. It is permanent. A rewrite is not a change.

## The systems that already exist

Read this before a change. Land the change in the one that already owns the job. Do not grow a second one.

The registry is not a user table. `src/lib/registry.ts` is live markets a venue returned. `src/lib/contract-registry.ts` is programs this desk already calls. Senda did not deploy them. A user does not get a row there.

The database is Postgres. The wallet address is the key. The tables are `desk_user`, `wallet_account`, `sealed_grant`, `sealed_blob`, `agent_harness`, `agent_strategy`, `agent_mission`, `agent_intent`, `agent_tracker`, `user_wallet`, `user_hold`, `user_receipt`, `house_order`, `money_book`, `offering`, `account_address`, `account_profile`, `card_face`, `wallet_credit`, `credit_receipt`, `profile_span`, `market_meta`, `chip_stacks`, `ledger_entries`, `positions`, `market_state`, `grok_access`, `grok_payment`, `feedback_note`, and the auth tables `user`, `session`, `account`, `verification`.

The phone holds the desk through `src/lib/desk-bind.ts`. Before a wallet is connected the screen lists still save on that phone. After a wallet is connected those lists are that wallet's. A second wallet on the same phone does not take the first. `senda.lang` and the intro flags stay on the phone either way. The chain holds the tokens. SendaScan is the chain read. The catalog and the classification live in `py/senda_scan`. `go/sendamarket` pulls the pool and NFT books. The chain fetch stays on `askNode`. The API is `/api/sendascan`. Do not add a second chain reader, and do not call Solscan for it.

Python decides: `senda_account`, `senda_baskets`, `senda_bear`, `senda_clock`, `senda_corridor`, `senda_cover`, `senda_lane`, `senda_market`, `senda_orders`, `senda_pay`, `senda_plug`, `senda_read`, `senda_risk`, `senda_route`, `senda_seal`, `senda_settle`, `senda_ticket`, `senda_wire`.

A fee, a seal, a route, or a receipt is decided in that Python engine. The phone may show the result. It does not decide it again. Go fetches. Rust is the program. Solidity and Soroban are the ticket source, and they are not deployed from the desk. Each of those languages is changed by the pass that owns it, not by another TypeScript file.

Go fetches: `go/host`, `go/sendamarket`, `go/sendapay`, `go/sendawire`, `go/substrate`. Go does not hold a key.

Rust is the program: `chain/settle`, `chain/senda-chain`, `chain/bear`, `chain/treasury`, `chain/vault-mandate`.

The version a person sees is `src/lib/release.ts`. Docs reads it. `CHANGELOG.md` is the copy. A mistake is not a version. The doc pages are in `src/components/docs-desk.tsx`.
