import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, GripVertical, ImagePlus, Loader2, RefreshCw } from "lucide-react";
import { supabase } from "../../lib/supabase";
import ImageProcessingModal from "./ImageProcessingModal";
import ImageUploadSummaryMessage from "./ImageUploadSummaryMessage";
import { IMAGE_ACCEPT, getImageProcessingSummary, processImage, validateImage } from "../utils/processImage";
import { openSavedImage, storeImageSource, storedImagePaths, withCropTag } from "../utils/savedImages";

// Menu pages live in the "page-content" bucket (same as the landing page
// buttons), under menu/<cuisine slug>/. The "food" bucket only lets anonymous
// users insert, so signed-in admins hit an RLS error there. Older menu URLs
// that still point at "food" keep working; they are just never deleted from here.
// The ordered list of public URLs is stored in food_pages.menu_images, which
// the public cuisine page already reads (first image = menu cover).
const BUCKET = "page-content";
const MENU_FOLDER = "menu";

// Menus are mostly text, so keep a higher resolution and quality than the
// default 1200px output; otherwise small print becomes unreadable when expanded.
const MENU_OUTPUT_OPTIONS = { maxWidth: 2000, maxHeight: 3000, quality: 85 };

function storagePathFromPublicUrl(publicUrl) {
  try {
    const marker = `/storage/v1/object/public/${BUCKET}/`;
    const pathname = new URL(publicUrl).pathname;
    const markerIndex = pathname.indexOf(marker);
    if (markerIndex < 0) return null;
    const path = decodeURIComponent(pathname.slice(markerIndex + marker.length));
    return path.startsWith(`${MENU_FOLDER}/`) ? path : null;
  } catch {
    return null;
  }
}

async function uploadMenuImage(file, slug, options) {
  const processed = await processImage(file, options);
  const summary = getImageProcessingSummary(processed);
  const id = crypto.randomUUID?.() || Math.random().toString(36).slice(2);
  const path = withCropTag(`${MENU_FOLDER}/${slug}/${id}.webp`, options.crop);
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, processed, { upsert: false, cacheControl: "3600", contentType: "image/webp" });
  if (error) throw error;
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  if (!data?.publicUrl) throw new Error("Could not create an image URL");
  await storeImageSource(supabase.storage.from(BUCKET), path, file);
  return { publicUrl: data.publicUrl, path, summary };
}

// Best effort: a leftover file in storage is harmless, so a failed cleanup
// should never block the CMS change that the admin already saved.
async function removeStoredImages(urls) {
  const paths = urls.map(storagePathFromPublicUrl).filter(Boolean).flatMap(storedImagePaths);
  if (!paths.length) return;
  const { error } = await supabase.storage.from(BUCKET).remove(paths);
  if (error) console.warn("[Menu images] Could not delete old files:", error);
}

