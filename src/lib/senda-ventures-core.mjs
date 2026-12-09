// Pure policy: no wallet or network calls.
export const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
export const DECIMALS = 6;
export function requireDevnet(hash) {
  if (hash !== DEVNET_GENESIS) throw new Error("Not Solana devnet");
}
export function testSupply(value) {
  if (typeof value !== "string" || !/^[1-9][0-9]{0,8}$/.test(value))
    throw new Error("Specify whole test tokens, 1 through 999999999");
  return BigInt(value) * 10n ** BigInt(DECIMALS);
}
export function repoCoordinates(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/.test(value))
    throw new Error("Expected GitHub owner/repo");
  const [owner, repo] = value.split("/");
  if (repo === "." || repo === "..") throw new Error("Invalid repository");
  return { owner, repo };
}
export function repositorySnapshot(data, commit, observedAt) {
  if (!Number.isSafeInteger(data?.id) || data.id < 1 || data.private !== false ||
      typeof data.full_name !== "string" || typeof data.default_branch !== "string" ||
      typeof commit?.sha !== "string" || !/^[a-f0-9]{40}$/.test(commit.sha))
    throw new Error("Unverified repository snapshot");
  const {owner, repo} = repoCoordinates(data.full_name);
  return { repositoryId: String(data.id), repository: owner + "/" + repo,
    url: "https://github.com/" + owner + "/" + repo,
    commit: commit.sha, defaultBranch: data.default_branch, observedAt,
    ownerConsent: "UNVERIFIED", tokenMint: null, tradable: false };
}
export function validateMint(mint, supply) {
  if (mint.decimals !== DECIMALS || mint.supply !== supply ||
      mint.mintAuthority !== null || mint.freezeAuthority !== null ||
      mint.isInitialized !== true) throw new Error("Mint state mismatch");
}
