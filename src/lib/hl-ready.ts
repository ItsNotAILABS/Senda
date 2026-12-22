/** Whether a long or short can sign. An empty account does not open the Ethereum wallet. */

export function hlReady(perp: number, spot: number, margin: number): "ready" | "move" | "empty" {
  if (!(margin > 0) || !(perp >= 0) || !(spot >= 0)) return "empty";
  if (perp + 0.01 >= margin) return "ready";
  if (spot + 0.01 >= margin - perp) return "move";
  return "empty";
}
