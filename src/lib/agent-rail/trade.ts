/** A route is a rank. It is not a fill, and it is not a pass unless a book answered. */

export function tradeCheck(line: string | null): { pass: boolean; line: string } {
  if (!line) return { pass: false, line: "No route was read." };
  if (line.includes("Neither book quoted")) return { pass: false, line: "Neither book quoted. The trade path did not answer." };
  const head = line.split("\n")[0] || "Route";
  return { pass: true, line: `${head}. A rank is not a fill.` };
}

export function capCheck(maxUsd: number, cap: number): { pass: boolean; line: string } {
  const pass = maxUsd > 0 && maxUsd <= cap;
  return {
    pass,
    line: pass ? `Cap $${maxUsd} sits inside the spend cap of $${cap}.` : `Cap $${maxUsd} is outside the spend cap of $${cap}.`,
  };
}
