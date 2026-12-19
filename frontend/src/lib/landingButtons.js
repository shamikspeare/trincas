import diningImg from "../assets/dining.webp";
import foodImg from "../assets/food.webp";
import musicImg from "../assets/music.webp";
import historyImg from "../assets/history.webp";
import pressImg from "../assets/home-press.webp";

// The home page image buttons. Links and order are fixed; the CMS
// (/admin/landing) can change each button's image and heading. Saved values
// live in `site_settings` (key 'landing') as { buttons: { [id]: { image_url, heading } } }.
export const LANDING_BUTTONS = [
  { id: "dining", heading: "Dining Spaces", link: "/dining", img: diningImg },
  { id: "food", heading: "Food & Beverages", link: "/food", img: foodImg },
  { id: "music", heading: "Music", link: "/music", img: musicImg },
  { id: "history", heading: "All The Performers Ever", link: "/history", img: historyImg },
  { id: "press", heading: "Press", link: "/press", img: pressImg },
  // Book & Blog has no original image: it shows a plain slate box until one is uploaded.
  { id: "book", heading: "Book & Blog", link: "/book", img: null },
];

// Every button image box is 4:3; uploads are cropped to match so box sizes never change.
export const LANDING_IMAGE_ASPECT = 4 / 3;

export function mergeLandingButtons(landing) {
  const saved = landing?.buttons ?? {};
  return LANDING_BUTTONS.map((button) => {
    const entry = saved[button.id] ?? {};
    const heading = typeof entry.heading === "string" && entry.heading.trim() ? entry.heading.trim() : button.heading;
    const img = typeof entry.image_url === "string" && entry.image_url ? entry.image_url : button.img;
    return { ...button, heading, img };
  });
}
