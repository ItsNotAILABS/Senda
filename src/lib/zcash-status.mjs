/** A read of the public Zcash lightwallet server. This desk does not hold a key and does not send. */

export const ZCASH_LIGHTWALLET = "https://lwd.zfnd.org/status";
export const ZCASH_HEIGHT = "https://api.blockchair.com/zcash/stats";

function commas(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function height(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
}

function closed(line) {
  return {
    schema: "senda.zcash-infra.v1",
    ok: false,
    signs: false,
    holdsKey: false,
    service: "",
    network: "",
    version: "",
    status: "",
    visibleTip: null,
    settledTip: null,
    ageSeconds: null,
    line,
  };
}

export function readZcashStatus(body) {
  const row = body && typeof body === "object" ? body : {};
  const status = typeof row.status === "string" ? row.status : "";
  const network = typeof row.network === "string" ? row.network : "";
  const service = typeof row.service === "string" ? row.service : "";
  const version = typeof row.version === "string" ? row.version : "";
  const visibleTip = height(row.served_visible_tip_height);
  const settledTip = height(row.served_settled_tip_height);
  const ageSeconds = height(row.served_epoch_age_seconds);
  const ready = status === "ready" && network === "zcash-mainnet" && visibleTip != null;
  if (!ready) {
    return {
      ...closed("The lightwallet server did not give a mainnet tip. Nothing was sent."),
      service,
      network,
      version,
      status,
      visibleTip,
      settledTip,
      ageSeconds,
    };
  }
  const settled = settledTip == null ? "" : ` Settled tip ${commas(settledTip)}.`;
  const age = ageSeconds == null ? "" : ageSeconds <= 120 ? ` Served ${ageSeconds} seconds ago.` : ` That tip is ${ageSeconds} seconds old.`;
  return {
    schema: "senda.zcash-infra.v1",
    ok: true,
    signs: false,
    holdsKey: false,
    service,
    network,
    version,
    status,
    visibleTip,
    settledTip,
    ageSeconds,
    line: `Zinder is serving Zcash mainnet. Visible tip ${commas(visibleTip)}.${settled}${age} This desk does not hold a key and does not send ZEC.`,
    source: "lightwallet",
  };
}

export function readBlockchair(body) {
  const blocks = body && typeof body === "object" ? body.data && body.data.blocks : null;
  return typeof blocks === "number" && Number.isFinite(blocks) && blocks >= 1_000_000 ? Math.floor(blocks) : null;
}

/** Lightwallet first. The public height is only used when that server did not give a mainnet tip. */
export function statusFrom(lightBody, chairBody) {
  const light = readZcashStatus(lightBody);
  if (light.ok) return light;
  const tip = readBlockchair(chairBody);
  if (tip == null) return light;
  return {
    ...closed("The lightwallet server did not give a mainnet tip. Nothing was sent."),
    ok: true,
    network: "zcash-mainnet",
    status: "height",
    visibleTip: tip,
    source: "blockchair",
    line: `Zcash mainnet height ${commas(tip)}, from the public chain stats. The lightwallet server did not give a tip. This desk does not hold a key and does not send ZEC.`,
  };
}

export function readZecPrice(body) {
  const usd = body && typeof body === "object" && body.zcash && typeof body.zcash.usd === "number" ? body.zcash.usd : null;
  const change = body && body.zcash && typeof body.zcash.usd_24h_change === "number" ? body.zcash.usd_24h_change : null;
  if (!(usd > 0)) {
    return { ok: false, signs: false, holdsKey: false, usd: null, change: null, line: "No ZEC price. Nothing was priced." };
  }
  return {
    ok: true,
    signs: false,
    holdsKey: false,
    usd,
    change,
    source: "coingecko",
    line: `ZEC ${usd}. A quote, not a fill. This desk does not hold a key and does not send ZEC.`,
  };
}

export async function fetchZcashInfra() {
  const light = await pullJson(ZCASH_LIGHTWALLET);
  const ready = readZcashStatus(light).ok;
  const chair = ready ? null : await pullJson(ZCASH_HEIGHT);
  return statusFrom(light, chair);
}

async function pullJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { accept: "application/json", "user-agent": "Senda" },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
