/** Jupiter portal key. The secret, if one is set on the server, wins. The publishable key is only added on api.jup.ag. Lite, the public host, the CLI, and DFlow stay as they are. */

export const JUP_PUBLISHABLE = "jup_pub_7e943ff92a0e23e0ee2953b5361044cce61db03d87b9105d6f93ef0303f64265";

export function jupiterSecret(): string {
  const env = typeof process !== "undefined" ? process.env : undefined;
  return env?.JUPITER_API_KEY?.trim() || env?.JUP_API_KEY?.trim() || "";
}

/** Attach a key only when the request is going to the keyed host. Other hosts are left alone. */
export function jupAuthHeaders(url: string): Record<string, string> {
  if (!url.includes("api.jup.ag")) return {};
  const key = jupiterSecret() || JUP_PUBLISHABLE;
  return key ? { "x-api-key": key } : {};
}
