/** Jupiter is asked first. These are the only failures where DFlow is allowed to build the same pair. */

import { userStopped } from "./account-book.ts";

export function routeAfterJupiter(message: string): "dflow" | "stop" {
  if (userStopped(message)) return "stop";
  if (/signature/i.test(message)) return "stop";
  if (/send cap|impact|was not asked|frozen|paused|not two different|above the/i.test(message)) return "stop";
  return "dflow";
}
