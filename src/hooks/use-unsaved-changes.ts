"use client";
import { useEffect, useRef } from "react";
export function useUnsavedChanges(dirty: boolean) {
  const current = useRef(dirty);
  current.current = dirty;
  const confirmDiscard = () => !current.current || window.confirm("Discard your unsaved event changes?");
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    const click = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element)?.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      const next = new URL(link.href, window.location.href), here = new URL(window.location.href);
      if (next.origin !== here.origin) return; // Native beforeunload handles external navigation.
      if (next.pathname === here.pathname && next.search === here.search && next.origin === here.origin) return;
      if (!confirmDiscard()) { event.preventDefault(); event.stopImmediatePropagation(); }
    };
    // Progressive enhancement: cancel supported same-document history traversals.
    const navigation = (window as unknown as { navigation?: EventTarget }).navigation;
    const navigate = (event: Event) => {
      if ((event as Event & { navigationType?: string }).navigationType === "traverse" && event.cancelable && !confirmDiscard()) event.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", click, true);
    navigation?.addEventListener("navigate", navigate);
    return () => { window.removeEventListener("beforeunload", beforeUnload); document.removeEventListener("click", click, true); navigation?.removeEventListener("navigate", navigate); };
  }, [dirty]);
  return confirmDiscard;
}
