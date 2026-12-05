"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** Formats in the viewer's own timezone, which the server can't know, so it renders only in the browser. */
export function LocalTime({ iso, options }: { iso?: string | null; options: Intl.DateTimeFormatOptions }) {
  const isClient = useSyncExternalStore(noop, () => true, () => false);
  if (!iso || !isClient) return null;
  return <>{new Date(iso).toLocaleString(undefined, options)}</>;
}
