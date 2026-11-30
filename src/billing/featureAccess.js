import { useEffect, useState } from "react";

const KEY = "aira_access_token";

/**
 * True once the server (/api/access) confirms a signed access link for
 * `feature`. The link's `?access=` token is moved to sessionStorage and taken
 * out of the address bar, so it isn't left in history or screenshots. Starts
 * false and stays false on any error: the server, not the browser, decides.
 */
export function useFeatureAccess(feature) {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let token = null;
    try {
      const url = new URL(window.location.href);
      const fromUrl = url.searchParams.get("access");
      if (fromUrl) {
        sessionStorage.setItem(KEY, fromUrl);
        url.searchParams.delete("access");
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      }
      token = fromUrl || sessionStorage.getItem(KEY);
    } catch { /* storage blocked */ }
    if (!token) return undefined;
    let alive = true;
    fetch(`/api/access?feature=${encodeURIComponent(feature)}&token=${encodeURIComponent(token)}`)
      .then((r) => (r.ok ? r.json() : { ok: false }))
      .then((d) => { if (alive) setOk(!!d.ok); })
      .catch(() => {});
    return () => { alive = false; };
  }, [feature]);
  return ok;
}
