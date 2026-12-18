/** Analytics and a customer book, rebuilt from settled sales. Nothing here is stored. */

export type SettledSale = {
  id: string;
  at: number;
  wallet: string;
  storefront: string;
  total: number;
  tip: number;
  discount: number;
  items: { name: string; price: number }[];
};

export type SaleAlias = { wallet: string; name: string };

export type CustomerRow = {
  name: string;
  wallets: string[];
  payments: number;
  spent: number;
  first: number;
  last: number;
  repeat: boolean;
  items: string[];
};

export type SettledBooks = {
  asOf: number;
  period: "day" | "week" | "month";
  collected: number;
  sales: number;
  discounts: number;
  gross: number;
  skipped: number;
  customers: CustomerRow[];
  footprint: { volume: number; payers: number; merchants: number };
};

function cents(n: number): number {
  return Math.round(n * 100);
}

function dollars(n: number): number {
  return n / 100;
}

export function periodStart(period: "day" | "week" | "month", now: number): number {
  const d = new Date(now);
  const day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  if (period === "day") return day;
  if (period === "month") return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const monday = d.getUTCDay() === 0 ? 6 : d.getUTCDay() - 1;
  return day - monday * 86_400_000;
}

export function readBooks(
  records: SettledSale[],
  opts: { now: number; period: "day" | "week" | "month"; storefront?: string; item?: string; aliases?: SaleAlias[] },
): SettledBooks {
  const start = periodStart(opts.period, opts.now);
  const wantStore = opts.storefront?.trim() || "";
  const wantItem = opts.item?.trim().toLowerCase() || "";
  let skipped = 0;
  let collected = 0;
  let tips = 0;
  let discounts = 0;
  const inWindow: SettledSale[] = [];
  for (const row of records) {
    if (!Number.isFinite(row.at) || row.at <= 0) {
      skipped += 1;
      continue;
    }
    if (row.at < start || row.at > opts.now) continue;
    if (wantStore && row.storefront !== wantStore) continue;
    if (wantItem && !row.items.some((item) => item.name.toLowerCase() === wantItem)) continue;
    inWindow.push(row);
    collected += cents(row.total);
    tips += cents(row.tip);
    discounts += cents(row.discount);
  }
  const alias = new Map((opts.aliases || []).filter((row) => row.name.trim() && row.wallet).map((row) => [row.wallet, row.name.trim()]));
  const groups = new Map<string, CustomerRow>();
  for (const row of inWindow) {
    if (!row.wallet) {
      skipped += 1;
      continue;
    }
    const name = alias.get(row.wallet) || "";
    const key = name ? `name:${name}` : `wallet:${row.wallet}`;
    const have = groups.get(key) || {
      name,
      wallets: [],
      payments: 0,
      spent: 0,
      first: row.at,
      last: row.at,
      repeat: false,
      items: [],
    };
    if (!have.wallets.includes(row.wallet)) have.wallets.push(row.wallet);
    have.payments += 1;
    have.spent += cents(row.total);
    have.first = Math.min(have.first, row.at);
    have.last = Math.max(have.last, row.at);
    have.repeat = have.payments > 1;
    for (const item of row.items) {
      if (item.name && !have.items.includes(item.name)) have.items.push(item.name);
    }
    groups.set(key, have);
  }
  const customers = [...groups.values()]
    .map((row) => ({ ...row, spent: dollars(row.spent) }))
    .sort((a, b) => b.spent - a.spent);
  const merchants = new Set(inWindow.map((row) => row.storefront).filter(Boolean));
  return {
    asOf: opts.now,
    period: opts.period,
    collected: dollars(collected),
    sales: dollars(collected - tips),
    discounts: dollars(discounts),
    gross: dollars(collected + discounts),
    skipped,
    customers,
    footprint: { volume: dollars(collected), payers: customers.reduce((n, row) => n + row.wallets.length, 0), merchants: merchants.size },
  };
}

/** A paid job is a settled sale only when the signature and the paying wallet are on the row. */
export function saleFromWork(row: {
  id: string;
  status: string;
  signature: string;
  payer?: string;
  paidAt?: number;
  createdAt: number;
  usd: number;
  title: string;
  role: string;
  poster: string;
  worker: string;
}): SettledSale | null {
  if (row.status !== "paid" || row.signature.length < 32 || !row.payer) return null;
  const storefront = row.role === "offer" ? row.poster : row.worker;
  return {
    id: row.id,
    at: row.paidAt && row.paidAt > 0 ? row.paidAt : row.createdAt,
    wallet: row.payer,
    storefront,
    total: row.usd,
    tip: 0,
    discount: 0,
    items: [{ name: row.title, price: row.usd }],
  };
}

export function booksFromWork(
  rows: Parameters<typeof saleFromWork>[0][],
  opts: { now: number; period: "day" | "week" | "month"; aliases?: SaleAlias[] },
): SettledBooks {
  const sales: SettledSale[] = [];
  let skipped = 0;
  for (const row of rows) {
    if (row.status !== "paid") continue;
    const sale = saleFromWork(row);
    if (!sale) skipped += 1;
    else sales.push(sale);
  }
  const book = readBooks(sales, opts);
  return { ...book, skipped: book.skipped + skipped };
}
