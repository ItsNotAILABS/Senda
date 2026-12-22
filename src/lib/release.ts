/** The build users are on. Bump this when a patch is meant to be seen. */

export type ReleaseEntry = {
  version: string;
  notes: readonly string[];
  held?: string;
};

export const CHANGELOG: readonly ReleaseEntry[] = [
  {
    version: "1.0.81",
    notes: [
      "The book on the name is the only book. Every priced fill is on that ladder, including a swap this desk signed. A print far from the middle does not move the mid.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.79",
    notes: [
      "A print far from the middle no longer sets the bid. Stables and FX show the Jupiter buy and sell at $100, $1,000, and $10,000 against the official rate. The xStock list shows the price. A game can be free, once, or monthly.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.80",
    notes: [
      "Volume keeps a priced fill, and the index walks the window instead of stopping at 500. Senda's own swaps sit in a separate book, weighted by size. Predictions opens on Solana. A game from Launch lands on Games.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.77",
    notes: [
      "Agents opens on Senda. The ones you add sit under it, work or money, and come back with the wallet. The desk is not called Grok. Lockmail is the encrypted wallet message.",
      "A sign accepts this wallet's token account, including the newer token program.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.76",
    notes: [
      "A long or a short does not open the Ethereum wallet when the trading account cannot pay. The sheet sends that move to Portfolio. A drawing stays on the wallet that drew it.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.75",
    notes: [
      "A price, a quote, and a balance on the phone are read by the Go host first. The wallet still signs. If the host is down, the same public books are asked directly. A signed send stays on the path it already used.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.74",
    notes: [
      "A note stays unlinkable. The phone is not given the spent marks, so a note you have seen cannot be matched on the screen. The mint's blinded number is checked against the serial. A bearer is not that instrument.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.73",
    notes: [
      "Search keeps the name you typed. The directory files are the mint and the name. The price on that row is read live, the same way the home tape reads one. A number in the file is not shown as the price.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.72",
    notes: [
      "Ninety-one more listed names from the xStocks catalog are on the ladder and on Swap. Halted names were left off. Coins, metals, and cash the desk already swaps are on the ladder. A Jupiter print was not the test.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.71",
    notes: [
      "The verified list no longer drops a name because Jupiter was quiet. Jupiter, Raydium, and DFlow are asked. Python picks the fill. Ultra and the meta-aggregator are asked when a wallet is on the trade.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.70",
    notes: [
      "The ladder now includes the dollars, bitcoin, and the names Swap already trades. Twenty-five more listed stocks that Jupiter priced are on the book. A name that did not price was not added.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.69",
    notes: [
      "The agent page is a thread. The extra cards and the second column are gone. A route call asks Python. It does not decide the venues itself.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.68",
    notes: [
      "A buy is not one venue. Python decides that. The phone shows the list. The bearer cut stays in the Rust program and in the Solidity source. Neither is deployed from this desk.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.67",
    notes: [
      "A buy cannot be named as one venue. The route call refuses that. A new veil seals the key with X25519 and ML-KEM-1024. An older picture still opens. The developer kit and the agent kit are both on Build.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.66",
    notes: [
      "An xStock buy still asks Jupiter, Ultra, Raydium, and DFlow. Phantom signs the best. A halted name still cannot be bought. Nothing else was removed.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.65",
    notes: [
      "A funded bearer can pay part to an address. The rest stays in the code. The payslip sits on the bearer page, beside the note.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.64",
    notes: [
      "The payslip is 162 bytes. You sign it. It lasts at most 90 days. Handing the code records nothing. Paying it is one USDC send from the issuer, for that amount. It sits on the market map. Launch is the studio.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.63",
    notes: [
      "Bearer Protocol v1.0 is corrected in the docs. The phone bearer is built. The note is a blind signature for one week, at $1, $5, $10, $25, and $100. The 162-byte slip is still not built. Schumann coherence does not sign a note. Devnet is one tab: the wallet, the drill, and the check. Life cover still does not move USDC.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.62",
    notes: [
      "Build is in the docs. The tape, the model prices, and the cash-out book answer on that page. A read is not a fill. Trading stays the desk. The book still does not call Banxico, Bacen, NIBSS, or the Fed.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.61",
    notes: [
      "The cash-out book is the operator's record. A Banxico print is a rate. A SPEI that leaves this phone is USDC signed into Bitso, and the peso leaves in their app. This book does not call Banxico, Bacen, NIBSS, or the Fed. Marking a row is not that receipt.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.60",
    notes: [
      "World and the cash-out book are different desks. World is places and the naira token. The book is where you sign USDC and Rosis, the house, or the Nigeria book posts local money. Global is no longer a second World. The agent kit reads that one book and does not send.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.59",
    notes: [
      "Nigeria is the second book, not a World page. You sign USDC. The Nigeria book posts naira to a 10-digit account. The fee is $0.50 plus 50 bps, from $10 to $5,000, taken off the credit. It is not a second transfer and it is not a NIP call. OPay, PalmPay, Kuda, and Moniepoint are account names on that book. World stays the place list and the cNGN token. Rosis still posts the south. The house still posts US ACH.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. A corridor already kept stays on its book. Nothing was reset.",
  },
  {
    version: "1.0.58",
    notes: [
      "Zcash connects the wallet you already use. A payment asks that wallet. A viewing key can look and cannot pay. Senda does not hold the key and does not send the ZEC.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.57",
    notes: [
      "Zcash is read from the public lightwallet server. The page shows the mainnet tip when that server is ready. Cicero still only connects a wallet. This desk does not hold the key and does not send ZEC.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.56",
    notes: [
      "Trading agents seat Genesis and Utility. A trade seats both. A transfer seats Utility only. Neither expert signs, and neither one fills a paper order. Monroe still picks the route you sign. An agent can name Solana and fifteen EVM chains, and can send only where this desk already sends. The Solidity bearer, the audit, and the Soroban bearer are the same 10 basis point rule, written as source. This change does not deploy them. Cicero connects a Zcash wallet. Senda does not hold that key and does not spend ZEC from the button.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.55",
    notes: [
      "The corridor fee is $0.25 to $0.50 plus 25 to 60 bps off the credit. Mexico SPEI on $100 is $0.60, then pesos. It is not a second transfer. Rosis posts the local credit after USDC lands. Marking the row is not a bank receipt. Invest margin is USDC in the clearing account. A payout cannot exceed that account. Mayan is quoted either way. Senda prices 8 bps on top. A quote is not thrown out when Mayan leaves the fee off, and this signature does not add a second transfer. Pro starts at $50 and can be set up to $100. The nest stays 0.5 SOL, or 500 USDC. Devnet is its own tab: a sealed devnet wallet and the faucet. Monroe picks the route. The pool chart's drawing tools are on the chart. A wallet that blocks a send does not move the token. A SOL transfer onto a code is not a claim of the token.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. A Pro grant from the old $5 terms asks to be accepted again. The nest cap did not change.",
  },
  {
    version: "1.0.54",
    notes: [
      "Portfolio has an Agent account. It lists the Coffer wallets and does not ask for a key. SendaShield decodes the instruction, names USDC, and opens the next signature on the same page. The xStock book pages further and prices more names. A house corridor takes $0.25 to $0.50 plus 25 to 60 bps off the credit, not a flat dollar and not a second transfer. The news wire no longer waits on a compile before it shows headlines.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.53",
    notes: [
      "A bearer can be split into three shares. Any two open it. One share cannot. This phone keeps the share tied to the wallet. Removing a code from the wallet forgets the copy and leaves the value. Destroying the value sends it where no one can spend it. Portfolio opens on Send, Tickets, and Bearer. A wrap that other instruments are called into is not this version.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.52",
    notes: [
      "Tickets show the SOL beside the USDC. A Veil or a Vault opens on the page, and the picture is not put in the address. SendaShield also reads a capsule engine and a sweep. Invest margin is named as the clearing key. The swap fee falls back to the desk fee account instead of a missing name.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.51",
    notes: [
      "Each bearer instrument names its owner. The key still holds the USDC. BearerTicket remains the ERC-20 twin of the 10 bps rule. Veil and Vault stay a phone seal. SendaShield now reads a fund that left about 0.10% before the ticket was filled.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.50",
    notes: [
      "Bearer is its own tab. A code that holds SOL can be claimed, not only one that holds USDC. A new blinded note marks its serial with SHA-512. An older SHA-256 mark still blocks a second spend. The capsule engine is 0.0016 SOL at today's rent, and it rises if the rent floor rises.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A code you already hold still opens. Nothing was reset.",
  },
  {
    version: "1.0.49",
    notes: [
      "The automatic Paper Arena swap is gone. That was not an agent. Relay can now quote Robinhood Chain and HyperEVM. Across still cannot.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. No Paper Arena order is sent unless that agent sends one. Nothing was reset.",
  },
  {
    version: "1.0.48",
    notes: [
      "Changelog is its own page. The agent computer keeps a Paper Arena swap going when that account's key is on the phone.",
    ],
    held: "Existing accounts keep their wallets, orders, and balances. A Paper Arena swap is placed only if that phone already has the arena key. Nothing was reset.",
  },
  {
    version: "1.0.47",
    notes: [
      "A Solana swap also asks deBridge. A bridge also asks Across. The venues already in the race stay.",
    ],
  },
  {
    version: "1.0.46",
    notes: [
      "Every swap still asks the Jupiter quote, Ultra, Raydium, DFlow, and a curve. The meta-aggregator is now in that same race, so JupiterZ can win.",
    ],
  },
  {
    version: "1.0.45",
    notes: [
      "The intro paints before the desk, and it sits above the page.",
    ],
  },
  {
    version: "1.0.44",
    notes: [
      "The eSIM screen is a travel line, not a list. When the provider's shelf price is above the line cost, that difference is paid from the connected wallet before the order.",
    ],
  },
  {
    version: "1.0.43",
    notes: [
      "A trade the agent creates is 0.02%. A market buy a person places is still 0.10%. A resting buy a person places is still 0.05%.",
    ],
  },
  {
    version: "1.0.42",
    notes: [
      "A payment one node still calls processed is checked on a second node. It stays processing until a transaction body comes back with no error.",
    ],
  },
  {
    version: "1.0.41",
    notes: [
      "The phone key signs a transaction after Python and Go both admit the message. It is not handed to Phantom.",
      "Bearers issued on this phone stay on the profile. A profile photo is resized instead of dropped.",
    ],
  },
  {
    version: "1.0.40",
    notes: [
      "After the account opens, the address shows for a moment. Looking around does not.",
    ],
  },
  {
    version: "1.0.39",
    notes: [
      "The address is the account. Looking around is not. All four doors sit above the browser bar.",
    ],
  },
  {
    version: "1.0.38",
    notes: [
      "Docs reads as a manual. The page list is a rail, not a white pill.",
    ],
  },
  {
    version: "1.0.37",
    notes: [
      "SendaScan price, trending, markets, and volume come from the tape this desk already pulls. Go pulls pool and NFT books. Python ranks them.",
      "Holders are the largest accounts on the chain plus the holder count already on that tape. Stake lists liquid stake in the wallet. Programs are the registry.",
    ],
  },
  {
    version: "1.0.36",
    notes: [
      "SendaScan is the chain read. GET /api/sendascan lists it. A read that is not built yet is listed and returns not ready. It does not invent the number.",
      "A token name, the largest holders, a wallet's tokens, and a signature's fee and movements come from the chain.",
    ],
  },
  {
    version: "1.0.35",
    notes: [
      "The receipt reads the token name and the network fee from the chain. It does not ask Solscan.",
      "The Solscan link stays on the receipt. It is the public page, not their API.",
    ],
  },
  {
    version: "1.0.34",
    notes: [
      "Sign in, a new wallet on this phone, and a wallet you already have take the lists that were on the phone. A second wallet does not.",
      "Look around stays a guest. It does not take those lists and it does not open an account.",
    ],
  },
  {
    version: "1.0.33",
    notes: [
      "The intro has Look around. That opens the desk as a guest. It does not create an account and it does not connect a wallet.",
      "Sign in, a new wallet on this phone, and a wallet you already have are the accounts. A trade still needs one of those.",
    ],
  },
  {
    version: "1.0.32",
    notes: [
      "The phone still remembers the screen lists before you connect: market order, watchlists, prices, holdings, a TWAP, the last card, and the book.",
      "After you connect, that wallet is the account. A second wallet on the same phone does not take the first wallet's lists.",
    ],
  },
  {
    version: "1.0.31",
    notes: [
      "A desk record is not written until a wallet is connected. Two wallets on one phone do not share fills, holdings, the tape, or agent memory.",
      "Language and the intro still open before anyone connects.",
    ],
  },
  {
    version: "1.0.30",
    notes: [
      "The account is the wallet. The title is saved on that address, and the same title is the Senda tag on this phone.",
      "The desk stays on the phone: the wallet document, fills, holdings, tape, orders, and agent memory. One slot per wallet.",
      "The server keeps the name, the open row, the grant, and sealed ciphertext. One row per wallet. It does not keep the key.",
      "A second wallet does not read the first. A second phone of the same wallet reads the name and signs again for the grant.",
    ],
  },
  {
    version: "1.0.29",
    notes: [
      "The agent token lives in Settings. Get it once, copy the brief, paste it into the outside agent. The agent does not open its own token. Rotate kills the old bearer. Revoke stops it now. A 401 means ask for a new paste. /llms.txt says the same thing.",
    ],
  },
  {
    version: "1.0.28",
    notes: [
      "A token send is TransferChecked on the mint’s own program. Pump and other Token-2022 tokens are included. A transfer hook is refused before the wallet opens. The send no longer swaps for gas first.",
      "Home and Portfolio draw the account from hourly closes already loaded. Red is down, green is up. The trade chart is unchanged.",
    ],
  },
  {
    version: "1.0.27",
    notes: [
      "Paper Arena account senda-desk-check traded. $100 USD bought 1.67392761 SOL. Fee $0.10. Trade tr_c8kua2ze. Equity $4,999.89.",
      "A chat and a harness token are stored under the wallet that is connected. A second wallet on the same phone does not see the first chat or the first token. A harness that was opened with a wallet refuses a signature from a different wallet.",
    ],
  },
  {
    version: "1.0.26",
    notes: [
      "The agent computer fetches any public https link you paste. GET follows redirects that stay on the public web. POST, PUT, PATCH, and DELETE send the body you give. A private address is refused.",
      "Search reads the live result page when the instant answer is empty. pull is the same GET, for the body.",
      "arena NAME 100000 plus the Paper Arena link POSTs their live /api/v1/accounts. No link, no account. The api_key comes from them. It is not a Senda wallet key.",
    ],
  },
  {
    version: "1.0.25",
    notes: [
      "Agents opens with the token in a box. One button copies a paste that already has the address and the token. Gemini does not get sent looking for it. The token is not a wallet key.",
    ],
  },
  {
    version: "1.0.24",
    notes: [
      "The December 18 external-agent audit. GET and OPTIONS on /api/mcp and /api/agent return JSON or a CORS preflight, not the app. An unauthenticated tools/call returns a JSON-RPC error and no result.",
      "Discovery files that were missing are on the site: /llms-full.txt, /openapi.json, /api/openapi.json, /.well-known/ai-plugin.json, and /sitemap.xml. /llms.txt, /.well-known/mcp.json, and /.well-known/agent.json were already there.",
      "Agents has two seats at the bottom. Send is the chat. Build is the launch desk. Same agent. Switching seats does not sign.",
    ],
  },
  {
    version: "1.0.23",
    notes: [
      "Agents has Copy token. Open makes the harness if this phone does not have one. The token is what Gemini, ChatGPT, or Muse paste. It is not a wallet key.",
      "A proposed trade in the chat is a card: ticker, direction, size, and the reason. Sign is on the card.",
      "Senda is the desk agent. Another makes the next one. Neither can sign.",
      "Vault, then Coffer, is the wallet tab: a Senda account, a hold, the spend limit, and the devnet desk.",
    ],
  },
  {
    version: "1.0.22",
    notes: [
      "Mini Senda stays. It was taken off in 1.0.21. That was wrong.",
      "The pill still knows the page, the tokens that page moves, and the contracts it calls. Take me to still opens a page. An agent still has a door.",
      "Six boxes sit in it: Swap, Send, Trade, Portfolio, Scan, and Fee. The line under them is the same computer the agent already runs. Naming an agent seats them on it. They still cannot sign.",
    ],
  },
  {
    version: "1.0.21",
    notes: [
      "A limit, stop, TWAP, or DCA takes 0.05% in USDC before it rests. If that cut does not sign, the order does not open. Leaving Solana is 0.05% on Standard, 0.15% on Faster, and 0.40% on Fastest.",
      "A card fund, work, and a crew payout use the 0.10% send fee again. Books, then Fees, shows the takes and the fee account.",
      "Open our pool on the DLMM ticket signs a Meteora pool. The 0.25% on that pool goes to the position.",
      "The playbook adds Discount, Rich, and Pullback. Accept puts the rule on the agent. The wallet still signs.",
      "The wallet bar and the money rail share one chain read. Mini Senda is the computer on the page. Docs has a Desk book for the fee, the conversion, the rail, and the strategies.",
    ],
  },
  {
    version: "1.0.20",
    notes: [
      "Agents stays the chat. The tool list on that chat is the desks this app already has. They open. They are not pasted into the chat.",
      "The house screen is gone. There is no $25 order, no $100 day, and no paper tape in front of a live sign.",
      "A live sign is the same sign as the rest of the desk. The size is the one you put on the card.",
    ],
  },
  {
    version: "1.0.19",
    notes: [
      "One fee, on entry. A market buy or an open is 0.10%. Selling to USDC and closing are free. A resting buy is 0.05% when the fill pays USDC.",
      "Markets has Tools: scanner, derivatives, sentiment, indicators, correlation, tape, and position size. The tape is the one already on the page. Candles and perps load when you ask.",
      "Positions can close a quarter, a half, or all of a name. Flatten asks the wallet once per open position. Risk reads hourly VaR and Jupiter liquidation distance.",
      "A limit can expire. MoneyGram shows the reference for the clerk once their status says completed.",
      "The agent computer can scan the book, price a fee, size a stop, and read a MoneyGram pickup. It still does not hold a key.",
    ],
  },
  {
    version: "1.0.18",
    notes: [
      "Bridge is one desk. deBridge, Relay, LI.FI, Mayan, Across, and Axelar answer with their own catalogs. Networks and protocols sit there with the bridges. A venue this wallet can sign is marked. A name that did not answer is left off.",
      "Markets opens on a pulse of the tape already on the page. The ring is the share that is up. Three movers sit beside it. The book stays underneath.",
      "Vaults are cards. Yield, size, and a buy sit on the card. The Kamino book lives on Vault.",
      "Pay names the speed before you send. Standard keeps the market rate. Faster is 50 basis points. Fastest is 100. The screen shows what they receive. Venmo, Cash App, Zelle, Revolut, Wise, PayPal, Chime, and the rest stay on that rail.",
      "Currency is its own account. Dollars stay USDC. Pesos, euros, pounds, and francs are a swap in the same wallet, separate from a trade.",
      "Agents have a computer on the session. It reads the book, quotes a name, opens a link, and posts. The wallet still signs.",
      "The entrance is a designed open. The desk is there when it finishes, and it does not play again.",
      "The long market list sits under Markets, so the rest of the menu stays a menu.",
    ],
  },
  {
    version: "1.0.17",
    notes: [
      "The intro plays once. After it ends, the page cannot put it back.",
      "News sits below the close button. Send is dark glass.",
    ],
  },
  {
    version: "1.0.16",
    notes: [
      "The intro is a normal video in the document, in front of the desk. Enter skips it. It closes when the clip ends. If the phone blocks autoplay, a tap starts the file.",
    ],
  },
  {
    version: "1.0.15",
    notes: ["The clip is on screen. Enter stays on top. A tap starts it if the phone blocked autoplay."],
  },
  {
    version: "1.0.14",
    notes: ["The intro waits for the first frame before it comes up. Enter stays on the plate the whole time."],
  },
  {
    version: "1.0.13",
    notes: [
      "The intro stays off the visible layer until a frame is playing. A load error removes the video. It does not open the desk.",
      "The EVM book reads the connected Ethereum address. Native gas is a separate balance.",
    ],
  },
  {
    version: "1.0.12",
    notes: [
      "A video error leaves the plate and Enter. It does not open an empty desk.",
      "The home book keeps the last prices. An empty pull does not wipe the list.",
      "News adds Blockworks, CoinJournal, Yahoo Finance, WSJ, Bloomberg, and Reuters.",
      "Home has an EVM book. PEPE, SHIB, LDO, ONDO, ENA, CRV, AERO, DEGEN, cbBTC, VIRTUAL, GMX, PENDLE, CAKE, and POL can be signed. Base and Polygon are on that list.",
    ],
  },
  {
    version: "1.0.11",
    notes: [
      "The intro is H.264 on an opaque plate.",
      "The home book prices its names on the phone. A missed call does not replace the list with an error.",
      "Headlines are mixed. One wire cannot fill the list.",
    ],
  },
  {
    version: "1.0.10",
    notes: ["The intro starts from the document head. The file is 10 seconds. A load error does not pull an empty home forward."],
  },
  {
    version: "1.0.9",
    notes: ["The intro is the first frame. The home stays hidden until Enter or the end of the clip. Prices load while it plays."],
  },
  {
    version: "1.0.8",
    notes: ["Enter no longer sits on the dock while the clip is still loading. If the intro is not playing within a moment, it stays off."],
  },
  {
    version: "1.0.7",
    notes: [
      "Home Deposit opens.",
      "Add money is two lists. Into this wallet is USDC, SOL, Apple Pay, debit, and Robinhood. On this phone is the pocket.",
      "A pocket credit does not change the trading wallet.",
    ],
  },
  {
    version: "1.0.6",
    notes: [
      "The portfolio number is the account that can sign. Other wallets are listed under it.",
      "Phantom, Solflare, Backpack, and Coffer are named. The sum of every wallet is not the tradable balance.",
      "News is its own tab. The headlines stay on home.",
    ],
  },
  {
    version: "1.0.5",
    notes: [
      "Agents open on a desk. Three questions are ready. Cheap and rich still queue, and the wallet still signs.",
      "Portfolio holdings are cards. The bar is the share of the book. The day change is on the name.",
    ],
  },
  {
    version: "1.0.4",
    notes: [
      "A transfer's account reads and blockhash leave together. A warm hash is reused for a second and a half.",
      "Under 200 ms is that build. The signature is the person's. Landing on Solana is not that number.",
    ],
  },
  {
    version: "1.0.3",
    notes: [
      "Send takes USDC or any other token the wallet holds. A name search finds it.",
      "While the wallet signs, the token flies to the address. A refusal brings it back.",
    ],
  },
  {
    version: "1.0.2",
    notes: ["Send opens on a wallet transfer. USDC is the default. The QR bearer is second. Venmo, Cash App, and the other apps come after."],
  },
  {
    version: "1.0.1",
    notes: [
      "Chart tools place on the tap, including beside the live price.",
      "SMA, EMA, and Bollinger still draw after the last candle moves.",
      "Send shows Private, House, Cash, Shop, Mexico, Swap, and Notes on the same row as Send.",
    ],
  },
  {
    version: "1.0.0",
    notes: [
      "First numbered build for people already using the desk.",
      "A USDC send still opens the wallet when the fee cover cannot write.",
      "Messages holds a wallet thread and an agent in the same inbox.",
      "Pro is armed on this phone. It is not a charge. An agent may queue inside the spend cap, up to $500. The wallet still signs.",
      "Notes takes a line and a picture. The reply stays on that page.",
    ],
  },
];

export const RELEASE = CHANGELOG[0].version;

/** Short lines on More. The full set is Docs → Changes. */
export const RELEASE_NOTES = [
  "A resting order is 0.05% in USDC before it opens. Leaving Solana is 0.05%, 0.15%, or 0.40%.",
  "Books, then Fees, is what the desk took and how long the last call took.",
  "Copy token is on Agents. A proposed trade is a card. Senda is the desk agent.",
  "The wallet bar and the money rail share one chain read.",
] as const;
