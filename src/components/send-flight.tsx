import { MarkFace } from "@/components/holding-cards";

type Phase = "idle" | "fly" | "land" | "back";

/** The send, drawn. Idle breathes. A send flies. A signature lands. A refusal comes back. */
export function SendFlight({ phase, symbol, amount, to }: { phase: Phase; symbol: string; amount: string; to: string }) {
  const short = !to ? "them" : to.length <= 8 ? to : `${to.slice(0, 4)}…${to.slice(-4)}`;
  return (
    <div className={`send-stage send-stage-${phase}`} aria-hidden={phase === "idle"}>
      <div className="send-coin">
        <MarkFace symbol={symbol} size={44} />
      </div>
      <div className="send-track">
        <span className="send-bead send-bead-a" />
        <span className="send-bead send-bead-b" />
        <span className="send-bead send-bead-c" />
      </div>
      <div className={`send-dest ${phase === "land" ? "send-dest-land" : ""}`}>
        <span className="font-mono text-[11px]">{short}</span>
      </div>
      {phase === "land" ? <p className="send-stamp">{amount} {symbol}</p> : null}
      {phase === "fly" ? <p className="send-wait">Waiting on the wallet</p> : null}
      {phase === "back" ? <p className="send-wait">It came back</p> : null}
    </div>
  );
}
