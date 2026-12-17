import { FastAverageColor } from "fast-average-color";

const fac = new FastAverageColor();

function toHex(value) {
  return Math.round(value).toString(16).padStart(2, "0");
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read the logo image"));
    };
    img.src = url;
  });
}

/**
 * Read the colour of the bottom-right pixel of the logo, inside the crop the
 * admin chose (crop is normalised 0–1, same shape processImage uses).
 * Runs on the original file, so lossy WebP compression cannot shift it.
 * A transparent pixel blends onto the white card, so it returns white.
 */
export async function detectLogoBackground(file, crop = null) {
  const { img, url } = await loadImage(file);
  try {
    const W = img.naturalWidth;
    const H = img.naturalHeight;
    const right = crop ? Math.floor((crop.x + crop.width) * W) : W;
    const bottom = crop ? Math.floor((crop.y + crop.height) * H) : H;
    const left = Math.min(Math.max(right - 1, 0), W - 1);
    const top = Math.min(Math.max(bottom - 1, 0), H - 1);

    const color = fac.getColor(img, {
      left,
      top,
      width: 1,
      height: 1,
      algorithm: "simple",
      mode: "precision",
      ignoredColor: null,
      silent: true,
    });

    const [r, g, b, a] = color.value;
    const alpha = a / 255;
    // Composite onto white so a semi-transparent corner matches what the eye sees.
    const mix = (c) => c * alpha + 255 * (1 - alpha);
    return `#${toHex(mix(r))}${toHex(mix(g))}${toHex(mix(b))}`;
  } finally {
    URL.revokeObjectURL(url);
  }
}
