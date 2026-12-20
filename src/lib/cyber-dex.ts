import {createServerFn} from "@tanstack/react-start";
import {authMiddleware} from "@/lib/auth/middleware";
import {validateCyberRequest,type CyberQuote} from "./cyber-dex.mjs";
export const compareCyberRoutes=createServerFn({method:"POST"})
 .middleware([authMiddleware])
 .validator(validateCyberRequest)
 .handler(async({data}):Promise<CyberQuote>=>{
  const {fetchCyberQuote}=await import("./cyber-dex.mjs");
  return fetchCyberQuote(data);
 });
