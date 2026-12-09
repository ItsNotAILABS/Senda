import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {discoverRepository} from "./senda-ventures-discovery.mjs";

export const inspectVenture = createServerFn({method:"POST"})
 .validator((raw:unknown)=>z.object({repository:z.string().trim().min(3).max(140)}).parse(raw))
 .handler(async({data})=>{
  try { return {state:"ready" as const, snapshot:await discoverRepository(data.repository)}; }
  catch { return {state:"unavailable" as const, message:"Public GitHub repository unavailable or invalid. No listing was created."}; }
 });

import {inspectClaim} from "./senda-venture-claim.mjs";
export const inspectVentureProof=createServerFn({method:"POST"})
 .validator((raw:unknown)=>z.object({repository:z.string().trim().min(3).max(140)}).parse(raw))
 .handler(async({data})=>{
  try{return {state:"ready" as const,proof:await inspectClaim(data.repository)};}
  catch{return {state:"unavailable" as const,message:"Current repository write proof missing, expired or invalid. Issuance remains locked."};}
 });
