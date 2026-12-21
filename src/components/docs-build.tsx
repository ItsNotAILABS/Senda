import { useEffect, useState } from "react";

type Kind = "tape" | "models" | "book";

const PATH: Record<Kind, string> = {
  tape: "/api/desk?op=trending",
  models: "/api/desk?op=models",
  book: "/api/rails",
};

export function BuildBench() {
  const [kind, setKind] = useState<Kind>("tape");
  const [out, setOut] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(next: Kind) {
    setKind(next);
    setBusy(true);
    try {
      const res = await fetch(PATH[next]);
      const body = await res.json();
      setOut(JSON.stringify(body, null, 2).slice(0, 4000));
    } catch {
      setOut("That call did not answer.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void run("tape");
  }, []);

  return (
    <section className="mt-8 max-w-[68ch] rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="font-mono text-[10px] tracking-[0.16em] text-[#d6ff4a] uppercase">Live. Nothing here signs.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {(
          [
            ["tape", "Tape"],
            ["models", "Models"],
            ["book", "Book"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => void run(id)}
            className={
              kind === id
                ? "min-h-11 rounded-full bg-white px-4 text-sm font-semibold text-black"
                : "min-h-11 rounded-full border border-white/15 px-4 text-sm font-semibold"
            }
          >
            {label}
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm leading-relaxed text-white/55">
        Tape is the coins Jupiter is trading. Models are the price of a turn. Book is the cash-out list. A quote is not a fill. The book is not a bank, and World is not this list.
      </p>
      <p className="mt-2 font-mono text-[11px] text-white/40">{PATH[kind]}</p>
      {busy ? <p className="mt-3 text-sm text-white/50">Reading…</p> : null}
      {out ? <pre className="mt-3 max-h-80 overflow-auto rounded-2xl bg-black/50 p-3 font-mono text-[11px] leading-relaxed text-white/70">{out}</pre> : null}
    </section>
  );
}
