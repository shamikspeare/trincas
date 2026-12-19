import { useEffect, useState } from "react";
import Breadcrumb from "../Breadcrumb";
import Footer from "../Footer";
import { supabase } from "../../lib/supabase";
import { MUSIC_LEGACY_PAGE_KEY } from "../../lib/pageLayouts";
import { sanitizeHtml } from "../../lib/sanitize";

export default function MusicLegacy() {
  const [body, setBody] = useState("");

  useEffect(() => {
    let cancelled = false;
    // The heading is static, so the page renders immediately and the CMS text
    // appears once it loads. A failed fetch just leaves the text out.
    supabase
      .from("page_layouts")
      .select("body")
      .eq("page_key", MUSIC_LEGACY_PAGE_KEY)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setBody(sanitizeHtml(data?.body || ""));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="min-h-screen bg-white text-gray-900">
      <Breadcrumb items={[{ label: "Home", link: "/" }, { label: "Music", link: "/music" }, { label: "Music Legacy" }]} />
      <section className="mx-auto w-full max-w-5xl px-4 pb-16 pt-8 text-center sm:px-6 lg:px-8">
        <h1
          className="text-black"
          style={{
            fontFamily: "'Cormorant Garamond', serif",
            fontSize: "clamp(2.1rem, 6vw, 4rem)",
            fontWeight: 600,
          }}
        >
          Music Legacy
        </h1>
        <p
          className="mx-auto mt-2 max-w-3xl text-[#2a2a2a]"
          style={{
            fontFamily: "'Cormorant Garamond', serif",
            fontSize: "clamp(1.35rem, 4vw, 2.1rem)",
            lineHeight: 1.2,
          }}
        >
          Music Legacy: All the Artists from 1959 till now.
        </p>

        {body ? (
          <div
            className="mx-auto mt-8 max-w-4xl space-y-4 text-left text-base leading-relaxed text-[#514638] sm:text-lg [&_a]:text-indigo-600 [&_a]:underline"
            dangerouslySetInnerHTML={{ __html: body }}
          />
        ) : null}
      </section>
      <Footer />
    </main>
  );
}
