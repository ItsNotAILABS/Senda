import { MarkFace } from "@/components/holding-cards";
import type { HouseListing } from "@/lib/sol-house";

export function TokenMark({
  stock,
  size = 40,
  className,
}: {
  stock: Pick<HouseListing, "symbol" | "image"> & { mint?: string };
  size?: number;
  className?: string;
}) {
  return <MarkFace icon={stock.image} symbol={stock.symbol} mint={stock.mint} size={size} className={className} />;
}