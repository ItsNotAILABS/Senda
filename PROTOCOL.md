# Surgical pass

Permanent. Every change on this desk. Not a style note.

The desk is in production. A rewrite is not how a production change is made. If a change cannot be done as a surgical pass, it is not done.

## Before any write

1. Read the file that owns the behavior.
2. Name the lines that are wrong.
3. If the edit is not those lines, do not write.

## Forbidden

- Replacing a file to change a few lines.
- A write that sets the previous contents of an existing file to empty.
- Copying one whole file over another, except to put back a file that was just erased.
- Landing one tree onto another so files that exist only on the destination are deleted.
- Deleting a screen, a route, or an engine as part of a change that did not ask for that.
- A commit that rewrites a file when the ask was a line.

## What a surgical pass is

- One behavior.
- The smallest unique span in the file that owns that behavior.
- Every other line in that file stays as it was.
- `src/lib/jup-sign.ts` is the swap. A receipt, a label, or a fee does not open it unless the bug is on a line inside it. Then only that line changes.

## If a write erases a file

Stop. Put that file back from the commit before the erase. Do not continue the task on the erased file.

## Landing

Do not land a sandbox tree onto main. Bring the lines that were asked for. A file that is on main and missing from the sandbox stays.

## Where a record lives

The desk is hybrid. A production app has more than one store. Do not collapse them.

- On the phone, after that wallet is bound: the wallet document, the tag, fills, holdings, the tape, resting orders, watchlists, and agent memory. The key never leaves the wallet.
- On the server, one row per wallet address: the account title, the open row, the grant, and sealed ciphertext. The server does not read the plaintext and does not hold the key.
- On the chain: the tokens. A balance Senda shows is a read. Senda does not custody it.
- Python `profile()` only accepts or refuses a name. It does not store a user.

A phone record is not moved to the server because an account row exists. A server record is not moved onto the phone because the phone is preferred. A record moves only when the task names that record. The changelog in `src/lib/release.ts` and `CHANGELOG.md` is updated in the same change. A mistake is not an entry.

## Use what is already built

A change lands in the system that already owns that job. It does not grow a second one beside it. The changelog was one of these. It is not the only one.

Before the change is finished, name which of these it touches. If it touches one, that one is updated in the same change. If it touches none, say so.

- The desk page that already does the job, not a new screen.
- The engine that already decides it. Python: `senda_account`, `senda_baskets`, `senda_bear`, `senda_clock`, `senda_corridor`, `senda_cover`, `senda_lane`, `senda_market`, `senda_orders`, `senda_pay`, `senda_plug`, `senda_read`, `senda_risk`, `senda_seal`, `senda_settle`, `senda_ticket`, `senda_wire`. A rule those engines own is not reimplemented in TypeScript. `senda_ticket` names the instrument: the key holds live USDC, BearerTicket is the ERC-20 twin, `senda_seal` owns a veil, a vault, and the 2-of-3 line, and SendaShield reads the fund.
- The store that already holds that record: phone, server row, or chain. See above.
- The doc page that already explains that desk, in `src/components/docs-desk.tsx`: start, desk, wallets, prestocks, pay, cards, play, cover, agents, make, money, limits, chains, contracts, markets, crew, connect.
- The version people see, `src/lib/release.ts`. `CHANGELOG.md` is the copy. A mistake is not a version.
