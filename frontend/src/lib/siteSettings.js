import { useEffect, useState } from "react";
import { supabase } from "./supabase";

// Fallbacks keep the header and footer complete before the CMS has saved
// anything, and fill any field an editor leaves blank.
export const DEFAULT_HEADER = {
  logo_url: "",
  logo_alt: "Trincas",
};

export const DEFAULT_FOOTER = {
  eyebrow: "Since 1927",
  address: "17B, Park Street, Kolkata 700016",
  phone: "+91 33 2229 7688",
  email: "info@trincas.com",
  instagram_url: "https://www.instagram.com/trincasrestaurant/",
  facebook_url: "https://www.facebook.com/TrincasRestaurant",
  copyright: "Trincas. All rights reserved.",
};

const DEFAULTS = { header: DEFAULT_HEADER, footer: DEFAULT_FOOTER };
const SETTINGS_CHANGED_EVENT = "site-settings-changed";

const STORAGE_KEY = "trincas:site-settings";
// Never hide the logo for long if Supabase is slow or unreachable.
const LOAD_TIMEOUT_MS = 1500;

let cache = null;
let inflight = null;

function readStoredSettings() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
    if (!stored?.raw) return null;
    return {
      header: withDefaults("header", stored.raw.header),
      footer: withDefaults("footer", stored.raw.footer),
      raw: { landing: {}, ...stored.raw },
      loaded: true,
    };
  } catch {
    return null;
  }
}

function withDefaults(key, data) {
  const defaults = DEFAULTS[key];
  const merged = { ...defaults };
  for (const field of Object.keys(defaults)) {
    const value = data?.[field];
    if (typeof value === "string" && value.trim()) merged[field] = value.trim();
  }
  return merged;
}

export async function fetchSiteSettings({ force = false } = {}) {
  if (cache && !force) return cache;
  if (inflight && !force) return inflight;

  inflight = supabase
    .from("site_settings")
    .select("key, data")
    .then(({ data, error }) => {
      if (error) throw error;
      const rows = Object.fromEntries((data ?? []).map((row) => [row.key, row.data]));
      cache = {
        header: withDefaults("header", rows.header),
        footer: withDefaults("footer", rows.footer),
        raw: { header: rows.header ?? {}, footer: rows.footer ?? {}, landing: rows.landing ?? {} },
        loaded: true,
      };
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ raw: cache.raw }));
      } catch {
        // Storage can be unavailable (private mode); the live fetch still works.
      }
      return cache;
    })
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

export async function saveSiteSettings(key, data) {
  const { error } = await supabase
    .from("site_settings")
    .upsert({ key, data, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw error;
  const fresh = await fetchSiteSettings({ force: true });
  window.dispatchEvent(new Event(SETTINGS_CHANGED_EVENT));
  return fresh;
}

export function telHref(phone) {
  const digits = String(phone || "").replace(/[^\d+]/g, "");
  return digits ? `tel:${digits}` : undefined;
}

/** Returns the merged header/footer settings; defaults are used until loaded or on error. */
export function useSiteSettings() {
  const [settings, setSettings] = useState(
    () =>
      cache ??
      readStoredSettings() ?? { header: DEFAULT_HEADER, footer: DEFAULT_FOOTER, raw: { header: {}, footer: {}, landing: {} }, loaded: false },
  );

  useEffect(() => {
    let active = true;
    const load = () =>
      fetchSiteSettings()
        .then((next) => active && setSettings(next))
        .catch(() => active && setSettings((current) => ({ ...current, loaded: true })));
    load();
    const timeout = window.setTimeout(
      () => active && setSettings((current) => (current.loaded ? current : { ...current, loaded: true })),
      LOAD_TIMEOUT_MS,
    );
    window.addEventListener(SETTINGS_CHANGED_EVENT, load);
    return () => {
      active = false;
      window.clearTimeout(timeout);
      window.removeEventListener(SETTINGS_CHANGED_EVENT, load);
    };
  }, []);

  return settings;
}
