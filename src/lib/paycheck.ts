/** The counter that cashes the check. Empty fields are not a location. */

import { createServerFn } from "@tanstack/react-start";

export type PaycheckCounter = {
  verified: boolean;
  name: string;
  hours: string;
  checks: string;
  fee: string;
  limit: string;
  who: string;
};

function field(name: string): string {
  return process.env[name]?.trim() || "";
}

export const paycheckCounter = createServerFn({ method: "GET" }).handler(async (): Promise<PaycheckCounter> => {
  const name = field("PAYCHECK_STATION_NAME");
  const hours = field("PAYCHECK_STATION_HOURS");
  const checks = field("PAYCHECK_STATION_CHECKS");
  const fee = field("PAYCHECK_STATION_FEE");
  const limit = field("PAYCHECK_STATION_LIMIT");
  const who = field("PAYCHECK_STATION_WHO");
  return { verified: Boolean(name && hours && checks && fee), name, hours, checks, fee, limit, who };
});
