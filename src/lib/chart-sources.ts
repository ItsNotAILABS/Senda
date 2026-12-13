/** One list of chart books. The pool candles stay here. TradingView is a second window, not a replacement. */

export const CHART_SOURCES = [
  { id: "desk", label: "Senda candles", line: "The pool, drawn on this page." },
  { id: "price", label: "Senda line", line: "The same pool as a line." },
  { id: "mark", label: "DefiLlama", line: "A second price, not the pool." },
  { id: "tv", label: "TradingView", line: "Their chart, when the name is listed there." },
] as const;

export type ChartSource = (typeof CHART_SOURCES)[number]["id"];

const TV: Record<string, string> = {
  SOL: "BINANCE:SOLUSDT",
  BTC: "BINANCE:BTCUSDT",
  ETH: "BINANCE:ETHUSDT",
  JUP: "BINANCE:JUPUSDT",
  BONK: "BINANCE:BONKUSDT",
  WIF: "BINANCE:WIFUSDT",
  RENDER: "BINANCE:RENDERUSDT",
  PYTH: "BINANCE:PYTHUSDT",
};

export function tradingViewSymbol(symbol: string): string | null {
  const key = symbol.trim().toUpperCase();
  return TV[key] || null;
}

export function tradingViewSrc(symbol: string): string | null {
  const listed = tradingViewSymbol(symbol);
  if (!listed) return null;
  const config = {
    autosize: true,
    symbol: listed,
    interval: "15",
    timezone: "Etc/UTC",
    theme: "dark",
    style: "1",
    locale: "en",
    hide_top_toolbar: false,
    hide_legend: false,
    hide_side_toolbar: false,
    allow_symbol_change: true,
    withdateranges: true,
    details: true,
    save_image: true,
    studies: ["RSI@tv-basicstudies", "MASimple@tv-basicstudies"],
    support_host: "https://www.tradingview.com",
  };
  return `https://www.tradingview-widget.com/embed-widget/advanced-chart/?locale=en#${encodeURIComponent(JSON.stringify(config))}`;
}
