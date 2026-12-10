export type SoftwareManifest={version:1;provider:"github"|"kiln_git";repository:string;repositoryId:string;commit:string;kind:"software"|"model"|"api"|"agent"|"protocol";description:string;terms:unknown;artifacts:{path:string;sha256:string;bytes:number}[]};
export type ReleaseEvidence={state:"SOURCE_VERIFIED";manifestHash:string;repositoryId:string;commit:string;artifacts:{path:string;sha256:string;bytes:number}[];observedAt:string;buildVerified:false;adminVerified:false;issuanceAuthorized:false};
export function manifestDigest(m:unknown):string;
export function verifyGithubRelease(m:unknown,fetcher?:typeof fetch):Promise<ReleaseEvidence>;
