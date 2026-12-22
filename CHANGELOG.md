# Senda

## 1.0.50

- Senda now carries native Solana v2 and post-quantum ML-DSA-44 compatibility. Transaction IDs accept both legacy base58 signatures and 64-character hex v2 IDs across receipts, journals, bills, proofs, and the database.
- RPC readers request `maxSupportedTransactionVersion: 2`, v2 packet limits allow up to 8,192 bytes, off-curve addresses are no longer assumed to be PDAs, and agents can query the rules through the `post_quantum_spec` MCP tool.
- Existing accounts keep their wallets, orders, receipts, and balances. Ed25519 wallet login stays as it was until wallets define ML-DSA message signing. Nothing was deployed or reset.

## 1.0.49

- The automatic Paper Arena swap is gone. That was not an agent. Relay can now quote Robinhood Chain and HyperEVM. Across still cannot.
- Existing accounts keep their wallets, orders, and balances. No Paper Arena order is sent unless that agent sends one. Nothing was reset.

## 1.0.48

- Changelog is its own page. The agent computer keeps a Paper Arena swap going when that account's key is on the phone.
- Existing accounts keep their wallets, orders, and balances. A Paper Arena swap is placed only if that phone already has the arena key. Nothing was reset.

## 1.0.47

- A Solana swap also asks deBridge. A bridge also asks Across. The venues already in the race stay.

## 1.0.46

- Every swap still asks the Jupiter quote, Ultra, Raydium, DFlow, and a curve. The meta-aggregator is now in that same race, so JupiterZ can win.

## 1.0.45

- The intro paints before the desk, and it sits above the page.

## 1.0.44

- The eSIM screen is a travel line, not a list. When the provider's shelf price is above the line cost, that difference is paid from the connected wallet before the order.

## 1.0.43

- A trade the agent creates is 0.02%. A market buy a person places is still 0.10%. A resting buy a person places is still 0.05%.

## 1.0.42

- A payment one node still calls processed is checked on a second node. It stays processing until a transaction body comes back with no error.

## 1.0.41

- The phone key signs a transaction after Python and Go both admit the message. It is not handed to Phantom.
- Bearers issued on this phone stay on the profile. A profile photo is resized instead of dropped.

## 1.0.40

- After the account opens, the address shows for a moment. Looking around does not.

## 1.0.39

- The address is the account. Looking around is not. All four doors sit above the browser bar.

## 1.0.38

- Docs reads as a manual. The page list is a rail, not a white pill.

## 1.0.37

- SendaScan price, trending, markets, and volume come from the tape this desk already pulls. Go pulls pool and NFT books. Python ranks them.
- Holders are the largest accounts on the chain plus the holder count already on that tape. Stake lists liquid stake in the wallet. Programs are the registry.

## 1.0.36

- SendaScan is the chain read. GET /api/sendascan lists it. A read that is not built yet is listed and returns not ready. It does not invent the number.
- A token name, the largest holders, a wallet's tokens, and a signature's fee and movements come from the chain.

## 1.0.35

- The receipt reads the token name and the network fee from the chain. It does not ask Solscan.
- The Solscan link stays on the receipt. It is the public page, not their API.

## 1.0.34

- Sign in, a new wallet on this phone, and a wallet you already have take the lists that were on the phone. A second wallet does not.
- Look around stays a guest. It does not take those lists and it does not open an account.

## 1.0.33

- The intro has Look around. That opens the desk as a guest. It does not create an account and it does not connect a wallet.
- Sign in, a new wallet on this phone, and a wallet you already have are the accounts. A trade still needs one of those.

## 1.0.32

- The phone still remembers the screen lists before you connect: market order, watchlists, prices, holdings, a TWAP, the last card, and the book.
- After you connect, that wallet is the account. A second wallet on the same phone does not take the first wallet's lists.

## 1.0.31

