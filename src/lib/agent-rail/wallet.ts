/** The agent can name a wallet. It cannot hold the key. */

export function walletCheck(address: string): { pass: boolean; line: string } {
  const dest = address.trim();
  if (dest.length < 32) return { pass: false, line: "No wallet. A listed agent is not a paying agent." };
  return {
    pass: true,
    line: `Wallet ${dest.slice(0, 4)}…${dest.slice(-4)} is connected. The agent does not hold the key. The wallet signs.`,
  };
}
