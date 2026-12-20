/** Every vault this desk already has. They are not one product. */

export type VaultSeat = {
  id: string;
  name: string;
  count: string;
  holds: string;
  signs: string;
  href: string;
};

export const VAULT_SEATS: VaultSeat[] = [
  { id: "holdings", name: "Holdings", count: "This wallet", holds: "The tokens on the connected wallet", signs: "You", href: "/vault" },
  { id: "jito", name: "JitoSOL", count: "1 receipt", holds: "Staked SOL. The token stays in the wallet.", signs: "You, through Jupiter", href: "/vault" },
  { id: "msol", name: "mSOL", count: "1 receipt", holds: "Marinade staked SOL.", signs: "You, through Jupiter", href: "/vault" },
  { id: "bsol", name: "bSOL", count: "1 receipt", holds: "BlazeStake SOL.", signs: "You, through Jupiter", href: "/vault" },
  { id: "jupsol", name: "JupSOL", count: "1 receipt", holds: "Jupiter staked SOL.", signs: "You, through Jupiter", href: "/vault" },
  { id: "inf", name: "INF", count: "1 receipt", holds: "Sanctum’s pool of staked SOL.", signs: "You, through Jupiter", href: "/vault" },
  { id: "kamino", name: "Kamino", count: "Their list", holds: "Each Kamino vault is its own share token.", signs: "You, if Jupiter has a pool", href: "/vault" },
  { id: "loans", name: "Loans", count: "2 books", holds: "Kamino and Aave. This desk does not hold the debt.", signs: "You", href: "/vault/loans" },
  { id: "sleeve", name: "Cash sleeve", count: "1", holds: "USDC wrapped on this desk, sent back the same way.", signs: "You", href: "/vault/sleeve" },
  { id: "pockets", name: "Pockets", count: "Named", holds: "Named cash, and a USDC contract.", signs: "You", href: "/vault/pockets" },
  { id: "coffer-trade", name: "Coffer trading", count: "1 address", holds: "Production trading. The address does not change when you switch.", signs: "Coffer key. Not this page.", href: "/vault/coffer" },
  { id: "coffer-send", name: "Coffer transfers", count: "1 address", holds: "Sends leave this address.", signs: "Coffer key. Not this page.", href: "/vault/coffer" },
  { id: "coffer-bank", name: "Coffer bank", count: "1 address", holds: "House money stays on this address.", signs: "Coffer key. Not this page.", href: "/vault/coffer" },
  { id: "coffer-neo", name: "Coffer neobank", count: "1 address", holds: "Funding and withdrawal use this address.", signs: "Coffer key. Not this page.", href: "/vault/coffer" },
  { id: "coffer-cap", name: "Coffer limit", count: "1 cap", holds: "A send over the cap is refused. The key stays sealed.", signs: "Nobody, until it is under the cap", href: "/vault/coffer" },
  { id: "coffer-hold", name: "Coffer hold", count: "1 address", holds: "A second address on the same login.", signs: "The same login. Not an agent.", href: "/vault/coffer" },
  { id: "portal", name: "Portal", count: "Up to 12", holds: "Inner vaults: a note, a Solana key, or an EVM key. Sealed on this phone.", signs: "The passphrase. They do not sign a trade.", href: "/vault/portal" },
  { id: "gift", name: "Gift", count: "Each link", holds: "A fresh key in the link. The server never sees it.", signs: "Whoever opens the link", href: "/payments/gift" },
  { id: "park", name: "Park", count: "1 address", holds: "A second Solana address. It does not trade.", signs: "That address’s own wallet", href: "/vault" },
  { id: "mandate", name: "Anchor mandate", count: "1 program, source", holds: "Locked rules and a seven-day wait. Not deployed. Not a deposit.", signs: "Governance, once it is deployed", href: "/docs/contracts" },
];
