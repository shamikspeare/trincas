import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";

const MIN_FRAME = 40; // px
const STAGE_PADDING = 24; // px kept free around the crop frame
const MAX_ZOOM = 5; // relative to the image just filling the frame
const ZOOM_STEP = 1.2;

// 8 resize handle positions
const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

const HANDLE_STYLE = {
  nw: { top: -7, left: -7, cursor: "nw-resize" },
  n:  { top: -7, left: "calc(50% - 7px)", cursor: "n-resize" },
  ne: { top: -7, right: -7, cursor: "ne-resize" },
  e:  { top: "calc(50% - 7px)", right: -7, cursor: "e-resize" },
  se: { bottom: -7, right: -7, cursor: "se-resize" },
  s:  { bottom: -7, left: "calc(50% - 7px)", cursor: "s-resize" },
  sw: { bottom: -7, left: -7, cursor: "sw-resize" },
  w:  { top: "calc(50% - 7px)", left: -7, cursor: "w-resize" },
};

const RATIOS = [
  [null, "Freeform"], [1, "1:1 Square"], [4 / 3, "4:3 Landscape"],
  [16 / 10, "16:10 Landscape"], [16 / 9, "16:9 Wide"], [3 / 4, "3:4 Portrait"],
  [2 / 3, "2:3 Portrait"], [9 / 16, "9:16 Story"],
];

const DEFAULT_OUTPUT_OPTIONS = { maxWidth: 1200, maxHeight: 1200, quality: 80 };

/*
 * The view is measured in stage pixels:
 *   frame { x, y, width, height }  the crop frame
 *   x, y, scale                    where the image sits, in stage px per image px
 *   fill                           the scale at which the image just fills the frame (100%)
 *   minScale, maxScale             zoom limits
 */
function createView(stage, image, ratio, crop) {
  const frameRatio = crop
    ? (crop.width * image.width) / (crop.height * image.height)
    : ratio || image.width / image.height;
  const maxWidth = stage.width - STAGE_PADDING * 2;
  const maxHeight = stage.height - STAGE_PADDING * 2;
  const width = Math.min(maxWidth, maxHeight * frameRatio);
  const height = width / frameRatio;
  const frame = { x: (stage.width - width) / 2, y: (stage.height - height) / 2, width, height };

  const fill = Math.max(width / image.width, height / image.height);
  const fit = Math.min(width / image.width, height / image.height);
  const scale = crop ? width / (crop.width * image.width) : fill;
  return {
    frame,
    fill,
    scale,
    minScale: Math.min(fit / 2, scale),
    maxScale: Math.max(fill * MAX_ZOOM, scale),
    x: crop ? frame.x - crop.x * image.width * scale : (stage.width - image.width * scale) / 2,
    y: crop ? frame.y - crop.y * image.height * scale : (stage.height - image.height * scale) / 2,
  };
}

// A larger image always covers the frame; a smaller one always stays inside it.
function keepInFrame(position, size, frameStart, frameSize) {
  const other = frameStart + frameSize - size;
  return clamp(position, Math.min(frameStart, other), Math.max(frameStart, other));
}

function placeImage(view, image, scale, x, y) {
  return {
    ...view,
    scale,
    x: keepInFrame(x, image.width * scale, view.frame.x, view.frame.width),
    y: keepInFrame(y, image.height * scale, view.frame.y, view.frame.height),
  };
}

// Zoom while the given stage point (default: frame centre) stays put.
function zoomView(view, image, nextScale, point) {
  const scale = clamp(nextScale, view.minScale, view.maxScale);
  const { frame } = view;
  const px = point?.x ?? frame.x + frame.width / 2;
  const py = point?.y ?? frame.y + frame.height / 2;
  const factor = scale / view.scale;
  return placeImage(view, image, scale, px - (px - view.x) * factor, py - (py - view.y) * factor);
}

