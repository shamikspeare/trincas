import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { HexColorPicker, HexColorInput } from "react-colorful";
import {
  Plus,
  Trash2,
  Save,
  ImagePlus,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Pencil,
  X,
  Newspaper,
  GripVertical,
  ChevronLeft,
  ChevronRight,
  Pipette,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import PressCard, { DEFAULT_LOGO_BG } from "../../components/PressCard";
import ImageUploadSummaryMessage from "../components/ImageUploadSummaryMessage";
import ImageProcessingModal from "../components/ImageProcessingModal";
import { IMAGE_ACCEPT, getImageProcessingSummary, processImage, validateImage } from "../utils/processImage";
import { openSavedImage, storeImageSource, withCropTag } from "../utils/savedImages";
import { detectLogoBackground } from "../utils/detectLogoBackground";

// Existing public bucket; logos live under their own folder.
const BUCKET = "press-images";
const LOGO_FOLDER = "press-logos";
const TABLE = "press_cards";
const HEX_RE = /^#[0-9a-f]{6}$/i;

const inputClass =
  "mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 sm:text-sm";

function reorder(items, from, to) {
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

function normaliseLink(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return null;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

async function uploadLogo(file, options = {}) {
  const processedFile = await processImage(file, options);
  const summary = getImageProcessingSummary(processedFile);
  const path = withCropTag(
    `${LOGO_FOLDER}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.webp`,
    options.crop,
  );
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, processedFile, { upsert: true, cacheControl: "3600", contentType: "image/webp" });
  if (uploadError) throw uploadError;

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  if (!data?.publicUrl) throw new Error("Could not resolve public URL for uploaded logo");
  await storeImageSource(supabase.storage.from(BUCKET), path, file);
  return { publicUrl: data.publicUrl, summary };
}

function Toast({ toast }) {
  if (!toast) return null;
  const isError = toast.type === "error";
  return (
    <motion.div
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      className={`fixed right-6 top-6 z-[60] flex items-start gap-3 rounded-xl border p-4 text-sm font-medium shadow-xl backdrop-blur-md max-w-md ${
        isError
          ? "border-rose-200 bg-rose-50/95 text-rose-800"
          : "border-emerald-200 bg-white/95 text-gray-800"
      }`}
    >
      {isError ? <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" /> : <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />}
      <div className="flex-1">{toast.message}</div>
    </motion.div>
  );
}

function AdminCard({ card, index, count, disabled, onEdit, onDelete, onDragStart, onDragEnd, onDrop, onMove }) {
  return (
    <article
      draggable={!disabled}
      onDragStart={() => onDragStart(index)}
      onDragEnd={onDragEnd}
      onDragOver={(event) => event.preventDefault()}
      onDrop={() => onDrop(index)}
      className={`flex min-w-0 flex-col overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-gray-200 ${disabled ? "cursor-wait opacity-70" : "cursor-grab active:cursor-grabbing"}`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
          <GripVertical className="h-4 w-4" aria-hidden="true" />
          <span>Drag to reorder</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onMove(index, -1)}
            disabled={disabled || index === 0}
            className="rounded-md p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-30"
            aria-label="Move card earlier"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onMove(index, 1)}
            disabled={disabled || index === count - 1}
            className="rounded-md p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-30"
            aria-label="Move card later"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="p-3">
        <PressCard card={card} preview className="pointer-events-none" />
      </div>

      <div className="mt-auto flex items-center justify-between gap-1 border-t border-gray-100 p-2">
        <button
          type="button"
          onClick={() => onEdit(card)}
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
        >
          <Pencil className="h-3.5 w-3.5" /> Edit
        </button>
        <button
          type="button"
          onClick={() => onDelete(card.id)}
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </button>
      </div>
    </article>
  );
}

function ColorField({ value, detected, detecting, canDetect, onChange, onDetect }) {
  const color = HEX_RE.test(value) ? value : DEFAULT_LOGO_BG;
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700">Logo background colour</label>
      <p className="mt-0.5 text-xs text-gray-500">
        Picked automatically from the bottom-right pixel of the logo. Adjust it below if the card panel doesn't blend.
      </p>
      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="shrink-0">
          <HexColorPicker color={color} onChange={onChange} />
        </div>
        <div className="flex flex-1 flex-col gap-3">
          <div className="flex items-center gap-2">
            <span
              className="h-9 w-9 shrink-0 rounded-md ring-1 ring-inset ring-gray-300"
              style={{ backgroundColor: color }}
              aria-hidden="true"
            />
            <div className="flex flex-1 items-center rounded-md border border-gray-300 px-3 py-2 shadow-sm focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500">
              <span className="mr-1 text-sm text-gray-400">#</span>
              <HexColorInput
                color={color}
                onChange={onChange}
                aria-label="Hex colour"
                className="w-full bg-transparent text-sm uppercase text-gray-900 outline-none"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={onDetect}
            disabled={!canDetect || detecting}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {detecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Pipette className="h-4 w-4" />}
            Detect from logo
          </button>
          {detected && detected.toLowerCase() !== color.toLowerCase() ? (
            <button
              type="button"
              onClick={() => onChange(detected)}
              className="inline-flex items-center gap-2 self-start text-xs text-indigo-600 hover:underline"
            >
              <span className="h-3 w-3 rounded-sm ring-1 ring-gray-300" style={{ backgroundColor: detected }} />
              Reset to detected {detected.toUpperCase()}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function PressEditor() {
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [draggingIndex, setDraggingIndex] = useState(null);
  const [reordering, setReordering] = useState(false);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formData, setFormData] = useState(null);
  const [saving, setSaving] = useState(false);

  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [fileToCrop, setFileToCrop] = useState(null);
  const [savedCrop, setSavedCrop] = useState(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [detectedColor, setDetectedColor] = useState(null);
  const [detecting, setDetecting] = useState(false);
  // The original file + crop of the latest upload, so "Detect" reads the
  // uncompressed pixel instead of the WebP copy.
  const logoSourceRef = useRef(null);
  const fileInputRef = useRef(null);

  function notify(type, message) {
    setToast({ type, message });
    window.setTimeout(() => setToast(null), 3000);
  }

  const fetchCards = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from(TABLE)
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) {
      console.error(error);
      notify("error", "Failed to fetch press cards");
    } else {
      setCards(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchCards();
  }, []);

  const openForm = (card = null) => {
    logoSourceRef.current = null;
    setDetectedColor(null);
    if (card) {
      setFormData({ ...card, author: card.author || "", link: card.link || "", published_on: card.published_on || "" });
    } else {
      const nextSortOrder = cards.reduce((highest, c) => Math.max(highest, c.sort_order ?? -1), -1) + 1;
      setFormData({
        logo_url: "",
        logo_bg_color: DEFAULT_LOGO_BG,
        headline: "",
        author: "",
        link: "",
        published_on: "",
        sort_order: nextSortOrder,
      });
    }
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setFormData(null);
  };

  const setField = (field, value) => setFormData((prev) => ({ ...prev, [field]: value }));

  const handleSave = async (event) => {
    event.preventDefault();
    if (!formData?.logo_url) return notify("error", "Upload a publication logo before saving");
    if (!formData?.headline?.trim()) return notify("error", "Add a headline before saving");

    const bg = HEX_RE.test(formData.logo_bg_color) ? formData.logo_bg_color.toLowerCase() : DEFAULT_LOGO_BG;
    const payload = {
      logo_url: formData.logo_url,
      logo_bg_color: bg,
      headline: formData.headline.trim(),
      author: formData.author?.trim() || null,
      link: normaliseLink(formData.link),
      published_on: formData.published_on || null,
      sort_order: formData.sort_order ?? 0,
    };

    setSaving(true);
    try {
      const { error } = formData.id
        ? await supabase.from(TABLE).update(payload).eq("id", formData.id)
        : await supabase.from(TABLE).insert([payload]);
      if (error) throw error;
      notify("success", formData.id ? "Press card updated" : "Press card added");
      closeForm();
      await fetchCards();
    } catch (err) {
      console.error(err);
      notify("error", err.message || "Failed to save press card");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this press card?")) return;
    const { error } = await supabase.from(TABLE).delete().eq("id", id);
    if (error) {
      console.error(error);
      notify("error", "Failed to delete press card");
      return;
    }
    notify("success", "Press card deleted");
    fetchCards();
  };

  const persistOrder = async (ordered) => {
    const next = ordered.map((card, index) => ({ ...card, sort_order: index }));
    setCards(next);
    setReordering(true);
    try {
      const results = await Promise.all(
        next.map((card) => supabase.from(TABLE).update({ sort_order: card.sort_order }).eq("id", card.id))
      );
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;
      notify("success", "Press order saved");
    } catch (err) {
      console.error("Failed to save reorder", err);
      notify("error", "Failed to save new order");
      await fetchCards();
    } finally {
      setReordering(false);
    }
  };

  const handleDrop = async (dropIndex) => {
    if (draggingIndex === null || draggingIndex === dropIndex || reordering) {
      setDraggingIndex(null);
      return;
    }
    const next = reorder(cards, draggingIndex, dropIndex);
    setDraggingIndex(null);
    await persistOrder(next);
  };

  const moveCard = async (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= cards.length || reordering) return;
    await persistOrder(reorder(cards, index, target));
  };

  const handleFileSelect = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      validateImage(file);
      setSavedCrop(null);
      setFileToCrop(file);
      setImageModalOpen(true);
    } catch (err) {
      notify("error", err.message);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleEditLogo = async () => {
    setImageBusy(true);
    try {
      const { file, crop } = await openSavedImage(formData.logo_url);
      setSavedCrop(crop);
      setFileToCrop(file);
      setImageModalOpen(true);
    } catch (err) {
      notify("error", err.message);
    } finally {
      setImageBusy(false);
    }
  };

  const runDetection = async (source) => {
    setDetecting(true);
    try {
      const hex = await detectLogoBackground(source.file, source.crop);
      setDetectedColor(hex);
      setField("logo_bg_color", hex);
      return hex;
    } catch (err) {
      console.error(err);
      notify("error", "Could not detect the logo background colour. Pick it manually.");
      return null;
    } finally {
      setDetecting(false);
    }
  };

  const handleDetectClick = async () => {
    if (logoSourceRef.current) {
      await runDetection(logoSourceRef.current);
      return;
    }
    if (!formData?.logo_url) return;
    // Editing an existing card: read the stored logo instead.
    try {
      setDetecting(true);
      const response = await fetch(formData.logo_url, { mode: "cors" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const file = new File([blob], "logo", { type: blob.type || "image/webp" });
      await runDetection({ file, crop: null });
    } catch (err) {
      console.error(err);
      notify("error", "Could not read the saved logo. Pick the colour manually.");
      setDetecting(false);
    }
  };

  const handleProcessedImage = async (options) => {
    const source = { file: fileToCrop, crop: options?.crop || null };
    setImageBusy(true);
    try {
      const [{ publicUrl, summary }] = await Promise.all([
        uploadLogo(fileToCrop, options),
        // Editing a saved logo keeps the background colour already chosen for it.
        fileToCrop.isSavedImage ? null : runDetection(source),
      ]);
      logoSourceRef.current = source;
      setField("logo_url", publicUrl);
      notify("success", <ImageUploadSummaryMessage title="Logo uploaded" summary={summary} />);
    } catch (err) {
      console.error(err);
      notify("error", "Failed to upload logo");
    } finally {
      setImageBusy(false);
      setImageModalOpen(false);
      setFileToCrop(null);
    }
  };

  const handleRemoveImage = () => {
    logoSourceRef.current = null;
    setDetectedColor(null);
    setField("logo_url", "");
  };

  return (
    <div className="min-h-screen bg-gray-50 px-10 py-8">
      <AnimatePresence>{toast && <Toast toast={toast} />}</AnimatePresence>

      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-gray-900 sm:text-4xl">Press</h1>
          <p className="mt-1 text-base text-gray-500 sm:text-lg">
            Add a card for each article: publication logo, headline, author, link and date. Drag cards to reorder them.
          </p>
        </div>
        <button
          onClick={() => openForm()}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
        >
          <Plus className="h-4 w-4" />
          Add Card
        </button>
      </div>

      <div className="mt-8">
        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
          </div>
        ) : cards.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 p-12 text-center">
            <Newspaper className="mx-auto h-12 w-12 text-gray-300" />
            <h3 className="mt-2 text-sm font-semibold text-gray-900">No press cards</h3>
            <p className="mt-1 text-sm text-gray-500">Get started by adding the first press card.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {cards.map((card, index) => (
              <AdminCard
                key={card.id}
                card={card}
                index={index}
                count={cards.length}
                disabled={reordering}
                onEdit={openForm}
                onDelete={handleDelete}
                onDragStart={setDraggingIndex}
                onDragEnd={() => setDraggingIndex(null)}
                onDrop={handleDrop}
                onMove={moveCard}
              />
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {isFormOpen && formData && (
          <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto p-4 sm:p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-gray-900/50 backdrop-blur-sm"
              onClick={closeForm}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative z-50 flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-xl"
            >
              <div className="flex items-center justify-between border-b px-6 py-4">
                <h2 className="text-lg font-semibold text-gray-900">
                  {formData.id ? "Edit Press Card" : "Add Press Card"}
                </h2>
                <button onClick={closeForm} className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-500" aria-label="Close">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_260px]">
                  <form id="press-form" onSubmit={handleSave} className="flex flex-col gap-6">
                    {/* 1. Logo */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700">
                        Publication logo <span className="text-rose-600">*</span>
                      </label>
                      <p className="mt-0.5 text-xs text-gray-500">JPG or PNG. You can crop and zoom it before it is compressed and uploaded.</p>
                      <div
                        className="group relative mt-3 flex h-36 w-full max-w-sm items-center justify-center overflow-hidden rounded-xl border border-gray-200 p-4"
                        style={{ backgroundColor: formData.logo_url ? formData.logo_bg_color : undefined }}
                      >
                        {formData.logo_url ? (
                          <>
                            <img src={formData.logo_url} alt="" className="max-h-full max-w-full object-contain" />
                            <div className="absolute inset-0 flex items-center justify-center gap-3 bg-black/40 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                              <button
                                type="button"
                                onClick={handleEditLogo}
                                className="rounded-lg bg-white/20 p-2 text-white backdrop-blur-sm hover:bg-white/30"
                                title="Edit logo"
                                aria-label="Edit logo"
                              >
                                <Pencil className="h-5 w-5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="rounded-lg bg-white/20 p-2 text-white backdrop-blur-sm hover:bg-white/30"
                                title="Replace logo"
                              >
                                <ImagePlus className="h-5 w-5" />
                              </button>
                              <button
                                type="button"
                                onClick={handleRemoveImage}
                                className="rounded-lg bg-rose-500/80 p-2 text-white backdrop-blur-sm hover:bg-rose-500"
                                title="Remove logo"
                              >
                                <Trash2 className="h-5 w-5" />
                              </button>
                            </div>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gray-100 text-gray-500 transition-colors hover:bg-gray-200"
                          >
                            <ImagePlus className="h-6 w-6" />
                            <span className="text-sm font-medium">Upload logo</span>
                          </button>
                        )}
                        {imageBusy && (
                          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                            <Loader2 className="h-6 w-6 animate-spin text-white" />
                          </div>
                        )}
                      </div>
                      <input type="file" ref={fileInputRef} onChange={handleFileSelect} accept={IMAGE_ACCEPT} className="hidden" />
                    </div>

                    <ColorField
                      value={formData.logo_bg_color}
                      detected={detectedColor}
                      detecting={detecting}
                      canDetect={Boolean(formData.logo_url)}
                      onChange={(hex) => setField("logo_bg_color", hex)}
                      onDetect={handleDetectClick}
                    />

                    {/* 2. Headline */}
                    <div>
                      <label htmlFor="press-headline" className="block text-sm font-medium text-gray-700">
                        Headline <span className="text-rose-600">*</span>
                      </label>
                      <textarea
                        id="press-headline"
                        required
                        rows={3}
                        maxLength={500}
                        value={formData.headline}
                        onChange={(e) => setField("headline", e.target.value)}
                        className={inputClass}
                      />
                    </div>

                    {/* 3. Author */}
                    <div>
                      <label htmlFor="press-author" className="block text-sm font-medium text-gray-700">Author</label>
                      <input
                        id="press-author"
                        type="text"
                        maxLength={200}
                        value={formData.author}
                        onChange={(e) => setField("author", e.target.value)}
                        className={inputClass}
                        placeholder="e.g. Jane Doe"
                      />
                    </div>

                    {/* 4. Link */}
                    <div>
                      <label htmlFor="press-link" className="block text-sm font-medium text-gray-700">Link</label>
                      <input
                        id="press-link"
                        type="text"
                        inputMode="url"
                        value={formData.link}
                        onChange={(e) => setField("link", e.target.value)}
                        className={inputClass}
                        placeholder="https://..."
                      />
                    </div>

                    {/* 5. Date */}
                    <div>
                      <label htmlFor="press-date" className="block text-sm font-medium text-gray-700">Date</label>
                      <p className="mt-0.5 text-xs text-gray-500">Optional. Shown on the bottom right of the card.</p>
                      <div className="mt-1 flex items-center gap-2">
                        <input
                          id="press-date"
                          type="date"
                          value={formData.published_on || ""}
                          onChange={(e) => setField("published_on", e.target.value)}
                          className={`${inputClass} mt-0 max-w-xs`}
                        />
                        {formData.published_on ? (
                          <button
                            type="button"
                            onClick={() => setField("published_on", "")}
                            className="text-xs font-medium text-gray-500 hover:text-gray-800 hover:underline"
                          >
                            Clear
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </form>

                  <div className="lg:sticky lg:top-0 lg:self-start">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">Live preview</p>
                    <PressCard card={formData} preview />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 rounded-b-2xl border-t bg-gray-50 px-6 py-4">
                <button
                  type="button"
                  onClick={closeForm}
                  className="rounded-md px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="press-form"
                  disabled={saving || imageBusy}
                  className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-50"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Save
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ImageProcessingModal
        open={imageModalOpen}
        onCancel={() => {
          setImageModalOpen(false);
          setFileToCrop(null);
        }}
        file={fileToCrop}
        initialCrop={savedCrop}
        onSave={handleProcessedImage}
        aspect={null}
      />
    </div>
  );
}
