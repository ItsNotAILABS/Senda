export type RepositorySnapshot = { repositoryId:string; repository:string; url:string; commit:string; defaultBranch:string; observedAt:string; ownerConsent:"UNVERIFIED"; tokenMint:null; tradable:false };
export function discoverRepository(coordinates:string, fetcher?:typeof fetch):Promise<RepositorySnapshot>;
