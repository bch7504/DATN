"use client";

import { createContext, useContext, useEffect, useId, type Dispatch, type SetStateAction } from "react";
import { usePathname } from "next/navigation";

export interface PageBreadcrumbState { pathname: string; owner: string; labels: readonly string[] }
export const PageBreadcrumbContext = createContext<Dispatch<SetStateAction<PageBreadcrumbState | null>> | null>(null);

/** Args: memoized, optional ordered Vietnamese page labels, or null before authorized metadata is available.
 * Input: current Next path and metadata already loaded by the page, never an extra API request.
 * Output: void; publishes labels only for this path and removes only this owner's labels on update/unmount.
 * Errors: absent provider/empty labels are no-ops. Labels are rendered as React text, not HTML or navigation URLs. */
export function usePageBreadcrumbs(labels: readonly string[] | null): void {
  const publish = useContext(PageBreadcrumbContext);
  const pathname = usePathname();
  const owner = useId();
  useEffect(() => {
    if (!publish || !labels?.length) return;
    const visible = labels.map((label) => label.trim()).filter(Boolean).slice(0, 6);
    if (!visible.length) return;
    publish({ pathname, owner, labels: visible });
    return () => { publish((current) => current?.owner === owner ? null : current); };
  }, [labels, pathname, owner, publish]);
}
