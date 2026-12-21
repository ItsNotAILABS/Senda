import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

export function PortfolioNav({ current }: { current: "holdings" | "loans" | "agents" }) {
  const item = "min-h-10 rounded-full px-4 text-sm font-semibold";
  return (
    <div className="flex flex-wrap gap-1">
      <Link to="/vault" className={cn(item, current === "holdings" ? "bg-white text-black" : "border border-white/15 text-muted")}>
        Holdings
      </Link>
      <Link to="/vault/loans" className={cn(item, current === "loans" ? "bg-white text-black" : "border border-white/15 text-muted")}>
        Loans
      </Link>
      <Link to="/vault/coffer" className={cn(item, current === "agents" ? "bg-white text-black" : "border border-white/15 text-muted")}>
        Agent account
      </Link>
    </div>
  );
}
