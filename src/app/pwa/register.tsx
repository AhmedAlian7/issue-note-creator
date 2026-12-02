"use client";

import { keeperKey } from "./drafts";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

export function RegisterWorker() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname === "/login" && navigator.onLine) {
      try {
        localStorage.removeItem(keeperKey);
      } catch {}
    }
  }, [pathname]);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // Dev chunks reuse URLs across edits and must stay outside the offline cache.
    const development = process.env.NODE_ENV === "development";
    void navigator.serviceWorker
      .register(development ? "/sw.js?dev=1" : "/sw.js", {
        updateViaCache: "none",
      })
      .then(() => navigator.serviceWorker.ready)
      .then(({ active }) => {
        if (!development && navigator.onLine)
          active?.postMessage("refresh-shell");
      })
      .catch(() => {});
  }, []);
  return null;
}
