import { Link } from "@tanstack/react-router";
import { CHANGELOG, RELEASE } from "@/lib/release";

const HELD = "Existing accounts keep their wallets, balances, and orders. Nothing was reset.";

/** The release page. Same job as Paper Arena's changelog: its own link, and what the build means for accounts already open. */
export function ChangelogDesk() {
  return (
    <div className="min-h-full bg-black px-4 pt-6 pb-16 text-white lg:px-8">
      <div className="mx-auto w-full max-w-xl">
        <p className="font-mono text-[11px] tracking-[0.22em] text-[#9dffb0] uppercase">Senda {RELEASE}</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">Changelog</h1>
        <p className="mt-3 text-2xl font-semibold tracking-tight">What changed.</p>
        <p className="mt-2 text-sm text-white/55">Accounts are already open, so every release says what it means for them.</p>
        <ol className="mt-10 space-y-10">
          {CHANGELOG.map((rel) => (
            <li key={rel.version} className="border-t border-white/10 pt-6">
              <h2 id={`release-${rel.version.replaceAll(".", "-")}`} className="scroll-mt-28 font-mono text-[12px] tracking-[0.16em] text-[#c6a36a] uppercase target:text-[#9dffb0]">
                <a
                  href={`#release-${rel.version.replaceAll(".", "-")}`}
                  className="-my-3 inline-flex min-h-11 items-center rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9dffb0]"
                >
                  {rel.version}
                </a>
              </h2>
              <ul className="mt-3 space-y-2 text-[15px] leading-snug text-white/85">
                {rel.notes.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p className="mt-4 text-[11px] tracking-[0.16em] text-white/40 uppercase">For existing accounts</p>
              <p className="mt-1 text-sm leading-snug text-white/60">{rel.held || HELD}</p>
            </li>
          ))}
        </ol>
        <Link to="/docs" className="mt-12 inline-flex min-h-10 items-center text-sm text-white/50">
          Documents
        </Link>
      </div>
    </div>
  );
}
