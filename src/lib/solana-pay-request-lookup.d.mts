export declare function findVerifiedUsdcRequestPayment(
  rpc: (method: string, params: unknown[]) => Promise<unknown>,
  payment: { recipient: string; recipientAta: string; mint: string; reference: string; cents: number },
): Promise<{ paid: boolean; reason: string; signature?: string }>;