- A desk record is not written until a wallet is connected. Two wallets on one phone do not share fills, holdings, the tape, or agent memory.
- Language and the intro still open before anyone connects.

## 1.0.30

- The account is the wallet. The title is saved on that address, and the same title is the Senda tag on this phone.
- The desk stays on the phone: the wallet document, fills, holdings, tape, orders, and agent memory. One slot per wallet.
- The server keeps the name, the open row, the grant, and sealed ciphertext. One row per wallet. It does not keep the key.
- A second wallet does not read the first. A second phone of the same wallet reads the name and signs again for the grant.

1.0.20 through 1.0.29 are in `src/lib/release.ts`, which is what Docs shows.

## 1.0.19

- One fee, on entry. A market buy or an open is 0.10%. Selling to USDC and closing are free. A resting buy is 0.05% when the fill pays USDC.
- Markets has Tools: scanner, derivatives, sentiment, indicators, correlation, tape, and position size. The tape is the one already on the page. Candles and perps load when you ask.
- Positions can close a quarter, a half, or all of a name. Flatten asks the wallet once per open position. Risk reads hourly VaR and Jupiter liquidation distance.
- A limit can expire. MoneyGram shows the reference for the clerk once their status says completed.
- The agent computer can scan the book, price a fee, size a stop, and read a MoneyGram pickup. It still does not hold a key.

## 1.0.18

- Bridge is one desk. deBridge, Relay, LI.FI, Mayan, Across, and Axelar answer with their own catalogs. Networks and protocols sit there with the bridges. A venue this wallet can sign is marked. A name that did not answer is left off.
- Markets opens on a pulse of the tape already on the page. The ring is the share that is up. Three movers sit beside it. The book stays underneath.
- Vaults are cards. Yield, size, and a buy sit on the card. The Kamino book lives on Vault.
- Pay names the speed before you send. Standard keeps the market rate. Faster is 50 basis points. Fastest is 100. The screen shows what they receive. Venmo, Cash App, Zelle, Revolut, Wise, PayPal, Chime, and the rest stay on that rail.
- Currency is its own account. Dollars stay USDC. Pesos, euros, pounds, and francs are a swap in the same wallet, separate from a trade.
- Agents have a computer on the session. It reads the book, quotes a name, opens a link, and posts. The wallet still signs.
- The entrance is a designed open. The desk is there when it finishes, and it does not play again.
- The long market list sits under Markets, so the rest of the menu stays a menu.

## 1.0.17

- The intro was playing a second time because the page put the video back after it had finished, and the desk hid while that happened. Once the clip ends, the video node is removed and a later render cannot start it again. The desk only hides while that video is actually on screen.
- News and a story open below the preview close button. A long source name no longer runs through the headline.
- Send, the pockets, and activity use the dark glass surface.

## 1.0.16

- The intro file was fine. The page was not. A script built a black cover and a video element after the fact, and the phone never started that element. The clip is now a normal `<video autoplay muted playsinline>` in the document, in front of the desk. Enter skips it. It closes on its own when the clip ends. If the phone blocks autoplay, the ink still is there and a tap starts the file.

## 1.0.15

- The clip is on screen again. The last cover left it at opacity 0 under a black plate, so the phone sat on Enter and never showed the picture. The video is full screen, muted, and set to play. Enter stays on top. A tap on the picture starts it if the phone blocked autoplay.

## 1.0.14

- The intro was starting its clock while the phone still showed an empty screen, so the first thing people saw was the middle of the clip. It now waits, rewinds to the first frame, and only then comes up. Enter stays on the black plate the whole time.
- The black cover is the first thing in the page. Stripe no longer sits in front of it. The market pictures are not preloaded ahead of the clip.

## 1.0.13

- The intro video stays off the visible layer until a frame is playing. On a phone an unloaded video paints white and covers the plate, including Enter. A black plate and Enter stay up. A load error removes the video. It does not open the desk.
- The EVM book reads the connected Ethereum address. An ERC-20 balance lives in the token contract on that chain, not inside the wallet. Native gas is a separate balance. If a chain holds a listed token and has no gas, the line says so.

