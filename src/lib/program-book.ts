/** The programs. Source is here. A binary is not a deploy. */

export type ProgramRow = {
  id: "treasury" | "fund" | "vault" | "cover" | "settle";
  programId: string;
  cluster: "devnet" | "source";
  binary: boolean;
  line: string;
  signs: string;
};

export const PROGRAMS: ProgramRow[] = [
  {
    id: "treasury",
    programId: "DeJVhSszpHrwHonu78hnYxrQxcr6ZEuYgwZmzYQYXpwy",
    cluster: "devnet",
    binary: true,
    line: "A 92-byte treasury. Any program can read it. Any signer can fund it. Draw stays closed until the authority opens it.",
    signs: "The funder signs. The house key is the devnet deployer. It is not a user's Phantom.",
  },
  {
    id: "fund",
    programId: "FdcRjiN8GJmibutLtubvDf8hXavsYpBe7ZAHEyV5VjLJ",
    cluster: "source",
    binary: false,
    line: "The Anchor door. It calls the treasury fund instruction. It does not draw.",
    signs: "The funder signs. There is no built binary in this desk, so it is not deployed from here.",
  },
  {
    id: "vault",
    programId: "GWVRxi8nT7WvSTzFNNzUduFgM32kmvrnVexhTwP79eYk",
    cluster: "source",
    binary: false,
    line: "Locked rules cannot be proposed. A desk key cannot withdraw. Anything else waits seven days, and a fee change does not rewrite shares already minted.",
    signs: "Governance signs a change. There is no built binary, so this desk does not take a deposit into it.",
  },
  {
    id: "cover",
    programId: "4Zsghb1rMfxbM3hAECdTfZBq1wiRNi19V5J3Bm2A4Kta",
    cluster: "devnet",
    binary: true,
    line: "A cover account on devnet. The payer signs. Rent comes from their wallet.",
    signs: "The payer signs. The upgrade authority is the devnet key, not the person using the desk.",
  },
  {
    id: "settle",
    programId: "FAL9BxENMTA4zubme3jRqFWbAUuJyhmFnxSzSx3qiiKE",
    cluster: "source",
    binary: false,
    line: "A piece of software. Open writes the maker and the price. Buy moves USDC to the maker and the parent in one instruction.",
    signs: "The buyer signs. The program chooses the destinations. A client cannot change them.",
  },
];

export type ProgramKind = "Program" | "Market" | "Pool" | "Mint" | "API";

const PROGRAM_NAME: Record<ProgramRow["id"], string> = {
  treasury: "Treasury",
  fund: "Fund",
  vault: "Vault",
  cover: "Cover",
  settle: "Settle",
};

/** The same programs, in the shape the registry page reads. An undeployed source row has no address. */
export const PROGRAM_BOOK: Array<{
  id: string;
  name: string;
  kind: ProgramKind;
  chain: string;
  does: string;
  address: string;
  href: string;
}> = PROGRAMS.map((row) => ({
  id: row.id,
  name: PROGRAM_NAME[row.id],
  kind: "Program",
  chain: row.binary ? "Solana devnet" : "Source. Not deployed from this desk.",
  does: `${row.line} ${row.signs}`,
  address: row.binary ? row.programId : "",
  href: row.binary ? `https://explorer.solana.com/address/${row.programId}?cluster=devnet` : "/docs/contracts",
}));
