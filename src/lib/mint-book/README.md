# Mint lease

One folder. One mint is one row in `catalog.json`.

| File | What it is |
|---|---|
| `gates.ts` | The three admission rules. Metadata, a live price, a $10 USDC buy with impact at or under 10%. |
| `gates.test.ts` | Those rules, with no network. |
| `book.ts` | Read the catalog. Look up one mint. Search by symbol. |
| `lease.server.ts` | The same lookup, from the desk. |
| `catalog.json` | The measured book. Do not edit by hand. |

Rebuild:

```
node scripts/build-mint-book.mjs
node scripts/build-mint-book.mjs --mint <address>
```

A row is `[mint, symbol, name, decimals, source mask, code, price, impact]`.

Source mask: Jupiter 1, CoinGecko 2, SPL 4, Raydium 8, Orca 16.

Code: 1 admitted, 2 no live price, 3 buy quote did not return, 4 buy impact over 10%.

The named board in `src/lib/universe.ts` is separate. It is the short ladder on Home. This book is the discoverable set.