## 1.0.12

- The intro loads `/intro.mp4?v=11` so a phone does not keep the old HEVC file. A video error leaves the black plate and Enter. It does not open an empty desk.
- The home book keeps the last prices. SOL, BTC, and ETH fall back to a second source. An empty pull does not wipe the list.
- News adds Blockworks, CoinJournal, Yahoo Finance, WSJ, Bloomberg, and Reuters. Two headlines per wire come first.
- EVM markets that can be signed: PEPE, SHIB, LDO, ONDO, ENA, CRV, AERO, DEGEN, cbBTC, VIRTUAL, GMX, PENDLE, CAKE, and POL. Base and Polygon are on that list. Home has an EVM book.

## 1.0.11

- The intro is H.264 on an opaque black plate. A frame that has not painted cannot show the desk.
- The home book prices its names on the phone. A missed call does not replace the list with an error.
- Headlines are mixed across CoinDesk, Cointelegraph, Decrypt, The Block, CNBC, and the rest. One wire cannot fill the list.

## 1.0.10

- The intro starts from the document head, before the desk is parsed. The file is 10 seconds.
- Enter sits on the clip. A load error no longer pulls the empty home forward.

## 1.0.9

- The intro is the first frame. The home is hidden until Enter or the end of the clip.
- Prices load while the clip plays. Empty market cards are not painted in their place.

## 1.0.8

- Enter no longer sits on the dock while the clip is still loading.
- If the intro is not playing within a moment, it stays off. The markets are not covered by a late video.
- The clip is not preloaded ahead of the prices.

## 1.0.7

- Home Deposit opens. The listener was not mounted.
- Add money is two lists. Into this wallet is USDC, SOL, Apple Pay, debit, and Robinhood. On this phone is the pocket.
- A pocket credit does not change the trading wallet.

## 1.0.6

- The portfolio number is the account that can sign. Other wallets are listed under it, with their own totals.
- Phantom, Solflare, Backpack, and Coffer are named. The sum of every wallet is not the tradable balance.
- News is its own tab. The headlines stay on home. The swap path was not rewritten.

## 1.0.5

- Agents open on a desk. Three questions are ready. Cheap and rich still queue, and the wallet still signs.
- Portfolio holdings are cards. The bar is the share of the book. The day change is on the name.
- The signing path did not move.

## 1.0.4

- A transfer's account reads and blockhash leave together, not one after another. A warm hash is reused for a second and a half.
- Under 200 ms is that build. The signature is the person's. Landing on Solana is not that number.
- A quote is timed the same way. Python has the same 200 / 215 budget. Solidity is not on this path.

## 1.0.3

- Send takes USDC or any other token the wallet holds. A name search finds it.
- While the wallet signs, the token flies to the address. A signature stamps the amount. A refusal brings it back.
- `go/substrate` profiles that send. The desk stores the same span, with no address and no amount.

## 1.0.2

- Send opens on a wallet transfer. USDC is the default. Another token you hold is what they receive.
- The QR bearer is second, in one short explanation. Venmo, Cash App, and the other apps come after.

## 1.0.1

- Chart tools place on the tap, including beside the live price. A two-point tool shows the line before the second tap.
- SMA, EMA, and Bollinger still draw after the last candle moves.
- Send shows Private, House, Cash, Shop, Mexico, Swap, and Notes on the same row as Send.

## 1.0.0

First numbered build for people already using the desk.

- A USDC send still opens the wallet when the fee cover cannot write.
- Messages holds a wallet thread and an agent in the same inbox. An agent is marked.
- Pro is armed on this phone. It is not a charge. An agent may queue inside the spend cap, up to $500. The wallet still signs.
- Notes takes a line and a picture. The reply stays on that page.
