import DOMPurify from "dompurify";

// Only the tags/attributes RichTextEditor can actually produce.
// Anything else (script, style, event handlers, iframe, etc.) is stripped.
const ALLOWED_TAGS = ["p", "br", "strong", "em", "u", "ul", "ol", "li", "a"];
const ALLOWED_ATTR = ["href", "style"];

// The editor's alignment buttons write style="text-align: …" on paragraphs.
// Keep only that exact declaration; drop any other inline style.
const TEXT_ALIGN_RE = /^\s*text-align:\s*(left|center|right)\s*;?\s*$/i;

DOMPurify.addHook("uponSanitizeAttribute", (node, data) => {
  if (data.attrName !== "style") return;
  const match = TEXT_ALIGN_RE.exec(data.attrValue || "");
  if (node.nodeName === "P" && match) {
    data.attrValue = `text-align: ${match[1].toLowerCase()}`;
  } else {
    data.keepAttr = false;
  }
});

export function sanitizeHtml(html) {
  if (!html) return "";
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
  });
}