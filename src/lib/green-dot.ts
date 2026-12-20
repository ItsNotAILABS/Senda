/** Cash stores. Green Dot’s own list when the program is set. Otherwise the chains they name, from the map. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type GreenStore = {
  id: string;
  name: string;
  line: string;
  miles: number | null;
  lat: number | null;
  lng: number | null;
};

const CHAINS = ["Walmart", "CVS Pharmacy", "Walgreens", "7-Eleven", "Rite Aid"] as const;
const DALLAS = { lat: 32.7767, lng: -96.797 };

export function chainName(name: string): string | null {
  const n = name.toLowerCase();
  if (n.includes("walmart")) return "Walmart";
  if (n.includes("cvs")) return "CVS";
  if (n.includes("walgreen")) return "Walgreens";
  if (n.includes("7-eleven") || n.includes("7 eleven")) return "7-Eleven";
  if (n.includes("rite aid")) return "Rite Aid";
  return null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function num(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function milesBetween(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const r = 3958.8;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)));
}

function asStores(body: unknown): GreenStore[] {
  const root = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const raw = Array.isArray(body) ? body : Array.isArray(root.locations) ? root.locations : Array.isArray(root.stores) ? root.stores : Array.isArray(root.retailers) ? root.retailers : [];
  const out: GreenStore[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const item = row as Record<string, unknown>;
    const name = text(item.name) || text(item.retailerName) || text(item.storeName);
    const street = text(item.address) || text(item.addressLine1) || text(item.street);
    const city = text(item.city);
    const region = text(item.state) || text(item.region);
    const line = [street, [city, region].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
    if (!name || !line) continue;
    out.push({
      id: text(item.id) || text(item.locationId) || `${name}|${line}`,
      name,
      line,
      miles: num(item.distance) ?? num(item.miles),
      lat: num(item.latitude) ?? num(item.lat),
      lng: num(item.longitude) ?? num(item.lng) ?? num(item.lon),
    });
    if (out.length >= 16) break;
  }
  return out;
}

async function pointFor(place: string): Promise<{ lat: number; lng: number } | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&q=${encodeURIComponent(place)}`;
  const res = await fetch(url, { headers: { accept: "application/json", "user-agent": "Senda/1.0 (cash locations)" }, signal: AbortSignal.timeout(12_000) });
  if (!res.ok) return null;
  const rows = (await res.json().catch(() => [])) as { lat?: string; lon?: string }[];
  const lat = Number(rows[0]?.lat);
  const lng = Number(rows[0]?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

async function mapStores(lat: number, lng: number, span = 0.22): Promise<GreenStore[]> {
  const viewbox = `${lng - span},${lat + span * 0.72},${lng + span},${lat - span * 0.72}`;
  const lists = await Promise.all(
    CHAINS.map(async (chain) => {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=4&addressdetails=1&bounded=1&countrycodes=us&viewbox=${viewbox}&q=${encodeURIComponent(chain)}`;
      const res = await fetch(url, { headers: { accept: "application/json", "user-agent": "Senda/1.0 (cash locations)" }, signal: AbortSignal.timeout(12_000) }).catch(() => null);
      if (!res?.ok) return [] as GreenStore[];
      const rows = (await res.json().catch(() => [])) as { name?: string; lat?: string; lon?: string; address?: Record<string, string> }[];
      const out: GreenStore[] = [];
      for (const row of rows) {
        const brand = chainName(row.name || "");
        const latN = Number(row.lat);
        const lngN = Number(row.lon);
        const address = row.address || {};
        if (!brand || address.country_code !== "us" || !Number.isFinite(latN) || !Number.isFinite(lngN)) continue;
        const miles = milesBetween(lat, lng, latN, lngN);
        if (miles > (span > 0.3 ? 34 : 18)) continue;
        const street = [address.house_number, address.road].filter(Boolean).join(" ");
        const city = address.city || address.town || address.village || "";
        const line = [street, [city, address.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
        if (!line) continue;
        out.push({ id: `${brand}|${latN.toFixed(4)}|${lngN.toFixed(4)}`, name: row.name || brand, line, miles, lat: latN, lng: lngN });
      }
      return out;
    }),
  );
  const seen = new Set<string>();
  return lists
    .flat()
    .filter((row) => (seen.has(row.id) ? false : (seen.add(row.id), true)))
    .sort((a, b) => (a.miles ?? 99) - (b.miles ?? 99))
    .slice(0, 16);
}

export const greenDotStores = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        lat: z.number().gte(-90).lte(90).optional(),
        lng: z.number().gte(-180).lte(180).optional(),
        place: z.string().trim().max(80).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<{ ok: true; stores: GreenStore[]; from: "greendot" | "map" } | { ok: false; error: string }> => {
    const place = data.place?.trim() || "";
    const dfw = place.toLowerCase() === "dfw";
    const named = !dfw && place ? await pointFor(place.includes(",") ? place : `${place}, United States`) : null;
    if (place && !dfw && !named) return { ok: false, error: "That city did not resolve in the US." };
    const lat = dfw ? 32.756 : named?.lat ?? data.lat ?? DALLAS.lat;
    const lng = dfw ? -96.953 : named?.lng ?? data.lng ?? DALLAS.lng;
    const base = process.env.GREEN_DOT_BASE?.trim();
    const program = process.env.GREEN_DOT_PROGRAM?.trim();
    const token = process.env.GREEN_DOT_TOKEN?.trim();
    if (base && program && token && !dfw && !place) {
      const url = `${base.replace(/\/$/, "")}/programs/${encodeURIComponent(program)}/locations/retail?latitude=${lat}&longitude=${lng}&radius=10&features=swipeReload,eCash&pageSize=16`;
      const res = await fetch(url, {
        headers: { authorization: `Bearer ${token}`, accept: "application/json", "x-request-id": crypto.randomUUID() },
        signal: AbortSignal.timeout(12_000),
      }).catch(() => null);
      if (res?.ok) {
        const stores = asStores(await res.json().catch(() => null));
        if (stores.length) return { ok: true, stores, from: "greendot" };
      }
    }
    const stores = await mapStores(lat, lng, dfw ? 0.48 : 0.22);
    if (!stores.length) return { ok: false, error: "No cash store on the map for that point." };
    return { ok: true, stores, from: "map" };
  });

/** A code Green Dot returned. An empty body is not a barcode. */
export function pickupCode(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const row = body as Record<string, unknown>;
  const nested = row.transfer && typeof row.transfer === "object" ? (row.transfer as Record<string, unknown>) : {};
  for (const value of [row.claimCode, row.claim_code, row.barcode, row.pickupCode, row.pickup_code, nested.claimCode, nested.barcode]) {
    if (typeof value === "string" && value.trim().length >= 4) return value.trim();
  }
  return "";
}

