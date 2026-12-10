import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {listCorridors} from "../../services/latam-money/rails.mjs";
export type MoneyCorridor={
 id:string;from:string;to:string;input:string;output:string;rail:string;provider:string;
 class:string;availability:string;requires:string[];payoutConnected:boolean;
 providerQuoteAvailable:boolean;note:string;
};
/** Public capability lookup. Never returns a transfer instruction or bank identifier. */
export const getMoneyCorridors=createServerFn({method:"POST"})
 .validator((input:unknown)=>z.object({
  from:z.enum(["US","GLOBAL"]).optional(),
  to:z.enum(["US","MX","BR","CO","AR","GLOBAL"]).optional()
 }).parse(input))
 .handler(async({data}):Promise<MoneyCorridor[]>=>{
  return listCorridors(data).map(row=>({...row}));
 });