function resizeFrame(start, image, stage, handle, dx, dy, ratio) {
  const { frame } = start;
  const right = frame.x + frame.width;
  const bottom = frame.y + frame.height;
  // Handles stop at the image edge, unless zooming out already left space there.
  const limits = {
    left: Math.max(0, Math.min(start.x, frame.x)),
    top: Math.max(0, Math.min(start.y, frame.y)),
    right: Math.min(stage.width, Math.max(start.x + image.width * start.scale, right)),
    bottom: Math.min(stage.height, Math.max(start.y + image.height * start.scale, bottom)),
  };
  const west = handle.includes("w");
  const north = handle.includes("n");
  const horizontal = west || handle.includes("e");
  const vertical = north || handle.includes("s");
  const maxWidth = west ? right - limits.left : limits.right - frame.x;
  const maxHeight = north ? bottom - limits.top : limits.bottom - frame.y;

  let width = horizontal ? clamp(frame.width + (west ? -dx : dx), MIN_FRAME, maxWidth) : frame.width;
  let height = vertical ? clamp(frame.height + (north ? -dy : dy), MIN_FRAME, maxHeight) : frame.height;
  if (ratio) {
    if (!horizontal) width = height * ratio;
    width = Math.min(width, maxWidth, maxHeight * ratio);
    height = width / ratio;
  }
  return {
    ...start,
    frame: { x: west ? right - width : frame.x, y: north ? bottom - height : frame.y, width, height },
  };
}

function matchingRatio(crop, image) {
  const ratio = (crop.width * image.width) / (crop.height * image.height);
  return RATIOS.find(([value]) => value && Math.abs(value / ratio - 1) < 0.01)?.[0] ?? null;
}

/**
 * Crop + zoom editor. `initialCrop` restores the framing of a saved image.
 * onSave receives { crop, ...outputOptions }; crop is in fractions of the image
 * and can reach past its edges (below 0 / above 1) when zoomed out.
 */
