/** The build users are on. Bump this when a patch is meant to be seen. */

export const RELEASE = "1.0.0";

export const RELEASE_NOTES = [
  "Send no longer dies when the fee cover cannot write. Phantom still signs.",
  "Messages holds wallet threads and agents in one inbox.",
  "Pro follows the spend cap you set, up to $500 on one agent trade. The wallet still signs.",
  "A note, with a picture, gets a reply on this desk.",
] as const;
