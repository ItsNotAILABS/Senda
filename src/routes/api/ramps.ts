import { createFileRoute } from "@tanstack/react-router";
import { rampsHook, rampsOrders, rampsRead, rampsRemember, rampsSession } from "@/lib/ramps.server";

export const Route = createFileRoute("/api/ramps")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const wallet = new URL(request.url).searchParams.get("wallet") || "";
          const body = await rampsOrders(wallet);
          return Response.json(body);
        } catch (error) {
          return Response.json(
            { configured: false, sandbox: false, orders: [], error: error instanceof Error ? error.message : "MoneyGram did not answer." },
            { status: 200 },
          );
        }
      },
      POST: async ({ request }) => {
        let body: { op?: string; wallet?: string; id?: string; amount?: number; status?: string; mode?: string } = {};
        const raw = await request.text();
        try {
          body = raw ? (JSON.parse(raw) as typeof body) : {};
        } catch {
          return Response.json({ error: "Send JSON.", configured: false }, { status: 400 });
        }
        try {
          if (!body.op) {
            const hint = await rampsHook(JSON.parse(raw || "{}"));
            return Response.json({ hint: true, ...hint }, { status: hint.error ? 502 : 200 });
          }
          if (body.op === "session") {
            const mode = body.mode === "on-ramp" ? "on-ramp" : "off-ramp";
            const session = await rampsSession(String(body.wallet || ""), mode);
            return Response.json(session, { status: session.configured ? 200 : 409 });
          }
          if (body.op === "remember") {
            const order = await rampsRemember({ id: String(body.id || ""), wallet: String(body.wallet || ""), amount: body.amount, status: body.status });
            return Response.json({ order });
          }
          if (body.op === "status") {
            const order = await rampsRead(String(body.id || ""));
            return Response.json({ order });
          }
          return Response.json({ error: "Unknown op." }, { status: 400 });
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "MoneyGram did not answer.", configured: false }, { status: 400 });
        }
      },
    },
  },
});
