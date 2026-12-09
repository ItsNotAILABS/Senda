export const DEVNET_GENESIS:string;
export const DECIMALS:number;
export function requireDevnet(hash:string):void;
export function testSupply(value:string):bigint;
export function repoCoordinates(value:string):{owner:string;repo:string};
export function validateMint(mint:{decimals:number;supply:bigint;mintAuthority:unknown;freezeAuthority:unknown;isInitialized:boolean}, supply:bigint):void;
