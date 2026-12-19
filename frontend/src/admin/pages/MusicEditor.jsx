import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import PageLayoutEditor from "../components/PageLayoutEditor";
import {
  MUSIC_SCHEDULE_PAGE_KEY,
  MUSIC_TAVERN_SCHEDULE_PAGE_KEY,
  MUSIC_LEGACY_PAGE_KEY,
} from "../../lib/pageLayouts";

const MUSIC_PAGES = [
  { key: MUSIC_SCHEDULE_PAGE_KEY, title: "Music at Trincas", desc: "Manage the hero image, page text, timeline cards and reels for Music at Trincas." },
  { key: MUSIC_TAVERN_SCHEDULE_PAGE_KEY, title: "Music at Tavern", desc: "Manage the hero image, page text, timeline cards and reels for Music at Tavern." },
  { key: MUSIC_LEGACY_PAGE_KEY, title: "Music Legacy", desc: "Manage the page text for Music Legacy.", textOnly: true },
];

function Toast({ toast }) {
  if (!toast) return null;
  const isError = toast.type === "error";
  const Icon = isError ? AlertCircle : CheckCircle2;
  return (
    <motion.div
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      className={`fixed right-6 top-6 z-50 flex items-start gap-3 rounded-xl border p-4 text-sm font-medium shadow-xl backdrop-blur-md max-w-md ${
        isError
          ? "border-rose-200 bg-rose-50/95 text-rose-800"
          : "border-emerald-200 bg-white/95 text-gray-800"
      }`}
    >
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${isError ? "text-rose-600" : "text-emerald-600"}`} />
      <div className="flex-1">{toast.message}</div>
    </motion.div>
  );
}

export default function MusicEditor() {
  const [activePage, setActivePage] = useState(MUSIC_PAGES[0]);
  const [toast, setToast] = useState(null);

  function notify(type, message) {
    setToast({ type, message });
    window.setTimeout(() => setToast(null), 3000);
  }

  return (
    <div className="min-h-screen bg-gray-50 px-10 py-8">
      <AnimatePresence>{toast ? <Toast toast={toast} /> : null}</AnimatePresence>
      <h1 className="text-3xl font-semibold text-gray-900 sm:text-4xl">Music Pages</h1>
      <p className="mt-1 text-base text-gray-500 sm:text-lg">Manage hero images, page text, timeline cards and reels.</p>
      
      <div className="mt-6 flex flex-wrap gap-2">
        {MUSIC_PAGES.map((page) => (
          <button
            key={page.key}
            type="button"
            onClick={() => setActivePage(page)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              activePage.key === page.key
                ? "bg-indigo-600 text-white"
                : "bg-white text-gray-700 hover:bg-gray-100"
            }`}
          >
            {page.title}
          </button>
        ))}
      </div>

      <div className="mt-8">
        <h2 className="mb-2 text-xl font-medium text-gray-900">{activePage.title}</h2>
        <p className="mb-6 text-sm text-gray-500">{activePage.desc}</p>
        <PageLayoutEditor
          key={activePage.key}
          pageKey={activePage.key}
          title={activePage.title}
          notify={notify}
          leadImageTitle="Hero Image"
          leadImageLabel="Upload hero image"
          leadImageHelpText="Upload one vertical image. A 9:16 Instagram Story image is recommended; it appears using the same full-width layout as the Food menu images."
          leadImageFirst
          leadImageAspect={9 / 16}
          leadImagePreviewRatio="aspect-[9/16]"
          imageCardTitle="Timeline cards"
          imageCardItemLabel="Timeline card"
          addImageCardLabel="Add timeline card"
          imageCardNameLabel="Timeline title"
          imageCardNamePlaceholder="Enter an optional timeline title"
          textOnly={Boolean(activePage.textOnly)}
          showPageText
          pageTextTitle="Page text"
          pageTextHelpText={
            activePage.textOnly
              ? "Shown on the public page below the Music Legacy heading."
              : "Shown on the public page between the hero image and the timeline cards."
          }
        />
      </div>
    </div>
  );
}
