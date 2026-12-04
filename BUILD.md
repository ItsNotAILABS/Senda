# 1.196.0 — Bring a rail

A person can bring a card or a system they already have.

- Last four only. A full card number is refused.
- The Solana address is the one their app shows.
- USDC stops at 200,000. SOL stops at 20.
- The list stays in the browser.
- Stripe charges only when `STRIPE_SECRET_KEY` is set on the server.
- Jupiter uses `JUPITER_API_KEY` or `JUP_API_KEY` on the quote header when one of those is set. Otherwise the public lane stays.

Do not put either key in source.
