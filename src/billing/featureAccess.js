import { useEffect, useState } from "react";
import { fetchFeatureAccess, onAccessChanged } from "./credits.js";
import { useOwnerVerified } from "./admin-panel.js";

const KEY = "aira_access_token";

/**
 * { ok, until } once the server (/api/access) confirms access to `feature`:
 * a signed access link, or (for "college") a College Pass bought with the
 * stored login. The link's `?access=` token is moved to sessionStorage and
 * taken out of the address bar, so it isn't left in history or screenshots.
 * Starts locked and stays locked on any error: the server, not the browser,
 * decides. Asks again when a purchase lands (notifyAccessChanged).
 */
export function useFeatureAccess(feature) {
  const [state, setState] = useState({ ok: false, until: null });
  const [bump, setBump] = useState(0);
  useEffect(() => onAccessChanged(() => setBump((b) => b + 1)), []);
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
    let alive = true;
    fetchFeatureAccess(feature, token).then((s) => { if (alive) setState(s); });
    return () => { alive = false; };
  }, [feature, bump]);
  return state;
}

/**
 * The one College gate, for the tab and the report's College section alike:
 * the owner, a signed link or a College Pass, or a local dev build.
 */
export function useCollegeAccess() {
  const owner = useOwnerVerified();
  const { ok, until } = useFeatureAccess("college");
  return { on: owner || ok || process.env.NODE_ENV === "development", until: ok ? until : null };
}
