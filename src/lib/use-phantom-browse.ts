import { useSyncExternalStore } from "react";
import { useRouterState } from "@tanstack/react-router";
import { phantomBrowseHref } from "./mobile-wallet";

const subscribe = () => () => {};
const serverSnapshot = () => null;

/** Leave the SSR href unset until hydration; never publish a wrong production fallback. */
export function usePhantomBrowse() {
  const route = useRouterState({ select: (s) => s.location.href });
  return useSyncExternalStore(subscribe, () => phantomBrowseHref(route), serverSnapshot);
}
