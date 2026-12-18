import { createFileRoute } from "@tanstack/react-router";
import { buildTransfer, parseLegs, payAction, buildBatch } from "@/lib/chain-actions";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "Content-Type, Authorization, Accept",
  "access-control-expose-headers": "Content-Type",
};

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: CORS });
}

export const Route = createFileRoute("/api/actions/$")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const path = url.pathname.replace(/\/$/, "");
        if (path.endsWith("/pay")) {
          return json(payAction(url.origin, url.searchParams.get("to") || "", url.searchParams.get("amount") || "", url.searchParams.get("asset") || "USDC"));
        }
        if (path.endsWith("/batch")) {
          return json({
            type: "action",
            icon: `${url.origin}/images/orbit.jpg`,
            title: "Batch pay with Senda",
            description: "Pay up to 20 wallets in one or more transactions. You sign. Senda does not.",
            label: "Pay",
            links: {
              actions: [
                {
                  label: "Build",
                  href: `${url.origin}/api/actions/batch?asset=USDC`,
                  parameters: [
                    { name: "legs", label: "address:amount,address:amount", required: true },
                    { name: "asset", label: "USDC, USDT, or SOL", required: false },
                  ],
                },
              ],
            },
          });
        }
        return json({ error: "That action is not on this node." }, 404);
      },
      POST: async ({ request }) => {
        const url = new URL(request.url);
        const path = url.pathname.replace(/\/$/, "");
        let body: { account?: string } = {};
        try {
          body = (await request.json()) as { account?: string };
        } catch {
          body = {};
        }
        const account = body.account || "";
        try {
          if (path.endsWith("/pay")) {
            const asset = (url.searchParams.get("asset") || "USDC").toUpperCase();
            if (asset !== "USDC" && asset !== "USDT" && asset !== "SOL") return json({ message: "Asset is USDC, USDT, or SOL." }, 400);
            const built = await buildTransfer(account, url.searchParams.get("to") || "", Number(url.searchParams.get("amount") || 0), asset);
            return json({ type: "transaction", transaction: built.unsigned, message: built.note });
          }
          if (path.endsWith("/batch")) {
            const asset = (url.searchParams.get("asset") || "USDC").toUpperCase();
            if (asset !== "USDC" && asset !== "USDT" && asset !== "SOL") return json({ message: "Asset is USDC, USDT, or SOL." }, 400);
            const built = await buildBatch(account, parseLegs(url.searchParams.get("legs") || ""), asset);
            return json({ type: "transaction", transaction: built.unsigned, message: `${built.count} transaction${built.count === 1 ? "" : "s"}. ${built.note}` });
          }
        } catch (error) {
          return json({ message: error instanceof Error ? error.message : "The action did not build." }, 400);
        }
        return json({ message: "That action is not on this node." }, 404);
      },
    },
  },
});
