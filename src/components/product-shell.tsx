import type { ReactNode } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

export type ProductPage = { href: string; label: string; hint: string };

function lit(path: string, href: string, pages: ProductPage[]) {
  const bare = href.split("?")[0];
  if (path === bare) return true;
  const child = pages.some((p) => {
    const other = p.href.split("?")[0];
    return other !== bare && (path === other || path.startsWith(`${other}/`));
  });
  if (child) return false;
  return path.startsWith(`${bare}/`);
}

export function ProductShell({
  title,
  pages,
  children,
  phoneTabs = false,
}: {
  title: string;
  pages: ProductPage[];
  children: ReactNode;
  phoneTabs?: boolean;
}) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();

  return (
    <div className="flex min-h-[calc(100dvh-4.25rem)] flex-col lg:flex-row">
      <nav aria-label={title + " navigation"} className={cn("flex shrink-0 flex-nowrap overflow-x-auto border-b border-white/10 px-3 lg:w-56 lg:flex-col lg:gap-0.5 lg:overflow-y-auto lg:border-r lg:border-b-0 lg:bg-[#090b10] lg:px-2 lg:py-3", phoneTabs ? "gap-4 py-0" : "gap-1 py-2")}>
        <p className="hidden px-2 pt-1 pb-2 text-[10px] tracking-[0.18em] text-subtle uppercase lg:block">{title}</p>
        {pages.map((p) => {
          const on = lit(path, p.href, pages);
          return (
            <button
              key={p.href}
              type="button"
              aria-current={on ? "page" : undefined}
              onClick={() => void navigate({ href: p.href })}
              className={cn(
                "shrink-0 focus-visible:outline-2 focus-visible:outline-accent lg:w-full lg:rounded-xl",
                phoneTabs ? cn("min-h-11 border-b-2 px-1.5 text-left lg:border-b-0 lg:px-3 lg:py-2", on ? "border-accent lg:bg-white/10" : "border-transparent hover:text-fg") : cn("rounded-full px-3 py-2 text-left", on ? "bg-white text-black lg:bg-white/10" : "bg-white/10 hover:bg-white/15 lg:bg-transparent lg:hover:bg-white/5"),
              )}
            >
              <span className={cn("block text-[13px] whitespace-nowrap", on ? phoneTabs ? "font-semibold text-fg" : "font-semibold text-black lg:text-fg" : "text-white/80 lg:text-muted")}>{p.label}</span>
              <span className="hidden text-[11px] leading-snug text-subtle lg:block">{p.hint}</span>
            </button>
          );
        })}
      </nav>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
