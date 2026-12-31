import { processImage } from "./processImage";

// Saved CMS images can be reopened in the image editor. To let an admin zoom
// back out or move the image after it was cropped, every upload stores two files:
//   <name>.crop_<x>_<y>_<width>_<height>.webp   the image visitors see
//   <name>.source.webp                          the full, uncropped image
// The crop lives in the file name, so no database column is needed. Images saved
// before this existed have no source; they are edited from the saved image itself.
const CROP_UNIT = 100000;
const CROP_TAG = /\.crop_(-?\d+)_(-?\d+)_(\d+)_(\d+)\.webp$/;
const SOURCE_OPTIONS = { maxWidth: 3000, maxHeight: 3000, quality: 90 };

/** "landing/food-1.webp" + crop -> "landing/food-1.crop_0_0_100000_100000.webp" */
export function withCropTag(path, crop) {
  if (!crop) return path;
  const values = [crop.x, crop.y, crop.width, crop.height].map((value) => Math.round(value * CROP_UNIT));
  return path.replace(/\.webp$/, `.crop_${values.join("_")}.webp`);
}

/** Every stored file that belongs to a saved image, for deleting it. */
export function storedImagePaths(path) {
  return CROP_TAG.test(path) ? [path, path.replace(CROP_TAG, ".source.webp")] : [path];
}

/**
 * Keep the uncropped image next to the saved one. Best effort: without it the
 * saved image still works, it just cannot be zoomed out past its crop later.
 */
export async function storeImageSource(bucket, savedPath, file) {
  const [, sourcePath] = storedImagePaths(savedPath);
  if (!sourcePath) return;
  try {
    // A reopened image is already compressed; compressing it again only loses quality.
    const source = file.isSavedImage ? file : await processImage(file, SOURCE_OPTIONS);
    const { error } = await bucket.upload(sourcePath, source, {
      upsert: true,
      cacheControl: "3600",
      contentType: source.type,
    });
    if (error) throw error;
  } catch (error) {
    console.warn("[Saved images] Could not store the uncropped image:", error);
  }
}

async function fetchImage(url) {
  // Skip the browser cache: a copy cached by an <img> tag may lack CORS headers.
  const response = await fetch(url, { mode: "cors", cache: "reload" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const blob = await response.blob();
  if (!blob.type.startsWith("image/")) throw new Error("Not an image");
  const file = new File([blob], "image", { type: blob.type });
  file.isSavedImage = true;
  return file;
}

/** Load a saved image for the image editor: { file, crop }. */
export async function openSavedImage(url) {
  const match = url.match(CROP_TAG);
  if (match) {
    try {
      const file = await fetchImage(url.replace(CROP_TAG, ".source.webp"));
      const [x, y, width, height] = match.slice(1).map((value) => Number(value) / CROP_UNIT);
      return { file, crop: { x, y, width, height } };
    } catch {
      // No source stored: edit the saved image itself.
    }
  }
  try {
    return { file: await fetchImage(url), crop: null };
  } catch {
    throw new Error("Could not open the saved image. Try again, or upload it again.");
  }
}
