import { useEffect, useState } from "react";
import { BuildBench } from "@/components/docs-build";
import { CHANGELOG, RELEASE } from "@/lib/release";
import { cn } from "@/lib/utils";
import {
  BOOK_BROKEN,
  BOOK_DISCOUNT,
  BOOK_MIN_POOL,
  CAP_DEFAULT,
  CAP_MAX,
  HARNESS_MAX_IMPACT,
  HARNESS_QUOTE_IMPACT,
  HARNESS_THIN_REFUSE,
  HARNESS_THIN_WARN,
  MAKE_CUT,
  PLAN_DIP_PCT,
  PLAN_MOMENTUM_HI,
  PLAN_MOMENTUM_LO,
  PULLBACK_COST,
  PULLBACK_FAST,
  PULLBACK_MIN_BARS,
  PULLBACK_MIN_TRADES,
  PULLBACK_RSI,
  PULLBACK_SLOW,
  PULLBACK_STOP_ATR,
  PULLBACK_TARGET_ATR,
  SIGN_MIN_USD,
} from "@/lib/desk-protocol";

type Page = { id: string; title: string; body: { h: string; p: string[] }[] };

const BOOKS: { id: string; label: string; lede: string; pages: Page[] }[] = [
  {
    id: "start",
    label: "Start",
    lede: "A trading desk. The wallet signs. Builders use the same tape.",
    pages: [
      {
        id: "what",
        title: "What Senda is",
        body: [
          {
            h: "The desk",
            p: [
              "Senda is a trading desk for a wallet you already have. You swap on Solana. Jupiter, DFlow, and Raydium quote the pair, and you sign the route that pays more. A builder reads that same tape at GET /api/desk. The read does not sign. You hold the token in that wallet. You pay someone in USDC, sell what the wallet holds, or hand an agent a cap and let it work inside it.",
              "A brokerage closes. A swap page fills one route and stops. This desk stays open: the book, the payment, the private rail, and the agent.",
            ],
          },
          {
            h: "The account",
            p: [
              "The account is the wallet. Phantom, Solflare, or Backpack holds the key. Senda builds the transaction, simulates it, and the wallet signs. The secret never enters the desk.",
            ],
          },
        ],
      },
      {
        id: "map",
        title: "The pages",
        body: [
          {
            h: "Where to go",
            p: [
              "Home is the money and the book. Markets is the tape, with a pulse of what is already up. Build is the developer desk on this set: the live tape, the model prices, the CLI, and the cash-out book. A read is not a fill. Bridge is every move to and from Solana, in one place. PreStocks is the names. Convert is the route. Currency is a peso, euro, pound, or franc in the same wallet, separate from a trade. Play is the print. Shop is a number and a USDC payment. Agents is the workspace, and the computer on that session. Send moves cash. Pay names a speed before the wallet opens. Portfolio is what the wallet holds, including the Kamino cards. Make is work other people can pay for in USDC. Cover is a drop. Docs is this set. Changes is the numbered builds, and this one is " +
                RELEASE +
                ".",
              "A chart has three books. Desk is the pool, with candles and studies. Price is that same pool drawn as a line. Mark is a DefiLlama price, so you can see a second number. Phantom’s chart stays inside Phantom. None of the three is a TradingView session.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "desk",
    label: "Desk",
    lede: "Fees, a conversion, a rail, a strategy, and how long a call took.",
    pages: [
      {
        id: "fees",
        title: "Fees",
        body: [
          {
            h: "One schedule",
            p: [
              "The rates live in the desk fee. A market buy is 0.10%, taken in USDC on the quote. If the venue drops the fee account, the same cut signs before the swap. A limit, a stop, a TWAP, and a DCA are 0.05%, taken in USDC before the order rests. A sell whose output is USDC also asks the venue for 0.05% on the fill. A market sell to USDC is free.",
              "A send, a card fund, a work payout, and a crew payout are 0.10%. The person receives the full amount. You pay the cut on top.",
              "Leaving Solana is not one rate. Standard is 0.05%. Faster is 0.15%. Fastest is 0.40%. Those are this desk. On Faster the buyer then takes 0.50% off what they receive. On Fastest the buyer takes 1%. Books, then Fees, lists what this browser signed and the signatures already on the fee account.",
            ],
          },
          {
            h: "A pool of our own",
            p: [
              "A position in someone else's Meteora pool earns their fee. Open our pool on the DLMM ticket creates a pool this wallet owns. The pool fee is 0.25%, and it is paid to the position.",
            ],
          },
        ],
      },
      {
        id: "convert",
        title: "Conversion",
        body: [
          {
            h: "A currency is not a trade",
            p: [
              "Dollars in the wallet are USDC. A peso, a euro, a pound, or a franc is a swap in that same wallet, on the currency account. It is not a position on the book, and it is not a PreStock.",
              "A trade is a name. The ticket quotes Jupiter and Raydium and signs the better one. Comparing them costs nothing. The entry fee is separate, and it is the fee above.",
            ],
          },
        ],
      },
      {
        id: "rails",
        title: "Pay",
        body: [
          {
            h: "A username",
            p: [
              "Pay to an app is Peer. You type the handle they already have. X Money, Venmo, Cash App, Zelle, Revolut, Wise, PayPal, Chime, Monzo, and UPI are that list when Peer returns them. You sign USDC. A buyer pays them in the app. They do not open a wallet.",
              "A Solana address is a USDC transfer. It is not a cash-out. A card, work, and a crew payout use that same transfer, with the send fee on.",
            ],
          },
        ],
      },
      {
        id: "strategies",
        title: "Strategies",
        body: [
          {
            h: "The library",
            p: [
              "An agent does not invent a rule. The playbook is the library. Discount buys a name at least 2% under the mark, in a pool of at least $2,000, and cuts the size when the day is already down 8%. Rich sells a name at least 2% over the mark. Pullback uses a 20-bar average and a 50-bar average, RSI under 45, a stop at 1.5 times the range, and a target at 3.3 times.",
              "Accept puts that rule on the agent. It still does not sign. The card asks, and the wallet signs.",
            ],
          },
        ],
      },
      {
        id: "calls",
        title: "Calls",
        body: [
          {
            h: "What is measured",
            p: [
              "The wallet bar and the money rail share one chain read for twelve seconds. The tape is shared for fifteen. Books, then Fees, shows how long the last one took. Mini Senda stays on the page. It is the computer: the page you are on, a box for swap, send, trade, and portfolio, and the same commands the agent computer runs.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "log",
    label: "Changes",
    lede: `Senda ${RELEASE}. A version is a build people can see. The newest is first.`,
    pages: CHANGELOG.map((rel) => ({
      id: rel.version.replace(/\./g, "-"),
      title: rel.version,
      body: [
        {
          h: rel.version === RELEASE ? "This build" : "In this build",
          p: [...rel.notes],
        },
      ],
    })),
  },
  {
    id: "wallets",
    label: "Wallets",
    lede: "The signer is the account.",
    pages: [
      {
        id: "connect",
        title: "Connect",
        body: [
          {
            h: "Injected only",
            p: [
              "Phantom, Solflare, Backpack, and the other Solana wallets in the picker appear when their provider is in this window. Connect returns the public key. The secret stays in the wallet. Senda does not mint a key for you.",
              "Look around on the intro opens the desk as a guest. It does not create an account and it does not connect a wallet. A trade still needs this phone's wallet, or a wallet you already have.",
            ],
          },
          {
            h: "What a signature is",
            p: [
              "A buy, a sell, a convert, a cover premium, and a USDC payment are transactions. The desk builds them, simulates them, and asks the wallet to sign. If simulation fails, the wallet is not asked.",
            ],
          },
        ],
      },
      {
        id: "accounts",
        title: "Accounts",
        body: [
          {
            h: "One dropdown",
            p: [
              "The rail shows Accounts and the one that is open. The list lives in the dropdown: every Phantom account this browser has seen, numbered, and every Coffer wallet on the account.",
            ],
          },
          {
            h: "Phantom",
            p: [
              "Phantom keeps more than one account inside one wallet. A site cannot list them and cannot switch the active one. When you open an account in Phantom, Senda records it as the next number. The number that is open is the one that signs. The others can be viewed.",
            ],
          },
          {
            h: "Coffer",
            p: [
              "An agent does not mint a key. Senda asks Coffer, POST /v1/wallets, type agent, with a label, a purpose, a network, and an agent identity. Coffer seals the key. The response is an id and an address. The secret is not in that response.",
              "The dropdown reads GET /v1/wallets, a page at a time, and keeps going until the account is listed. A wallet shows up when it is made. Deleted wallets are left out. The same call is what an agent uses, so the list and the generator stay one path.",
              "Trading, transfers, bank, and neobank are operational wallets. The label is fixed. Opening that job again returns the address that already exists. A switch does not mint a replacement, so the balance stays on the address that held it. The key stays at Coffer. These are not burner wallets. They sit under a nested wallet, Senda limits. Coffer refuses a build over 500000000 base units, which is 0.5 SOL or 500 USDC. The refusal happens before the key is opened.",
            ],
          },
        ],
      },
      {
        id: "cash",
        title: "Two balances",
        body: [
          {
            h: "On the chain",
            p: ["SOL, USDC, and PreStock tokens are read from the connected account. Portfolio marks tokens at the last print. Empty means the wallet holds none."],
          },
          {
            h: "In this browser",
            p: ["Cash on this device is the ledger for Send, a shop charge, real play, and some premiums. It lives in this browser. Clearing the site clears it. It stays on this machine."],
          },
        ],
      },
    ],
  },
  {
    id: "prestocks",
    label: "PreStocks",
    lede: "A name is a mint with a print.",
    pages: [
      {
        id: "book",
        title: "The book",
        body: [
          {
            h: "The row",
            p: [
              "Each name has a last price, a premium versus its mark, and a mint. The print comes from the public pre-IPO market. Senda does not set it and does not take the other side.",
              "A buy is a dollar size. Jupiter quotes USDC into that mint. You see what leaves and what comes back. You sign. The token arrives in the wallet that signed.",
            ],
          },
        ],
      },
      {
        id: "hold",
        title: "Holding one",
        body: [
          {
            h: "Portfolio",
            p: ["Portfolio is only the PreStocks this wallet holds, token account times last print. There is no paper share. Selling a slice is the same route in reverse."],
          },
        ],
      },
    ],
  },
  {
    id: "pay",
    label: "Pay",
    lede: "USDC to an address. The wallet signs.",
    pages: [
      {
        id: "usdc",
        title: "A payment",
        body: [
          {
            h: "The transaction",
            p: [
              "Shop can pay a Solana address in USDC. The mint is EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v, six decimals. Source and destination are the USDC accounts of the two wallets. If the receiver has no USDC account, the same transaction creates it and you pay the rent.",
              "A memo carries a reference so the payment can be found on chain. The signature opens on Solscan. SendaScan reads that chain itself at /api/sendascan. There is no BIN and no issuer.",
            ],
          },
          {
            h: "The cap",
            p: ["A payment cannot exceed the spend cap on this browser. The default is $100. The ceiling is $5,000. Raise it on the wallet before you send a larger amount."],
          },
          {
            h: "A speed, then a person",
            p: [
              "Pay is a handle they already have. Standard, Faster, and Fastest are on the same screen. Faster is 50 basis points. Fastest is 100. The amount they receive is shown before the wallet opens. Venmo, Cash App, Zelle, Revolut, Wise, PayPal, Chime, Monzo, UPI, and X Money stay on that rail. The wallet still signs.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "cards",
    label: "Cards",
    lede: "A number is not a network. A transfer is.",
    pages: [
      {
        id: "number",
        title: "The number",
        body: [
          {
            h: "What it does",
            p: [
              "Make a number, see it once, keep the last four and the cap. A charge debits Senda cash in this browser. Visa never sees it, so a terminal will decline it. The mark on the card is Senda, not a scheme.",
            ],
          },
        ],
      },
      {
        id: "rails",
        title: "Rails a store will clear",
        body: [
          {
            h: "Already live, not ours",
            p: [
              "Phantom Cash spends Bridge’s CASH on Solana. The issuer is Lead Bank. Jupiter spends USDC on a Visa issued through Rain or DCS. KAST spends USDC, USDT, or PYUSD deposited on Solana, custodial, Visa. Solflare’s card paused on 28 Jul 2026 when Kulipa wound down.",
              "The pipes under those cards are Rain and Bridge. Both require a program and KYC. This repo does not have a BIN. Until it does, the payment a Solana merchant can clear is the USDC transfer.",
              "Shop shows three faces. USDC is the payment. Cash is Phantom’s token, and their Visa stays in the Phantom app. Route is a Mayan move, where this desk can take 8 basis points. A store’s card fee is not that.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "play",
    label: "Play",
    lede: "The result is the print, not a hidden draw.",
    pages: [
      {
        id: "felt",
        title: "The ten",
        body: [
          {
            h: "Games",
            p: ["Wheel, slots, up or down, furthest from the mark, closest to the mark, a ride, higher or lower, a two-name parlay, dice from the cents, and three safe tiles. The pay table is on the felt."],
          },
          {
            h: "Practice and real",
            p: ["Practice is a separate balance. Loading it does not touch the wallet or Senda cash. Real stakes move Senda cash in one write. If real cash is empty, the round refuses."],
          },
        ],
      },
    ],
  },
  {
    id: "cover",
    label: "Cover",
    lede: "A drop, not a policy.",
    pages: [
      {
        id: "drop",
        title: "Ten percent",
        body: [
          {
            h: "The terms",
            p: [
              "There is no listed put. The hedge is a Jupiter sell of the token the wallet holds. A premium is not sent to a key stored in this browser.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "agents",
    label: "Agents",
    lede: "A workspace. Genesis and Utility are the experts on a trade. Neither one signs. The signature is yours.",
    pages: [
      {
        id: "workspace",
        title: "Make one",
        body: [
          {
            h: "What you write",
            p: [
              "An agent is a name and a purpose. The purpose can be anything you need it to do with the tools on the page: read the book, queue a trade, remember the tape. A buyer, a clerk, a watch on one name, or a sentence you write yourself.",
            ],
          },
          {
            h: "What it cannot do",
            p: ["It cannot sign. Run writes a log and, if you allowed a trade, queues one. Sign asks the wallet. The shift does not continue after you close the tab. It does not hold its own key."],
          },
        ],
      },
      {
        id: "laws",
        title: "The laws",
        body: [
          {
            h: "What the code refuses",
            p: [
              `A send or a trade under $${SIGN_MIN_USD} is refused. The cap starts at $${CAP_DEFAULT} and stops at $${CAP_MAX}.`,
              `A book signal needs a mark at least ${BOOK_DISCOUNT * 100}% off and no more than ${BOOK_BROKEN * 100}% off, and a pool of at least $${BOOK_MIN_POOL.toLocaleString("en-US")}.`,
              `Pullback is long above the ${PULLBACK_SLOW} EMA when the ${PULLBACK_FAST} is above it and RSI crosses ${PULLBACK_RSI}. Stop is ${PULLBACK_STOP_ATR} ATR. Target is ${PULLBACK_TARGET_ATR} ATR. If both print in one bar, the stop wins. Cost is ${Math.round(PULLBACK_COST * 10_000)} basis points. The walk needs ${PULLBACK_MIN_BARS} closed bars. Fewer than ${PULLBACK_MIN_TRADES} trades, or expectancy at or under zero, is not a trade.`,
              `A harness quote warns above ${HARNESS_THIN_WARN * 100}% of the pool and refuses a queue above ${HARNESS_THIN_REFUSE * 100}%. A quote lane above ${HARNESS_QUOTE_IMPACT * 100}% impact is dropped. Price impact above ${HARNESS_MAX_IMPACT * 100}% is refused on a queue. A quote is not a fill.`,
              `A dip step waits for a day of ${PLAN_DIP_PCT}% or worse. Momentum waits for +${PLAN_MOMENTUM_LO}% to +${PLAN_MOMENTUM_HI}%. A flat day waits.`,
              "A pocket is cash named on this phone. Opening one does not move chain USDC. In cannot exceed cash on hand. Out cannot exceed the pocket.",
              `A Make listing needs a price above zero and a Solana address. The payee receives the price. Senda's cut is ${MAKE_CUT}.`,
              "The agent does not sign and does not hold a key.",
            ],
          },
        ],
      },
      {
        id: "model",
        title: "A model on the desk",
        body: [
          {
            h: "Open the door",
            p: [
              "The token is in Settings, under Agent token. Connect the wallet that will sign, tap Get the token, then Copy for your agent. Paste that once into Gemini, ChatGPT, Claude, or Muse. The token stays on that wallet on this phone. It is not a seed and it is not a wallet key.",
              "The agent must not call open_harness. A token it opens itself is not the one on the phone, so the mission never shows up for you to sign. If it has no token, it stops and tells you to copy the brief from Settings.",
              "Rotate in Settings replaces the bearer on the same harness. The old token starts returning 401. Copy the brief again. The agent does not guess a new one.",
            ],
          },
          {
            h: "Quote, then queue",
            p: [
              "list_missions returns the id. quote is a live Jupiter quote for a catalog name. It is not a fill. queue_trade reserves today’s aim. A clip mission can buy or sell. A dip mission still waits for a down day. Pass model and the name shows on the card you sign.",
              "The Harness pill shows a count when something is waiting. You sign it there. A call with no token is rejected. Nothing leaves the wallet until you sign.",
            ],
          },
          {
            h: "What the model does not get",
            p: [
              "It does not get a key. It cannot trade a mint that is not on the catalog, except a new mint that already passed the launch gate, and that is still a queue. It does not see other people’s wallets. Marking a trade signed is the phone, after the signature, not the model.",
            ],
          },
        ],
      },
      {
        id: "computer",
        title: "The computer",
        body: [
          {
            h: "A window on the session",
            p: [
              "The agent session has a computer. The prompt is on the desk. It reads the book, quotes a symbol, opens a link, posts, and can look at memory and the vault. Every command calls something the app already does.",
              "The computer does not hold a key. A quote is not a fill. You still sign.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "make",
    label: "Make",
    lede: "Work a person will pay for.",
    pages: [
      {
        id: "board",
        title: "The board",
        body: [
          {
            h: "What you can post",
            p: [
              `A job, software, a service, hardware, robotics, or what a teacher’s class needs. You set a price above zero and the Solana address that should receive it. Pay signs a transfer of that price. Senda's cut is ${MAKE_CUT}.`,
            ],
          },
          {
            h: "Where the listing lives",
            p: ["The listing is stored in this browser. The payment is on mainnet. Another computer does not see the listing until it is posted there."],
          },
        ],
      },
    ],
  },
  {
    id: "money",
    label: "Money",
    lede: "One directory. The chain, this device, and the rail the other person already uses.",
    pages: [
      {
        id: "network",
        title: "The network",
        body: [
          {
            h: "You name the person",
            p: [
              "Send starts with who you are paying. A Solana address goes to USDC, and Phantom signs. A $ cashtag is Cash App or Chime. An @ handle is Venmo, Wise, or X Money. An email is Zelle, and it can also be a Pix key. A CLABE that checks is Mexico SPEI. Eleven or fourteen digits are a Pix key. Twenty digits are a Peru CCI. Twenty-two digits are an Argentina CBU or CVU. A UPI id ending in a known suffix is UPI.",
              "A word with no mark matches nothing. The screen says so. The directory is the wallet, those apps, the nine house corridors, blinded notes, a bearer, a claim link, and an agent.",
            ],
          },
          {
            h: "The door",
            p: [
              "POST /api/senda is the same directory for another app. universe is phantom, notes, bearer, house, stocks, network, person, or agents. The response says who signs. Senda does not hold the key. network map lists the nodes. network route returns the matches for a who.",
            ],
          },
        ],
      },
      {
        id: "person",
        title: "An app they already have",
        body: [
          {
            h: "Base, not Phantom",
            p: [
              "Paying a Venmo, Cash App, Revolut, Wise, PayPal, or Zelle handle quotes Base USDC through Peer and builds two unsigned transactions: an approve, then a deposit into escrow. An Ethereum wallet on Base signs them. Phantom on Solana cannot. The recipient does not open a wallet. A buyer pays their app. Tell them not to refund it. Senda does not see that payment and does not hold the USDC.",
            ],
          },
        ],
      },
      {
        id: "currency",
        title: "Currency",
        body: [
          {
            h: "Its own account",
            p: [
              "Currency is not the investing desk. Dollars stay USDC in this wallet. Moving in swaps to the peso, euro, pound, or franc token. Moving out swaps it back. The yen and the real are not a button until a Solana token quotes.",
              "Pay sits beside that idea. Standard is the market rate. Faster is 50 basis points. Fastest is 100. The screen shows what they receive before anything is signed.",
            ],
          },
        ],
      },
      {
        id: "bearer",
        title: "The bearer",
        body: [
          {
            h: "The code is the money",
            p: [
              "Bearer Protocol v1.0, dated 2026-12-02, said the Senda ticket was specified and not built. That sentence is outdated. The phone makes the key. The code after the hash is the claim. The server does not receive it. Passing the code is not a transaction. Funding it, paying part, splitting a new code, and sending it out are transactions. The chain shows the addresses. It does not show a name. The funding transfer is not hidden.",
              "A line is three shares of the key. Any two open it. One share cannot. This phone keeps the share tied to the wallet. The pocket and the paper are shown once and are not stored. Lose two shares and the value is gone. That is the math. Removing a code from the wallet forgets the copy and leaves the value. Destroying the value sends it to an address no one can spend, and only the open code can do that.",
              "A wrap is not this version. The payslip is 162 bytes, little-endian. You sign the first 98. It lasts 90 days at most. Handing the code records nothing. Paying it is one USDC send from the issuer, for that amount, with no second fee. The chain transaction is the receipt.",
              "A wallet that blocks the request does not move the token. The code stays where it was. A signature that is only a SOL transfer is the rent beside the code, not a claim of the token. If the token never landed, there is nothing to reclaim except that SOL, and only the code can send it. The public face of the ticket cannot. Phantom does not sign the claim.",
              "senda_ticket owns the 10 bps cut and the first claim. The same cut is the Rust program in chain/bear and the Solidity source BearerTicket. Neither contract is deployed from this desk. Live Solana USDC stays on the key. senda_seal owns a veil or a vault. The seal is on the phone. It does not hide the transfer. SendaShield reads the fund. The confidential rail is a different instrument.",
            ],
          },
          {
            h: "The note",
            p: [
              "A note is Chaum's construction, not a bearer and not a confidential token transfer. The phone picks a serial and a blinding factor. It sends the blinded number. The mint signs that number with RSA, exponent 65537, and never sees the serial. The phone removes the blind. The book stores the hash of a spent serial, the denomination, and the counts. It refuses a book that names a wallet, a payer, or a receiver. The phone is not given those hashes. A bearer is a different instrument: the key is the link, and this blind does not apply to it.",
              "The live denominations are $1, $5, $10, $25, and $100. Protocol v1.0 listed $20 and $50 and a calendar month. Those are not this mint. The epoch here is seven days. A note from another week is expired and nothing is spent. A note is issued only when the Coffer pool can back it. An empty pool refuses. Spending a serial twice is refused. The mark is SHA-512. An older SHA-256 mark still blocks a second spend.",
              "Schumann coherence, 7.83 hertz times phi, is a clock in the organism work. It does not sign a note and it is not this protocol. The crypto envelope is a link that opens one product. Making the link does not move money. It is not a blind signature.",
            ],
          },
        ],
      },
      {
        id: "house",
        title: "The house",
        body: [
          {
            h: "A quote is not a payout",
            p: [
              "Mexico, Guatemala, El Salvador, the United States, Brazil, Colombia, Argentina, and Peru are corridors with a fee and a limit. The house can quote one. You still sign USDC. A stored order is not a credit that already arrived in a bank. BlindPay is not a bank payout on this desk. Bridge is the move desk: live catalogs, and a mark on the venues this wallet can sign. A listed name is not a completed transfer by itself. MoneyGram Ramps is a separate door: a server session, their widget, your USDC signature, then a status read. completed means the pickup reference is live. paid_out means the cash was collected. Without MONEYGRAM_RAMPS_SECRET this desk opens neither a session nor a reference. Sandbox references cannot be redeemed. Fees are inside the widget, not on this page.",
              "The corridor fee is $0.25 to $0.50 plus 25 to 60 basis points, taken off the credit. It is not a second on-chain transfer. Mexico SPEI is $0.25 and 35 bps. On $100 that is $0.60, then the rest is turned into pesos. Brazil Pix is $0.30 and 35. El Salvador is $0.35 and 40. Guatemala is $0.40 and 45. Colombia and Peru are $0.40 and 50. Argentina is $0.50 and 60. US ACH is $0.25 and 25, and that one sits with the house. The rest of the south sits with Rosis. Nigeria is the second book: $0.50 and 50 bps, from $10 to $5,000, to a 10-digit account. Rosis posts the local credit after the USDC has landed. The Nigeria book posts the naira the same way. Marking the row is the operator's record. It is not a SPEI receipt, a Pix end-to-end id, a NIP call, or a bank call. A Banxico print is a rate. A SPEI that leaves this phone is USDC signed into Bitso, and the peso leaves in their app. This book does not call Banxico, Bacen, NIBSS, or the Fed. World is the place list and the cNGN token. It is not the cash-out.",
              "Invest margin is USDC in the clearing account this desk holds. A payout cannot be larger than that account. The print is a Jupiter quote. It is not the person's Phantom, and it is not the house corridor.",
              "Mayan is asked for the route. Senda prices 8 basis points on top. If their quote does not carry that fee, the quote is still used. Their route spread stays theirs. This signature does not add a second transfer to force the fee. When their quote already includes the 8 bps, it lands at the desk address inside that same signature.",
              "A send of PUMP, an xStock, or a Jupiter swap leaves the wallet that is connected. The buy lands on that same wallet. That has always been the path. Senda does not gather it into a second account.",
              "Pro starts at $50 and can be set to $5, $25, $50, or $100. You still sign the grant. The nest is a different cap: 0.5 SOL, or 500 USDC. A larger build does not open the key.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "limits",
    label: "Limits",
    lede: "What is live.",
    pages: [
      {
        id: "live",
        title: "Live",
        body: [
          {
            h: "What runs",
            p: [
              "Prints. A Jupiter quote and a signature. Portfolio from token accounts, and Kamino vaults as cards. A builder can read the tape, the model prices, and the cash-out book. None of those reads signs. A USDC payment, with a speed and the amount they receive. A currency account in the same wallet. Bridge, as live catalogs with a mark on what this wallet can sign. A pulse on the market tape. A bearer that can pay part of itself or split a new code. Blinded notes. A network that routes a handle, a CLABE, or an address onto a rail that already exists. Practice and real play. A shop number against browser cash. A cover premium you sign. An agent that runs, waits, and can use the computer on the session. A board you can pay.",
            ],
          },
        ],
      },
      {
        id: "not",
        title: "Not built",
        body: [
          {
            h: "Do not read these as done",
            p: [
              "A brokerage account. Margin. A completed bank payout through BlindPay. The Bridge desk lists live catalogs. It is not a bank payout, and a name on the list is not a fill by itself. MoneyGram Ramps is the cash pickup, and it stays closed until MONEYGRAM_RAMPS_SECRET is set. A webhook from them is a hint. The status read is what confirms completed or paid_out. Samsung publishes no payout API. A Stablecoin Account payout is a USDC send to the Solana address in Samsung Wallet. Stripe USDC leaves only from a financial account, via outbound setup and an outbound transfer. There is no Visa partnership. A Visa or Mastercard BIN. Apple Pay. An agent key. A shift after the tab closes. Limit orders. A login that carries this browser’s cash to another computer. Confidential SPL transfers. The bearer is a key in the link, and a note is a blind signature. Neither one hides the funding transfer that put USDC in. A handle on Venmo, Cash App, Revolut, Wise, PayPal, or Zelle is a Base escrow plan. Senda does not sign it and does not see the fiat payment. A house quote is a quote, not a payout that already landed. Cross-chain send to an address on another chain is not proven here. A ZelleUSD mainnet mint is not this desk. The Zelle desk is a devnet drill: the amount is hidden, a bank can be frozen, and the auditor cannot move the dollars. It does not sign, and it does not pay India. Jupiter’s verified identity, credit score, and proof of wealth are not called. The passport on this phone is a key, not a document. Jupiter Lend’s BLSH market was announced and is not open, so there is no borrow. USDPT is not a mint on this desk. Polymarket prices are live, and the trade stays on their site. A wrap is not built. It would be one bearer that a ticket, a note, or a payment is called into. Calling something in seals it to that bearer’s key. It does not mint a second token. Senda does not hold it. The chain would still show the USDC. It is not a mixer.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "chains",
    label: "Chains",
    lede: "Solana, Bitcoin, Ethereum, Arbitrum, Base, Monad. Nothing else was taken off the desk.",
    pages: [
      {
        id: "map",
        title: "Where each chain clears",
        body: [
          {
            h: "Solana",
            p: [
              "This is the account. Phantom, Solflare, or Backpack signs. Jupiter quotes the route. PreStocks, xStocks, perps, USDC sends, and the coin book all land in that wallet.",
              "Bitcoin and ether on this desk are the Solana wrappers, WBTC, cbBTC, and portal ETH. Native bitcoin is not signed here.",
            ],
          },
          {
            h: "Ethereum and its rollups",
            p: [
              "Ostium longs and shorts clear in USDC on Arbitrum. Phantom’s Ethereum account or MetaMask signs. The margin stays in the wallet until the contract locks it.",
              "Base is the Ethereum account already on the Wallets desk. It is not a second Solana buy.",
            ],
          },
          {
            h: "Monad",
            p: [
              "Chain 143. The Chains desk asks the wallet to add it. A Monad token swap is not listed until a router is actually called. The button does not pretend one.",
            ],
          },
          {
            h: "Zcash",
            p: [
              "The Zcash page connects the wallet you already use. A payment asks that wallet. A viewing key can look and cannot pay. This desk does not hold the key and does not send the ZEC.",
            ],
          },
        ],
      },
      {
        id: "kept",
        title: "What stays",
        body: [
          {
            h: "Desks that are not replaced",
            p: [
              "Chart, Quotes, Spot, PreStocks, xStocks, Perps, FX and metals, Commodities, Pairs, Ostium, Options, Stakes, Borrow, Cover, Send, and Portfolio each keep their own page.",
              "A new chain is a row on the Chains desk. It is not a reason to delete a market. An agent can name Solana and fifteen EVM chains. It can ask for a send only on Solana, Ethereum, Base, Arbitrum, Optimism, Polygon, Avalanche, and BNB. The other names are addresses. They are not a send.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "contracts",
    label: "Contracts",
    lede: "Two books. One writes a signature. One lists programs this desk already calls.",
    pages: [
      {
        id: "two",
        title: "Two books",
        body: [
          {
            h: "Do not mix them",
            p: [
              "Contracts opens on Business. That is a document you write and then sign. Registry is the list of programs, markets, pools, and APIs the desk already uses. Pay link is the QR, the hold, and the transfer, on their own tab so they do not sit on the form.",
              "Senda did not deploy the programs on the registry. A placeholder agency id in the repo is not listed, because it is not on mainnet.",
            ],
          },
        ],
      },
      {
        id: "business",
        title: "Business contracts",
        body: [
          {
            h: "Six families",
            p: [
              "Sell is an invoice, a milestone, a retainer, a change order, one subscription period, a delivery, or earnest money. Hire is freelance, a service, a statement of work, a referral, or a kill fee. Place is rent, a security deposit, or a vendor prepay. Capital is a repayment, one revenue split, or a partner draw. Cover is a written premium. Desk is a spend mandate, a trade mandate, a scope note, an acceptance, or a quiet note.",
            ],
          },
          {
            h: "What the signature does",
            p: [
              "A payment is one USDC transfer from the connected wallet to the address you typed, on the chain you picked. Monad is on the chain row and cannot pay yet, because this desk has no USDC address there. A mandate sets the spend cap and moves no USDC. A scope note, an acceptance, and a quiet note save words on this phone and do not change the cap.",
              "None of these deploy a program. None of them renew. A partner draw is not equity and not a token. A cover note is not an insurance policy. Voiding the record later does not pull a payment back. A refund is a new payment the other way.",
            ],
          },
          {
            h: "How to sign one",
            p: [
              "Pick the family, pick the contract, pick the chain, type the address or the name, the amount, the date, and the sentence that makes it specific. Review the signature. The contract text on the card is the text that is saved. Then sign. Share copies that text. It is not filed with a court.",
            ],
          },
        ],
      },
      {
        id: "registry",
        title: "The program registry",
        body: [
          {
            h: "What a row is",
            p: [
              "A Program row is an address this app already calls: System, SPL Token, Token-2022, the associated-token program, Memo, and Circle’s CCTP messenger and transmitter. A Market is Kamino’s main market, the xStocks market, or an Aave pool on Ethereum or Base. A Pool is a Meteora pool the program desk can add to. A Mint is USDC, JitoSOL, or Sanctum INF. The Solidity bearer and the Soroban bearer are the same 10 basis point rule, written as source. The audit stores a SHA-512 checkpoint. None of those three are deployed by this desk.",
              "An API row has no program id on this desk, so none is shown. Jupiter quotes and swaps, Jupiter perps, DFlow as a second quote, and Marginfi rates are APIs. Marginfi is rates only. There is no deposit button.",
            ],
          },
          {
            h: "Open",
            p: ["Each row opens the desk that already talks to that program. The registry does not send a transaction by itself."],
          },
        ],
      },
    ],
  },
  {
    id: "markets",
    label: "Terminal",
    lede: "The left list is a cabinet. Open a market and that market becomes the list. Either side can close so the chart takes the room.",
    pages: [
      {
        id: "list",
        title: "The left list",
        body: [
          {
            h: "Where it is",
            p: [
              "Trade, then Terminal. The left column is the book. The center is the chart. The right is the trading box. Each side column collapses the same way the app sidebar does, and the chart takes that width and grows taller. On a phone the list sits under the box so the chart stays first.",
              "The dropdown is labeled Open a market. Choosing one opens a cabinet and makes that cabinet the list. PreStocks, Spot, Crypto, Listed, Stakes, Tessera, Held, and Watch are the markets. A price is a live print. An empty cabinet says the market has not priced, or the wallet holds nothing. It does not invent a price.",
              "The trading box is buy or sell, a dollar size, and who the order is for. This wallet signs now. An open harness mission is listed when one exists on this phone. Choosing it queues against that mission's aim, then this same wallet signs. If the signature is refused, the aim is put back. The agent never receives a key. A name the catalog will not trade is refused before the wallet opens.",
            ],
          },
          {
            h: "More than one cabinet",
            p: [
              "Open a second market and it stacks under the first. The header shows the name and the count. Tap a header to switch the list. Close removes that cabinet. The last one stays. Which cabinets are open is remembered on this phone.",
            ],
          },
          {
            h: "The watch list",
            p: [
              "The circle beside a name adds it to Watch. Open the Watch cabinet from the same dropdown. Starring does not trade and does not alert by itself. The list stays on this phone. It is not the single price alarm elsewhere on the desk.",
            ],
          },
          {
            h: "The ticket",
            p: [
              "Pick a row and the chart follows that mint. Buy and sell still ask the wallet. A quote on the ticket is not a fill. Search only filters the cabinet that is open.",
            ],
          },
          {
            h: "The pulse",
            p: [
              "Markets opens on a pulse of the tape already on the page. The ring is the share of that tape that is up. Three movers sit beside it. It is not a second fetch and it is not a fear index. The book stays underneath.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "crew",
    label: "Three seats",
    lede: "The desk is built for a small crew. Three seats. One wallet.",
    pages: [
      {
        id: "seats",
        title: "Who sits where",
        body: [
          {
            h: "The signer",
            p: [
              "One person holds the wallet. Phantom, Solflare, or Backpack. Every buy, sell, USDC send, loan, and business payment waits for that signature. Senda never receives the secret. If the wallet is not in this window, it is not offered.",
            ],
          },
          {
            h: "The operator",
            p: [
              "One person runs the screen. They open markets in the quote list, keep the watch list, write the business contract, and check the registry before they tell someone a program is callable. They do not sign unless they are also the signer.",
            ],
          },
          {
            h: "The model",
            p: [
              "One model, or a person pasting for it, uses the harness token. It calls desk, then list_missions, then quote, then queue_trade. It stops when there is no mission. It cannot raise the cap, cannot sign, and cannot invent a fill. The signer sees the card and decides.",
            ],
          },
          {
            h: "What the three share",
            p: [
              "They share this browser’s harness, the open cabinets, and the signed contract records. They do not share a key. Clearing the site clears the notes, the watch list, and the cabinets. It does not move the tokens. Those stay in the wallet.",
            ],
          },
        ],
      },
      {
        id: "day",
        title: "A working day",
        body: [
          {
            h: "Open",
            p: [
              "Connect the wallet. Open the trading terminal and the markets you actually trade. Star the names you will look at again. If a model is working today, open a harness mission with a bankroll and a daily aim. The aim is the most that can be queued. It is not a promised profit. Pick that mission in the trading box when the order should count against it.",
            ],
          },
          {
            h: "During",
            p: [
              "The operator watches the cabinet. The model queues. The signer signs or releases. A business payment is a separate signature on Contracts, with the address and the sentence filled in. Do not treat a queued card as a fill, and do not treat a saved note as a filed agreement.",
            ],
          },
          {
            h: "Close",
            p: [
              "Release anything still queued if you do not want it waiting tomorrow. The aim comes back when you release. Voiding a contract record does not reverse USDC. Check the wallet, not the note, for what actually moved.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "connect",
    label: "Build",
    lede: "Trading first. Then the tools a builder calls. Nothing on this page signs.",
    pages: [
      {
        id: "door",
        title: "The three doors",
        body: [
          {
            h: "What they can call",
            p: [
              "GET /api/desk?op=trending returns the coins Jupiter is trading. GET /api/desk?op=models returns Brief, Fast, Desk, Reason, Pro, and Floor, with the price of a turn. GET /api/rails returns the cash-out book. World is not that list. GET /api/openapi names the doors. None of those calls signs.",
              "Two kits. The developer kit is those three reads, on this page. The agent kit is POST /api/agent and POST /api/mcp. It can look, quote, and queue. It does not hold a key. A buy is not one venue. Python decides that in senda_route. The phone shows the same list. It does not pick a venue by itself.",
              "POST /api/senda takes one JSON object with a universe and an op. A pay is a Solana Pay link. Phantom signs it. Senda does not hold the key. house quote is a quote. It is not a payout that already landed.",
              "POST /api/mcp is the Model Context Protocol. initialize, then tools/list, then tools/call. The same tools are on POST /api/agent. A harness token is Authorization: Bearer. It is not a wallet key. moe seats Genesis and Utility. A trade seats both. A transfer seats Utility only. Neither expert signs. chains names Solana and fifteen EVM chains. A send is offered only where this desk already sends. rails reads the cash-out book. World is not that book. signs is false, and the call does not send. contracts names the Solidity bearer, the audit, and the Soroban bearer. They are source. That call does not deploy them.",
            ],
          },
          {
            h: "The CLI",
            p: [
              "node cli/senda.mjs desk trending",
              "node cli/senda.mjs desk models",
              "node cli/senda.mjs mcp tools",
              "node cli/senda.mjs mcp call desk --token <the harness token>",
              "node cli/senda.mjs mcp call rails --token <the harness token>",
              "Set SENDA_URL if the desk is not on this machine. The CLI queues and reads. It does not sign. rails reads the cash-out book. It does not send.",
            ],
          },
        ],
      },
      {
        id: "rules",
        title: "What an outside agent does not get",
        body: [
          {
            h: "The signature stays here",
            p: [
              "Open Harness, open a mission, and copy the desk call. The agent quotes, then queues. You sign on this phone. A quote is not a fill.",
              "A private model is different. That key stays in this browser and goes only to the address you typed. Senda does not see it, and that mode does not queue.",
              "The venues that build a transaction are Jupiter Ultra, Raydium, and DFlow. The one that pays more is the one the wallet is asked to sign. A venue that does not build a transaction is not offered.",
            ],
          },
        ],
      },
    ],
  },
];

export function DocsDesk({ bookId }: { bookId?: string }) {
  const start = BOOKS.find((b) => b.id === bookId) ?? BOOKS[0];
  const [bookIdState, setBookId] = useState(start.id);
  const book = BOOKS.find((b) => b.id === bookIdState) ?? BOOKS[0];
  const [pageId, setPageId] = useState(book.pages[0].id);
  const page = book.pages.find((p) => p.id === pageId) ?? book.pages[0];

  function openBook(id: string) {
    const next = BOOKS.find((b) => b.id === id) ?? BOOKS[0];
    setBookId(next.id);
    setPageId(next.pages[0].id);
  }

  useEffect(() => {
    if (!bookId) return;
    openBook(bookId);
  }, [bookId]);

  return (
    <main className="flex min-h-[calc(100dvh-88px)] flex-col bg-black text-white">
      {bookId ? null : (
        <div className="flex gap-6 overflow-x-auto border-b border-white/10 px-6">
          {BOOKS.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => openBook(b.id)}
              className={cn(
                "shrink-0 border-b-2 py-3 text-[13px] tracking-wide",
                b.id === book.id ? "border-[#d6ff4a] text-white" : "border-transparent text-white/40 hover:text-white",
              )}
            >
              {b.label}
            </button>
          ))}
        </div>
      )}
      <div className="grid flex-1 lg:grid-cols-[240px_minmax(0,1fr)_220px]">
        <aside className="border-white/10 px-5 py-8 lg:sticky lg:top-0 lg:h-[calc(100dvh-6rem)] lg:overflow-auto lg:border-r">
          <p className="font-mono text-[10px] tracking-[0.22em] text-[#d6ff4a] uppercase">{book.label}</p>
          <p className="mt-3 text-[13px] leading-6 text-white/45">{book.lede}</p>
          <nav className="mt-6 border-l border-white/10">
            {book.pages.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPageId(p.id)}
                className={cn(
                  "flex w-full items-baseline gap-3 border-l-2 px-3 py-2 text-left text-[13px]",
                  p.id === page.id ? "-ml-px border-[#d6ff4a] text-white" : "border-transparent text-white/45 hover:text-white",
                )}
              >
                <span className="font-mono text-[10px] text-white/35">{String(i + 1).padStart(2, "0")}</span>
                {p.title}
              </button>
            ))}
          </nav>
        </aside>
        <article className="min-w-0 px-6 py-10 lg:px-16 lg:py-14">
          <p className="font-mono text-[10px] tracking-[0.22em] text-white/35 uppercase">Senda · {book.label} · {RELEASE}</p>
          <h1 className="mt-4 max-w-[18ch] font-display text-[2.75rem] leading-[1.05] tracking-tight">{page.title}</h1>
          <p className="mt-5 max-w-[62ch] text-[15px] leading-7 text-white/50">{book.lede}</p>
          {book.id === "connect" ? <BuildBench /> : null}
          <div key={page.id} className="senda-in mt-12 max-w-[68ch] border-t border-white/15">
            {page.body.map((block, i) => (
              <section key={block.h} id={block.h.toLowerCase().replace(/[^a-z0-9]+/g, "-")} className="border-b border-white/10 py-9">
                <p className="font-mono text-[10px] tracking-[0.18em] text-[#d6ff4a]">{String(i + 1).padStart(2, "0")}</p>
                <h2 className="mt-2 font-display text-[1.55rem] leading-tight tracking-tight">{block.h}</h2>
                {block.p.map((para) => (
                  <p key={para.slice(0, 48)} className="mt-4 text-[16.5px] leading-[1.75] text-white/80">
                    {para}
                  </p>
                ))}
              </section>
            ))}
          </div>
        </article>
        <aside className="hidden border-l border-white/10 px-5 py-14 lg:block">
          <p className="font-mono text-[10px] tracking-[0.22em] text-white/35 uppercase">On this page</p>
          <ul className="mt-4 space-y-3 border-l border-white/10 pl-3">
            {page.body.map((block) => (
              <li key={block.h}>
                <a href={`#${block.h.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} className="text-[12px] leading-snug text-white/50 hover:text-white">
                  {block.h}
                </a>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </main>
  );
}
