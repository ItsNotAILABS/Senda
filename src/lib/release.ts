/** The build users are on. Bump this when a patch is meant to be seen. */

export const RELEASE = "1.0.4";

export const RELEASE_NOTES = [
  "A transfer is built in one read. Under 200 ms is the build, not the signature.",
  "A route is timed the same way. The chain landing is not that number.",
  "The same budget lives in Python. No new contract is on this path.",
] as const;
