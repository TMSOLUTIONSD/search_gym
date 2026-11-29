"use client";

import { useLinkStatus } from "next/link";
import { ChevronRight, Loader2 } from "lucide-react";

/** Inline feedback inside a <Link> while its (dynamic, non-prefetched) route loads. */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return pending ? (
    <Loader2 className="size-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
  ) : (
    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
  );
}
