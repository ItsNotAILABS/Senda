/** The desk asks the public lightwallet server. The browser does not. */

import { createServerFn } from "@tanstack/react-start";
import { fetchZcashInfra } from "@/lib/zcash-status.mjs";

export const readZcashInfra = createServerFn({ method: "GET" }).handler(async () => fetchZcashInfra());