function moveItem(items, from, to) {
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

function MenuPageSlot({ src, label, busy, onSelect, onEdit, onRemove }) {
  const inputRef = useRef(null);
  return (
    <div className="group relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-gray-100">
      {src ? (
        <img src={src} alt="" className="h-full w-full object-contain" />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-gray-400">
          <ImagePlus className="h-6 w-6" />
          <span className="text-xs">{label}</span>
        </div>
      )}
      {busy ? (
        <div className="absolute inset-0 flex items-center justify-center bg-black/40">
          <Loader2 className="h-5 w-5 animate-spin text-white" />
        </div>
      ) : (
        <div
          className={`absolute inset-0 flex flex-wrap content-center items-center justify-center gap-2 transition-opacity sm:group-focus-within:bg-black/40 sm:group-focus-within:opacity-100 sm:group-hover:bg-black/40 sm:group-hover:opacity-100 ${
            src ? "bg-black/25 opacity-100 sm:bg-transparent sm:opacity-0" : "opacity-100"
          }`}
        >
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-gray-800 shadow"
          >
            {src ? "Replace" : "Upload"}
          </button>
          {src && onEdit ? (
            <button
              type="button"
              onClick={onEdit}
              className="rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-gray-800 shadow"
            >
              Edit
            </button>
          ) : null}
          {src ? (
            <button
              type="button"
              onClick={onRemove}
              className="rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-rose-600 shadow"
            >
              Remove
            </button>
          ) : null}
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onSelect(file);
          event.target.value = "";
        }}
      />
    </div>
  );
}

export default function MenuImagesEditor({ slug, cuisineName, notify }) {
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyIndex, setBusyIndex] = useState(null); // index being changed, or "add"
  const [cropTarget, setCropTarget] = useState(null); // { file, crop, index | null }
  const [dragIndex, setDragIndex] = useState(null);
  const busy = busyIndex !== null;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: loadError } = await supabase
        .from("food_pages")
        .select("menu_images, menu_image_url")
        .eq("slug", slug)
        .maybeSingle();
      if (loadError) throw loadError;
      const stored = Array.isArray(data?.menu_images) ? data.menu_images.filter(Boolean) : [];
      setImages(stored.length ? stored : data?.menu_image_url ? [data.menu_image_url] : []);
    } catch (err) {
      setError(err.message || "Failed to load menu images");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  // food_pages has a unique slug, so upsert creates the row for a cuisine
  // that has never had a menu (e.g. Desserts) and updates it otherwise.
  // menu_image_url mirrors the cover for older readers of the table.
  async function persist(nextImages) {
    const { error: saveError } = await supabase.from("food_pages").upsert(
      {
        slug,
        menu_images: nextImages,
        menu_image_url: nextImages[0] || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "slug" }
    );
    if (saveError) throw saveError;
    setImages(nextImages);
  }

  function openCrop(file, index) {
    try {
      validateImage(file);
      setCropTarget({ file, index });
    } catch (err) {
      notify?.("error", err.message);
    }
  }

  async function editSaved(index) {
    setBusyIndex(index);
    try {
      setCropTarget({ ...(await openSavedImage(images[index])), index });
    } catch (err) {
      notify?.("error", err.message);
    } finally {
      setBusyIndex(null);
    }
  }

  async function saveProcessedImage(options) {
    if (!cropTarget) return;
    const { file, index } = cropTarget;
    setCropTarget(null);
    setBusyIndex(index ?? "add");
    let uploaded = null;
    try {
      uploaded = await uploadMenuImage(file, slug, options);
      const previousUrl = index === null ? null : images[index];
      const nextImages = index === null
        ? [...images, uploaded.publicUrl]
        : images.map((url, i) => (i === index ? uploaded.publicUrl : url));
      await persist(nextImages);
      if (previousUrl && !nextImages.includes(previousUrl)) await removeStoredImages([previousUrl]);
      notify?.(
        "success",
        <ImageUploadSummaryMessage
          title={index === null ? `${cuisineName} menu page added` : `${cuisineName} menu page updated`}
          summary={uploaded.summary}
        />
      );
    } catch (err) {
      if (uploaded?.path) await supabase.storage.from(BUCKET).remove(storedImagePaths(uploaded.path));
      notify?.("error", err.message || "Failed to save menu image");
    } finally {
      setBusyIndex(null);
    }
  }

  async function removeImage(index) {
    const removedUrl = images[index];
    setBusyIndex(index);
    try {
      const nextImages = images.filter((_, i) => i !== index);
      await persist(nextImages);
      if (!nextImages.includes(removedUrl)) await removeStoredImages([removedUrl]);
      notify?.("success", `${cuisineName} menu page removed`);
    } catch (err) {
      notify?.("error", err.message || "Failed to remove menu image");
    } finally {
      setBusyIndex(null);
    }
  }

  async function reorder(from, to) {
    if (from === to || to < 0 || to >= images.length) return;
    const previous = images;
    const nextImages = moveItem(images, from, to);
    setImages(nextImages);
    setBusyIndex(to);
    try {
      await persist(nextImages);
    } catch (err) {
      setImages(previous);
      notify?.("error", err.message || "Failed to reorder menu pages");
    } finally {
      setBusyIndex(null);
    }
  }

  return (
    <section>
      <h4 className="text-lg font-semibold text-gray-900">Menu images</h4>
      <p className="mt-1 text-sm text-gray-500">
        Page 1 is the menu cover shown on the {cuisineName} page. All pages open in order when a visitor taps
        Expand. Drag pages, or use the arrows, to reorder them.
      </p>

      {loading ? (
        <div className="mt-4 flex items-center gap-2 text-sm text-gray-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading menu images…
        </div>
      ) : error ? (
        <div className="mt-4 flex items-center justify-between rounded-lg border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span>{error}</span>
          <button type="button" onClick={load} className="inline-flex items-center gap-1 font-medium">
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {images.map((url, index) => (
            <div
              key={`${url}-${index}`}
              draggable={!busy}
              onDragStart={() => setDragIndex(index)}
              onDragEnd={() => setDragIndex(null)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => {
                if (dragIndex !== null) reorder(dragIndex, index);
                setDragIndex(null);
              }}
              className="rounded-xl border border-gray-200 bg-white p-3"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <GripVertical className="h-4 w-4 cursor-grab text-gray-300" />
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-gray-600">
                    {index === 0 ? "Cover" : `Page ${index + 1}`}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => reorder(index, index - 1)}
                    disabled={busy || index === 0}
                    className="rounded-md p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-30"
                    aria-label={`Move menu page ${index + 1} earlier`}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => reorder(index, index + 1)}
                    disabled={busy || index === images.length - 1}
                    className="rounded-md p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-30"
                    aria-label={`Move menu page ${index + 1} later`}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <MenuPageSlot
                src={url}
                label="Menu page"
                busy={busyIndex === index}
                onSelect={(file) => openCrop(file, index)}
                onEdit={() => editSaved(index)}
                onRemove={() => removeImage(index)}
              />
            </div>
          ))}

          <div className="rounded-xl border border-dashed border-gray-200 p-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
              {images.length ? "Add page" : "Add cover"}
            </p>
            <MenuPageSlot
              src={null}
              label={images.length ? "Add menu page" : "Upload menu cover"}
              busy={busyIndex === "add"}
              onSelect={(file) => openCrop(file, null)}
            />
          </div>
        </div>
      )}

      <ImageProcessingModal
        open={Boolean(cropTarget)}
        file={cropTarget?.file}
        initialCrop={cropTarget?.crop}
        outputOptions={MENU_OUTPUT_OPTIONS}
        onCancel={() => setCropTarget(null)}
        onSave={saveProcessedImage}
      />
    </section>
  );
}
