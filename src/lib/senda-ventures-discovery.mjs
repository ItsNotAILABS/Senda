import { repoCoordinates, repositorySnapshot } from "./senda-ventures-core.mjs";
// Server-side read-only discovery. Public metadata is not proof of issuer consent.
export async function discoverRepository(coordinates, fetcher = fetch) {
  const {owner,repo} = repoCoordinates(coordinates);
  const base = "https://api.github.com/repos/" + encodeURIComponent(owner) + "/" + encodeURIComponent(repo);
  const headers = {Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"};
  const read = async (url) => {
    const response = await fetcher(url,{headers,redirect:"error",signal:AbortSignal.timeout(8000)});
    if (!response.ok) throw new Error("GitHub source unavailable: "+response.status);
    return response.json();
  };
  const data = await read(base);
  if (data.private !== false || data.full_name?.toLowerCase() !== (owner+"/"+repo).toLowerCase() ||
      typeof data.default_branch !== "string" || !data.default_branch)
    throw new Error("Repository identity mismatch");
  const commit = await read(base+"/commits/"+encodeURIComponent(data.default_branch));
  return repositorySnapshot(data,commit,new Date().toISOString());
}
