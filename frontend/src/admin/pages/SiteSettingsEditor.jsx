import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, ImagePlus, Loader2, Pencil, RotateCcw, Save } from "lucide-react";
import { supabase } from "../../lib/supabase";
import {
  DEFAULT_FOOTER,
  DEFAULT_HEADER,
  fetchSiteSettings,
  saveSiteSettings,
} from "../../lib/siteSettings";
import defaultLogo from "../../assets/logo.png";
import ImageProcessingModal from "../components/ImageProcessingModal";
import ImageUploadSummaryMessage from "../components/ImageUploadSummaryMessage";
import { IMAGE_ACCEPT, getImageProcessingSummary, processImage, validateImage } from "../utils/processImage";
import { openSavedImage, storeImageSource, storedImagePaths, withCropTag } from "../utils/savedImages";

// Reuses the existing public `page-content` bucket; site-wide assets go under `site/`.
const BUCKET = "page-content";
const STORAGE_PREFIX = "site/";

const FOOTER_FIELDS = [
  { name: "eyebrow", label: "Small heading", placeholder: DEFAULT_FOOTER.eyebrow },
  { name: "address", label: "Address", placeholder: DEFAULT_FOOTER.address },
  { name: "phone", label: "Phone", placeholder: DEFAULT_FOOTER.phone, type: "tel" },
  { name: "email", label: "Email", placeholder: DEFAULT_FOOTER.email, type: "email" },
  { name: "instagram_url", label: "Instagram link", placeholder: DEFAULT_FOOTER.instagram_url, type: "url" },
  { name: "facebook_url", label: "Facebook link", placeholder: DEFAULT_FOOTER.facebook_url, type: "url" },
  { name: "copyright", label: "Copyright text (after © year)", placeholder: DEFAULT_FOOTER.copyright },
];

function emptyFooterDraft(raw = {}) {
  return Object.fromEntries(FOOTER_FIELDS.map(({ name }) => [name, raw[name] ?? ""]));
}

function storagePathFromUrl(publicUrl) {
  if (!publicUrl) return null;
  try {
    const marker = `/storage/v1/object/public/${BUCKET}/`;
    const pathname = new URL(publicUrl).pathname;
    const index = pathname.indexOf(marker);
    if (index < 0) return null;
    const path = decodeURIComponent(pathname.slice(index + marker.length));
    // Only ever delete files this editor created.
    return path.startsWith(STORAGE_PREFIX) ? path : null;
  } catch {
    return null;
  }
}

async function removeStoredImage(publicUrl) {
  const path = storagePathFromUrl(publicUrl);
  if (!path) return;
  const { error } = await supabase.storage.from(BUCKET).remove(storedImagePaths(path));
  if (error) throw error;
}

function isValidUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function Toast({ toast }) {
  if (!toast) return null;
  const isError = toast.type === "error";
  const Icon = isError ? AlertCircle : CheckCircle2;
  return (
    <motion.div
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      className={`fixed right-6 top-6 z-50 flex max-w-md items-start gap-3 rounded-xl border p-4 text-sm font-medium shadow-xl backdrop-blur-md ${
        isError ? "border-rose-200 bg-rose-50/95 text-rose-800" : "border-emerald-200 bg-white/95 text-gray-800"
      }`}
    >
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${isError ? "text-rose-600" : "text-emerald-600"}`} />
      <div className="flex-1">{toast.message}</div>
    </motion.div>
  );
}

function Card({ title, description, children }) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-gray-900">{title}</h2>
      {description ? <p className="mt-1 text-sm text-gray-500">{description}</p> : null}
      <div className="mt-6">{children}</div>
    </section>
  );
}

export default function SiteSettingsEditor() {
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [header, setHeader] = useState({ logo_url: "", logo_alt: "" });
  const [footerDraft, setFooterDraft] = useState(emptyFooterDraft());
  const [savedFooter, setSavedFooter] = useState(emptyFooterDraft());
  const [cropTarget, setCropTarget] = useState(null); // { file, crop }
  const [uploading, setUploading] = useState(false);
  const [savingHeader, setSavingHeader] = useState(false);
  const [savingFooter, setSavingFooter] = useState(false);
  const fileInputRef = useRef(null);
  const toastTimer = useRef(null);

  function notify(type, message) {
    window.clearTimeout(toastTimer.current);
    setToast({ type, message });
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }

  useEffect(() => {
    let active = true;
    fetchSiteSettings({ force: true })
      .then(({ raw }) => {
        if (!active) return;
        setHeader({ logo_url: raw.header.logo_url ?? "", logo_alt: raw.header.logo_alt ?? "" });
        const footer = emptyFooterDraft(raw.footer);
        setFooterDraft(footer);
        setSavedFooter(footer);
      })
      .catch((error) => notify("error", error.message || "Could not load site settings"))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
      window.clearTimeout(toastTimer.current);
    };
  }, []);

  function onLogoSelected(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      validateImage(file);
      setCropTarget({ file });
    } catch (error) {
      notify("error", error.message);
    }
  }

  async function saveHeader(nextHeader, successMessage) {
    setSavingHeader(true);
    try {
      await saveSiteSettings("header", {
        logo_url: nextHeader.logo_url || null,
        logo_alt: nextHeader.logo_alt.trim() || null,
      });
      setHeader(nextHeader);
      if (successMessage) notify("success", successMessage);
      return true;
    } catch (error) {
      notify("error", error.message || "Could not save the header");
      return false;
    } finally {
      setSavingHeader(false);
    }
  }

  async function editLogo() {
    setUploading(true);
    try {
      setCropTarget(await openSavedImage(logoPreview));
    } catch (error) {
      notify("error", error.message);
    } finally {
      setUploading(false);
    }
  }

  async function uploadLogo(options) {
    if (!cropTarget) return;
    const { file } = cropTarget;
    setUploading(true);
    let uploadedPath = null;
    try {
      // Keep logos sharp on high-density screens; the navbar shows them 36px tall.
      const processed = await processImage(file, { ...options, maxWidth: 1200, maxHeight: 400, quality: 90 });
      const summary = getImageProcessingSummary(processed);
      uploadedPath = withCropTag(`${STORAGE_PREFIX}logo-${Date.now()}.webp`, options.crop);
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(uploadedPath, processed, { upsert: false, cacheControl: "31536000", contentType: "image/webp" });
      if (error) throw error;
      const { data } = supabase.storage.from(BUCKET).getPublicUrl(uploadedPath);
      if (!data?.publicUrl) throw new Error("Could not create an image URL");
      await storeImageSource(supabase.storage.from(BUCKET), uploadedPath, file);

      const previousUrl = header.logo_url;
      await saveSiteSettings("header", { logo_url: data.publicUrl, logo_alt: header.logo_alt.trim() || null });
      uploadedPath = null;
      setHeader((current) => ({ ...current, logo_url: data.publicUrl }));
      setCropTarget(null);
      notify("success", <ImageUploadSummaryMessage title="Logo updated" summary={summary} />);
      if (previousUrl) removeStoredImage(previousUrl).catch(() => {});
    } catch (error) {
      if (uploadedPath) await supabase.storage.from(BUCKET).remove(storedImagePaths(uploadedPath)).catch(() => {});
      notify("error", error.message || "Could not upload the logo");
    } finally {
      setUploading(false);
    }
  }

  async function resetLogo() {
    const previousUrl = header.logo_url;
    const next = { ...header, logo_url: "" };
    setSavingHeader(true);
    try {
      await saveSiteSettings("header", { logo_url: null, logo_alt: header.logo_alt.trim() || null });
      setHeader(next);
      notify("success", "Logo reset to the original Trincas logo");
      if (previousUrl) removeStoredImage(previousUrl).catch(() => {});
    } catch (error) {
      notify("error", error.message || "Could not reset the logo");
    } finally {
      setSavingHeader(false);
    }
  }

  async function saveFooter(event) {
    event.preventDefault();
    const cleaned = Object.fromEntries(Object.entries(footerDraft).map(([key, value]) => [key, value.trim()]));
    for (const field of ["instagram_url", "facebook_url"]) {
      if (cleaned[field] && !isValidUrl(cleaned[field])) {
        notify("error", `${FOOTER_FIELDS.find((f) => f.name === field).label} must be a full link starting with https://`);
        return;
      }
    }
    setSavingFooter(true);
    try {
      await saveSiteSettings(
        "footer",
        Object.fromEntries(Object.entries(cleaned).map(([key, value]) => [key, value || null])),
      );
      setFooterDraft(cleaned);
      setSavedFooter(cleaned);
      notify("success", "Footer saved");
    } catch (error) {
      notify("error", error.message || "Could not save the footer");
    } finally {
      setSavingFooter(false);
    }
  }

  const footerDirty = FOOTER_FIELDS.some(({ name }) => footerDraft[name] !== savedFooter[name]);
  const logoPreview = header.logo_url || defaultLogo;

  return (
    <div className="min-h-screen bg-gray-50 px-10 py-8">
      <AnimatePresence>{toast ? <Toast toast={toast} /> : null}</AnimatePresence>
      <h1 className="text-3xl font-semibold text-gray-900 sm:text-4xl">Header &amp; Footer</h1>
      <p className="mt-1 text-base text-gray-500 sm:text-lg">Change the site logo and the details shown in the footer on every page.</p>

      {loading ? (
        <div className="mt-10 flex items-center gap-2 text-gray-500">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading…
        </div>
      ) : (
        <div className="mt-8 grid max-w-3xl gap-6">
          <Card title="Header logo" description="Shown at the top of every page. PNG with a transparent background works best.">
            <div className="flex h-14 items-center rounded-xl border border-gray-200 bg-white px-4 shadow-sm">
              <img src={logoPreview} alt="" className="h-9 w-auto" />
              <span className="ml-auto text-xs text-gray-400">Preview</span>
            </div>

            <div className="mt-4 flex flex-wrap gap-3">
              <input ref={fileInputRef} type="file" accept={IMAGE_ACCEPT} className="hidden" onChange={onLogoSelected} />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading || savingHeader}
                className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-50"
              >
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                Upload new logo
              </button>
              <button
                type="button"
                onClick={editLogo}
                disabled={uploading || savingHeader}
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50"
              >
                <Pencil className="h-4 w-4" /> Edit logo
              </button>
              {header.logo_url ? (
                <button
                  type="button"
                  onClick={resetLogo}
                  disabled={uploading || savingHeader}
                  className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" /> Use original logo
                </button>
              ) : null}
            </div>

            <label className="mt-6 block text-sm font-medium text-gray-700" htmlFor="logo-alt">
              Logo description (for screen readers)
            </label>
            <div className="mt-1 flex gap-3">
              <input
                id="logo-alt"
                value={header.logo_alt}
                placeholder={DEFAULT_HEADER.logo_alt}
                onChange={(event) => setHeader((current) => ({ ...current, logo_alt: event.target.value }))}
                className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => saveHeader(header, "Logo description saved")}
                disabled={savingHeader || uploading}
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50"
              >
                <Save className="h-4 w-4" /> Save
              </button>
            </div>
          </Card>

          <Card title="Footer" description="Leave a field empty to use the original text shown as its placeholder.">
            <form onSubmit={saveFooter} className="grid gap-4">
              {FOOTER_FIELDS.map((field) => (
                <div key={field.name}>
                  <label className="block text-sm font-medium text-gray-700" htmlFor={`footer-${field.name}`}>
                    {field.label}
                  </label>
                  <input
                    id={`footer-${field.name}`}
                    type={field.type ?? "text"}
                    value={footerDraft[field.name]}
                    placeholder={field.placeholder}
                    onChange={(event) => setFooterDraft((current) => ({ ...current, [field.name]: event.target.value }))}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
                  />
                </div>
              ))}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setFooterDraft(savedFooter)}
                  disabled={!footerDirty || savingFooter}
                  className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50"
                >
                  Discard changes
                </button>
                <button
                  type="submit"
                  disabled={!footerDirty || savingFooter}
                  className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-50"
                >
                  {savingFooter ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Save footer
                </button>
              </div>
            </form>
          </Card>
        </div>
      )}

      <ImageProcessingModal
        open={Boolean(cropTarget)}
        file={cropTarget?.file}
        initialCrop={cropTarget?.crop}
        aspect={null}
        onCancel={() => !uploading && setCropTarget(null)}
        onSave={uploadLogo}
      />
    </div>
  );
}