/** Cash pickup. This is not the deposit locator. No code is made on this desk. */
export const greenDotPickup = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ usd: z.number().positive().max(2500) }).parse(input))
  .handler(async ({ data }): Promise<{ ok: true; code: string } | { ok: false; error: string }> => {
    const base = process.env.GREEN_DOT_BASE?.trim();
    const token = process.env.GREEN_DOT_TOKEN?.trim();
    const customer = process.env.GREEN_DOT_CUSTOMER_ID?.trim();
    const link = process.env.GREEN_DOT_CASH_LINK?.trim();
    if (!base || !token || !customer || !link) {
      return { ok: false, error: "Green Dot has not issued a cash-pickup link. No barcode was made." };
    }
    const res = await fetch(`${base.replace(/\/$/, "")}/transfers`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json",
        "content-type": "application/json",
        "x-request-id": crypto.randomUUID(),
      },
      body: JSON.stringify({ customerId: customer, linkId: link, amount: data.usd, currency: "USD", type: "cash" }),
      signal: AbortSignal.timeout(12_000),
    });
    const body = await res.json().catch(() => null);
    const code = pickupCode(body);
    if (!res.ok || !code) return { ok: false, error: res.ok ? "Green Dot did not return a pickup code." : `Green Dot answered ${res.status}. No barcode was made.` };
    return { ok: true, code };
  });
