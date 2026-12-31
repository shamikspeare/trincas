import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, ImagePlus, Loader2, Pencil, RotateCcw, Save } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { fetchSiteSettings, saveSiteSettings } from "../../lib/siteSettings";
import { LANDING_BUTTONS, LANDING_IMAGE_ASPECT } from "../../lib/landingButtons";
import ImageProcessingModal from "../components/ImageProcessingModal";
import ImageUploadSummaryMessage from "../components/ImageUploadSummaryMessage";
import { IMAGE_ACCEPT, getImageProcessingSummary, processImage, validateImage } from "../utils/processImage";
import { openSavedImage, storeImageSource, storedImagePaths, withCropTag } from "../utils/savedImages";

// Reuses the existing public `page-content` bucket; landing images go under `landing/`.
const BUCKET = "page-content";
const STORAGE_PREFIX = "landing/";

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

function cleanButtons(buttons) {
  const out = {};
  for (const { id } of LANDING_BUTTONS) {
    const entry = buttons[id] ?? {};
    const heading = (entry.heading ?? "").trim();
    const imageUrl = entry.image_url || "";
    if (heading || imageUrl) out[id] = { heading: heading || null, image_url: imageUrl || null };
  }
  return out;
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

export default function LandingEditor() {
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  // Saved values per button id: { heading, image_url }.
  const [saved, setSaved] = useState({});
  // Heading drafts per button id.
  const [drafts, setDrafts] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [crop, setCrop] = useState(null); // { id, file, crop }
  const fileInputRef = useRef(null);
  const pendingIdRef = useRef(null);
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
        const buttons = raw.landing?.buttons ?? {};
        setSaved(buttons);
        setDrafts(Object.fromEntries(LANDING_BUTTONS.map(({ id }) => [id, buttons[id]?.heading ?? ""])));
      })
      .catch((error) => notify("error", error.message || "Could not load the landing page"))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
      window.clearTimeout(toastTimer.current);
    };
  }, []);

  async function persist(id, patch) {
    const next = { ...saved, [id]: { ...(saved[id] ?? {}), ...patch } };
    await saveSiteSettings("landing", { buttons: cleanButtons(next) });
    setSaved(next);
    return next;
  }

  async function saveHeading(id) {
    setBusyId(id);
    try {
      const heading = (drafts[id] ?? "").trim();
      await persist(id, { heading: heading || null });
      setDrafts((current) => ({ ...current, [id]: heading }));
      notify("success", heading ? "Heading saved" : "Heading reset to the original");
    } catch (error) {
      notify("error", error.message || "Could not save the heading");
    } finally {
      setBusyId(null);
    }
  }

  function chooseImage(id) {
    pendingIdRef.current = id;
    fileInputRef.current?.click();
  }

  function onFileSelected(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    const id = pendingIdRef.current;
    if (!file || !id) return;
    try {
      validateImage(file);
      setCrop({ id, file });
    } catch (error) {
      notify("error", error.message);
    }
  }

  async function editImage(id, imageUrl) {
    setBusyId(id);
    try {
      setCrop({ id, ...(await openSavedImage(imageUrl)) });
    } catch (error) {
      notify("error", error.message);
    } finally {
      setBusyId(null);
    }
  }

  async function uploadImage(options) {
    if (!crop) return;
    const { id, file } = crop;
    setBusyId(id);
    let uploadedPath = null;
    try {
      // The buttons show at most ~520px wide; 1448px keeps them sharp on high-density screens.
      const processed = await processImage(file, { ...options, maxWidth: 1448, maxHeight: 1086, quality: 80 });
      const summary = getImageProcessingSummary(processed);
      uploadedPath = withCropTag(`${STORAGE_PREFIX}${id}-${Date.now()}.webp`, options.crop);
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(uploadedPath, processed, { upsert: false, cacheControl: "31536000", contentType: "image/webp" });
      if (error) throw error;
      const { data } = supabase.storage.from(BUCKET).getPublicUrl(uploadedPath);
      if (!data?.publicUrl) throw new Error("Could not create an image URL");
      await storeImageSource(supabase.storage.from(BUCKET), uploadedPath, file);

      const previousUrl = saved[id]?.image_url;
      await persist(id, { image_url: data.publicUrl });
      uploadedPath = null;
      setCrop(null);
      notify("success", <ImageUploadSummaryMessage title="Image updated" summary={summary} />);
      if (previousUrl) removeStoredImage(previousUrl).catch(() => {});
    } catch (error) {
      if (uploadedPath) await supabase.storage.from(BUCKET).remove(storedImagePaths(uploadedPath)).catch(() => {});
      notify("error", error.message || "Could not upload the image");
    } finally {
      setBusyId(null);
    }
  }

  async function resetImage(id) {
    const previousUrl = saved[id]?.image_url;
    setBusyId(id);
    try {
      await persist(id, { image_url: null });
      notify("success", "Image reset to the original");
      if (previousUrl) removeStoredImage(previousUrl).catch(() => {});
    } catch (error) {
      notify("error", error.message || "Could not reset the image");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 px-10 py-8">
      <AnimatePresence>{toast ? <Toast toast={toast} /> : null}</AnimatePresence>
      <h1 className="text-3xl font-semibold text-gray-900 sm:text-4xl">Landing Page</h1>
      <p className="mt-1 text-base text-gray-500 sm:text-lg">
        Change the image and heading of each button on the home page. Images are cropped to 4:3 so every button keeps
        its size.
      </p>

      <input ref={fileInputRef} type="file" accept={IMAGE_ACCEPT} className="hidden" onChange={onFileSelected} />

      {loading ? (
        <div className="mt-10 flex items-center gap-2 text-gray-500">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading…
        </div>
      ) : (
        <div className="mt-8 grid max-w-5xl grid-cols-1 gap-6 md:grid-cols-2">
          {LANDING_BUTTONS.map((button) => {
            const entry = saved[button.id] ?? {};
            const imageUrl = entry.image_url || button.img;
            const busy = busyId === button.id;
            const draft = drafts[button.id] ?? "";
            const headingDirty = draft.trim() !== (entry.heading ?? "");
            return (
              <section key={button.id} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-lg font-semibold text-gray-900">{entry.heading || button.heading}</h2>
                  <span className="text-xs text-gray-400">Links to {button.link}</span>
                </div>

                <div className={`mt-4 aspect-[4/3] w-full overflow-hidden rounded-2xl ${imageUrl ? "bg-gray-100" : "bg-[#767e90]"}`}>
                  {imageUrl ? <img src={imageUrl} alt="" className="h-full w-full object-cover" /> : null}
                </div>

                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => chooseImage(button.id)}
                    disabled={busy}
                    className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-50"
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                    Upload new image
                  </button>
                  {imageUrl ? (
                    <button
                      type="button"
                      onClick={() => editImage(button.id, imageUrl)}
                      disabled={busy}
                      className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50"
                    >
                      <Pencil className="h-4 w-4" /> Edit image
                    </button>
                  ) : null}
                  {entry.image_url ? (
                    <button
                      type="button"
                      onClick={() => resetImage(button.id)}
                      disabled={busy}
                      className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50"
                    >
                      <RotateCcw className="h-4 w-4" /> Use original image
                    </button>
                  ) : null}
                </div>

                <label className="mt-5 block text-sm font-medium text-gray-700" htmlFor={`heading-${button.id}`}>
                  Button heading
                </label>
                <div className="mt-1 flex gap-3">
                  <input
                    id={`heading-${button.id}`}
                    value={draft}
                    placeholder={button.heading}
                    onChange={(event) => setDrafts((current) => ({ ...current, [button.id]: event.target.value }))}
                    className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => saveHeading(button.id)}
                    disabled={busy || !headingDirty}
                    className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" /> Save
                  </button>
                </div>
                <p className="mt-1 text-xs text-gray-400">Leave empty to use “{button.heading}”.</p>
              </section>
            );
          })}
        </div>
      )}

      <ImageProcessingModal
        open={Boolean(crop)}
        file={crop?.file ?? null}
        initialCrop={crop?.crop}
        aspect={LANDING_IMAGE_ASPECT}
        onCancel={() => busyId === null && setCrop(null)}
        onSave={uploadImage}
      />
    </div>
  );
}