export default function ImageProcessingModal({ open, file, aspect = null, initialCrop = null, outputOptions = DEFAULT_OUTPUT_OPTIONS, onCancel, onSave }) {
  const [src, setSrc] = useState("");
  const [image, setImage] = useState(null); // natural { width, height }
  const [view, setView] = useState(null);
  const [selectedAspect, setSelectedAspect] = useState(aspect);
  const [saving, setSaving] = useState(false);

  const [stageElement, setStageElement] = useState(null);
  const stageSize = useRef(null);
  const pointers = useRef(new Map()); // active pointers on the stage, for drag and pinch
  const resizing = useRef(null); // { pointerId, handle, startX, startY, startView }

  useEffect(() => {
    if (!open || !file) return undefined;
    const objectUrl = URL.createObjectURL(file);
    setSrc(objectUrl);
    setImage(null);
    setView(null);
    setSelectedAspect(aspect);
    pointers.current.clear();
    resizing.current = null;
    return () => {
      URL.revokeObjectURL(objectUrl);
      setSrc(""); // otherwise the next open briefly loads the revoked URL
    };
  }, [open, file, aspect]);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => event.key === "Escape" && onCancel?.();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open, onCancel]);

  const measureStage = useCallback(() => {
    stageSize.current = { width: stageElement.clientWidth, height: stageElement.clientHeight };
    return stageSize.current;
  }, [stageElement]);

  // Keep the framing when the window (and so the stage) changes size.
  useEffect(() => {
    if (!stageElement || !image) return undefined;
    const observer = new ResizeObserver(() => {
      const before = stageSize.current;
      const after = measureStage();
      if (!before || (before.width === after.width && before.height === after.height)) return;
      const k = Math.min(after.width / before.width, after.height / before.height);
      const moveX = (x) => after.width / 2 + (x - before.width / 2) * k;
      const moveY = (y) => after.height / 2 + (y - before.height / 2) * k;
      setView((v) => v && {
        x: moveX(v.x), y: moveY(v.y),
        scale: v.scale * k, fill: v.fill * k, minScale: v.minScale * k, maxScale: v.maxScale * k,
        frame: { x: moveX(v.frame.x), y: moveY(v.frame.y), width: v.frame.width * k, height: v.frame.height * k },
      });
    });
    observer.observe(stageElement);
    return () => observer.disconnect();
  }, [stageElement, image, measureStage]);

  // React's wheel listener is passive, so attach our own to stop the page scrolling.
  useEffect(() => {
    if (!stageElement || !image) return undefined;
    const onWheel = (event) => {
      event.preventDefault();
      const rect = stageElement.getBoundingClientRect();
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const delta = clamp(event.deltaY * (event.deltaMode === 1 ? 16 : 1), -100, 100);
      setView((v) => v && zoomView(v, image, v.scale * Math.exp(-delta * 0.002), point));
    };
    stageElement.addEventListener("wheel", onWheel, { passive: false });
    return () => stageElement.removeEventListener("wheel", onWheel);
  }, [stageElement, image]);

  function onImageLoad(event) {
    const next = { width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight };
    const ratio = initialCrop ? matchingRatio(initialCrop, next) : aspect;
    setImage(next);
    setSelectedAspect(ratio);
    setView(createView(measureStage(), next, ratio, initialCrop));
  }

  function setRatio(ratio) {
    setSelectedAspect(ratio);
    if (image) setView(createView(measureStage(), image, ratio));
  }

  function zoomBy(factor) {
    setView((v) => zoomView(v, image, v.scale * factor));
  }

  // ── Drag to move the image, pinch to zoom ─────────────────────────────────
  function onPointerDown(event) {
    if (!view || event.button > 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }

  function startResize(event, handle) {
    if (!view || event.button > 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    resizing.current = { pointerId: event.pointerId, handle, startX: event.clientX, startY: event.clientY, startView: view };
  }

  function onPointerMove(event) {
    const resize = resizing.current;
    if (resize) {
      if (resize.pointerId !== event.pointerId) return;
      setView(resizeFrame(
        resize.startView, image, stageSize.current, resize.handle,
        event.clientX - resize.startX, event.clientY - resize.startY, selectedAspect,
      ));
      return;
    }

    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const current = { x: event.clientX, y: event.clientY };
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, current);

    if (!other) {
      const dx = current.x - previous.x;
      const dy = current.y - previous.y;
      setView((v) => placeImage(v, image, v.scale, v.x + dx, v.y + dy));
      return;
    }
    const distance = (point) => Math.max(1, Math.hypot(point.x - other.x, point.y - other.y));
    const factor = distance(current) / distance(previous);
    const rect = stageElement.getBoundingClientRect();
    const middle = { x: (current.x + other.x) / 2 - rect.left, y: (current.y + other.y) / 2 - rect.top };
    setView((v) => zoomView(v, image, v.scale * factor, middle));
  }

  function onPointerEnd(event) {
    pointers.current.delete(event.pointerId);
    if (resizing.current?.pointerId === event.pointerId) resizing.current = null;
  }

  async function save() {
    if (!view) return;
    const { frame, scale } = view;
    const round = (value) => Math.round(value * 1e6) / 1e6;
    const crop = {
      x: round((frame.x - view.x) / (image.width * scale)),
      y: round((frame.y - view.y) / (image.height * scale)),
      width: round(frame.width / (image.width * scale)),
      height: round(frame.height / (image.height * scale)),
    };
    setSaving(true);
    try {
      await onSave?.({ crop, ...outputOptions });
    } finally {
      setSaving(false);
    }
  }

  const zoomPercent = view ? Math.round((view.scale / view.fill) * 100) : 100;
  const frame = view?.frame;
  const hasEmptySpace = Boolean(view) && (
    image.width * view.scale < frame.width - 1 || image.height * view.scale < frame.height - 1
  );

  return (
    <AnimatePresence>
      {open && file ? (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            role="dialog" aria-modal="true" aria-label="Edit image"
            className="max-h-full w-full max-w-2xl overflow-y-auto rounded-3xl border border-white/10 bg-white p-4 shadow-2xl"
          >
            {/* Header */}
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">Edit image</h3>
                <p className="text-sm text-slate-500">
                  Zoom with the slider, drag the image to move it, or drag the white handles to change the frame.
                </p>
              </div>
              <button
                type="button" onClick={onCancel}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition hover:bg-slate-100"
                aria-label="Close image editor"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Ratio selector */}
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500">Ratio:</span>
              {RATIOS.map(([value, label]) => (
                <button
                  key={label} type="button" onClick={() => setRatio(value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    selectedAspect === value
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Stage */}
            <div
              ref={setStageElement}
              data-testid="image-stage"
              className="relative h-[min(420px,42vh)] w-full cursor-grab touch-none select-none overflow-hidden rounded-2xl bg-slate-900 active:cursor-grabbing"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerEnd}
              onPointerCancel={onPointerEnd}
            >
              {/* Checkerboard: parts of the frame that will be transparent */}
              {frame ? (
                <div
                  className="absolute"
                  style={{
                    left: frame.x, top: frame.y, width: frame.width, height: frame.height,
                    background: "repeating-conic-gradient(#cbd5e1 0% 25%, #f1f5f9 0% 50%) 0 0 / 16px 16px",
                  }}
                />
              ) : null}

              {src ? (
                <img
                  src={src}
                  alt="Being edited"
                  draggable={false}
                  onLoad={onImageLoad}
                  className="pointer-events-none absolute left-0 top-0 max-w-none origin-top-left"
                  style={view
                    ? { width: image.width, height: image.height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }
                    : { visibility: "hidden" }}
                />
              ) : null}

              {/* Crop frame: darken everything outside it */}
              {frame ? (
                <div
                  className="absolute outline-2 outline-white"
                  style={{
                    left: frame.x, top: frame.y, width: frame.width, height: frame.height,
                    boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)",
                  }}
                >
                  {/* Rule-of-thirds grid */}
                  <div className="pointer-events-none absolute inset-0" style={{
                    backgroundImage: "linear-gradient(to right, rgba(255,255,255,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.2) 1px, transparent 1px)",
                    backgroundSize: "33.33% 33.33%",
                  }} />
                  {HANDLES.map((handle) => (
                    <div
                      key={handle}
                      data-handle={handle}
                      className="absolute z-10 h-3.5 w-3.5 rounded-sm bg-white shadow-md"
                      style={HANDLE_STYLE[handle]}
                      onPointerDown={(event) => startResize(event, handle)}
                    />
                  ))}
                </div>
              ) : null}
            </div>

            {/* Zoom */}
            <div className="mt-4 flex items-center gap-2 sm:gap-3">
              <button
                type="button" onClick={() => zoomBy(1 / ZOOM_STEP)}
                disabled={!view || view.scale <= view.minScale}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 transition hover:bg-slate-200 disabled:opacity-40"
                aria-label="Zoom out" title="Zoom out"
              >
                <ZoomOut className="h-5 w-5" />
              </button>
              {/* Logarithmic, so each step of the slider feels the same */}
              <input
                type="range"
                min={view ? Math.log2(view.minScale / view.fill) : -1}
                max={view ? Math.log2(view.maxScale / view.fill) : 1}
                step="any"
                value={view ? Math.log2(view.scale / view.fill) : 0}
                disabled={!view}
                onChange={(event) => {
                  const zoom = 2 ** Number(event.target.value);
                  setView((v) => zoomView(v, image, v.fill * zoom));
                }}
                className="h-10 min-w-0 flex-1 cursor-pointer accent-indigo-600"
                aria-label="Zoom" aria-valuetext={`${zoomPercent}%`}
              />
              <button
                type="button" onClick={() => zoomBy(ZOOM_STEP)}
                disabled={!view || view.scale >= view.maxScale}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 transition hover:bg-slate-200 disabled:opacity-40"
                aria-label="Zoom in" title="Zoom in"
              >
                <ZoomIn className="h-5 w-5" />
              </button>
              <span className="w-11 shrink-0 text-right text-sm tabular-nums text-slate-600">{zoomPercent}%</span>
              <button
                type="button" onClick={() => setRatio(selectedAspect)} disabled={!view}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
              >
                <RotateCcw className="h-4 w-4" /> Reset
              </button>
            </div>
            <p className="mt-1 min-h-5 text-xs text-slate-500">
              {hasEmptySpace ? "The checkered area is empty and will show the page background." : ""}
            </p>

            {/* Footer */}
            <div className="mt-2 flex items-center justify-end gap-3">
              <button
                type="button" onClick={onCancel}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button" onClick={save} disabled={saving || !view}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? "Saving…" : <><Check className="h-4 w-4" />Save image</>}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
