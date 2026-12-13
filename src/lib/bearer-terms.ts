const KEY = "senda.bearer.agree.v2";

/** The person has already read what a bearer is. A send to a wallet does not set this. */
export function bearerAgreed(): boolean {
  if (typeof localStorage === "undefined") return false;
  try {
    return localStorage.getItem(KEY) === "yes";
  } catch {
    return false;
  }
}

export function agreeBearer(): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(KEY, "yes");
}
