import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** Python admits the message. Go checks the same bytes. The key stays on the phone. */
export const admitPhoneMessage = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ message: z.string().regex(/^[0-9a-fA-F]+$/).max(2464) }).parse(input))
  .handler(async ({ data }) => {
    const { goBin, pyJson, runHost } = await import("@/lib/host-engine");
    const decided = (await pyJson(
      "senda_wallet",
      JSON.stringify({ op: "admit", message: data.message }),
    )) as { ok?: boolean; reason?: string; kind?: string };
    if (!decided.ok) return { ok: false as const, reason: decided.reason || "Python refused the message." };
    const bin = await goBin("sendawallet", "sendawallet");
    const raw = await runHost(bin, [], JSON.stringify({ op: "admit", message: data.message }));
    const checked = JSON.parse(raw) as { ok?: boolean; reason?: string; kind?: string };
    if (!checked.ok) return { ok: false as const, reason: checked.reason || "Go refused the message." };
    if (checked.kind !== decided.kind) return { ok: false as const, reason: "The two checks did not agree." };
    return { ok: true as const, kind: decided.kind || "legacy" };
  });
