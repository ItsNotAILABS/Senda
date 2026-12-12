/** The build users are on. Bump this when a patch is meant to be seen. */

export const RELEASE = "1.0.10";

export const RELEASE_NOTES = [
  "The clip starts in the document head, before the desk is parsed.",
  "Enter is on the clip itself. It does not wait for the app.",
  "A slow file stays on black. It does not reveal an empty home.",
] as const;
