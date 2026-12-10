export type StudioPath="index.html"|"style.css"|"app.js";
export type StudioFiles=Record<StudioPath,string>;
export const PATHS:StudioPath[];
export function validateFiles(files:unknown):StudioFiles;
export function sourceDigest(files:unknown):string;
export function validateProposal(value:unknown,path:StudioPath):{replacement:string;summary:string};
