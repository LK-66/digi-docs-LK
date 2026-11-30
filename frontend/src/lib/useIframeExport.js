import { useEffect, useState } from "react";
import { BACKEND } from "@/lib/api";

// Listens for HTML exports posted by the iframe shim (window.claude downloads.save).
export function useIframeExport() {
  const [payload, setPayload] = useState(null);
  useEffect(() => {
    const origin = new URL(BACKEND).origin;
    const onMsg = (e) => {
      if (e.origin !== origin || e.data?.type !== "edudash-export" || typeof e.data.html !== "string") return;
      setPayload({ filename: e.data.filename || "dashboard.html", html: e.data.html });
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);
  return [payload, setPayload];
}
