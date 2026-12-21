/** A read of the public Zcash lightwallet server. This desk does not hold a key and does not send. */

export const ZCASH_LIGHTWALLET = "https://lwd.zfnd.org/status";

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
  };
}

export async function fetchZcashInfra() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(ZCASH_LIGHTWALLET, {
      signal: ctrl.signal,
      headers: { accept: "application/json", "user-agent": "Senda" },
    });
    if (!res.ok) return closed("The lightwallet server did not answer. Nothing was sent.");
    return readZcashStatus(await res.json());
  } catch {
    return closed("The lightwallet server did not answer. Nothing was sent.");
  } finally {
    clearTimeout(timer);
  }
}
