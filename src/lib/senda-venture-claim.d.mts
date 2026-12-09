export type VentureProof={state:"REPO_WRITE_PROOF";wallet:string;repositoryId:string;repository:string;proofCommit:string;sourceCommit:string;termsHash:string;proofHash:string;expiresAt:number;adminVerified:false;issuanceAuthorized:false};
export function inspectClaim(coordinates:string,fetcher?:typeof fetch,now?:number):Promise<VentureProof>;
