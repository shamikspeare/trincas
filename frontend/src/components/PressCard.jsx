import { ArrowUpRight } from 'lucide-react';

export const DEFAULT_LOGO_BG = '#ffffff';

function hexToRgb(hex) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!match) return [255, 255, 255];
  const value = parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

// Plain system font for the date, so the numbers read cleanly instead of
// using the site's old-style serif figures.
const DATE_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Format a yyyy-mm-dd date as "12 Mar 2025" plus "283 days ago", without
 * timezone drift. Days are counted against the visitor's local today.
 */
export function formatPressDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  const label = new Date(Date.UTC(year, month, day)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const now = new Date();
  const days = Math.round(
    (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(year, month, day)) / DAY_MS
  );
  let ago = null;
  if (days === 0) ago = 'Today';
  else if (days === 1) ago = '1 day ago';
  else if (days > 1) ago = `${days.toLocaleString('en-GB')} days ago`;
  return { label, ago };
}

/**
 * One press card. One card per row; the card sizes to its content so the full
 * headline is always visible and the author line never covers it. The logo
 * sits in a compact panel painted with the logo's own background colour, so
 * a black-background logo gets a black panel instead of a black box on white.
 */
export default function PressCard({ card, preview = false, className = '' }) {
  const bg = card?.logo_bg_color || DEFAULT_LOGO_BG;
  const hasLink = Boolean(card?.link) && !preview;
  const date = formatPressDate(card?.published_on);
  const rgb = hexToRgb(bg);
  // Colour layer behind the glass: the exact logo colour right under the logo,
  // fading out by the middle of the body. The lower half has no colour.
  // The layer reaches 64px past the top and sides (clipped by the card) so the
  // strong blur samples solid colour at the edges instead of a pale halo.
  const colourWash = `linear-gradient(to bottom, rgba(${rgb.join(', ')}, 1) 0px, rgba(${rgb.join(', ')}, 1) 64px, rgba(${rgb.join(', ')}, 0) calc(64px + 50%))`;
  const Wrapper = hasLink ? 'a' : 'div';
  const wrapperProps = hasLink
    ? { href: card.link, target: '_blank', rel: 'noopener noreferrer' }
    : {};

  return (
    <Wrapper
      {...wrapperProps}
      className={`group relative flex flex-col rounded-2xl bg-white shadow-sm ring-1 ring-gray-200/70 ${hasLink ? 'cursor-pointer' : ''} ${className}`}
    >
      <div
        className="relative flex h-24 shrink-0 sm:h-28 items-center justify-center overflow-hidden rounded-t-2xl px-[22%] py-4"
        style={{ backgroundColor: bg }}
      >
        {card?.logo_url ? (
          <img
            src={card.logo_url}
            alt={card.headline ? `Publication logo for ${card.headline}` : 'Publication logo'}
            loading="lazy"
            decoding="async"
            className="max-h-full max-w-full object-contain max-h-14 sm:max-h-16 transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <span className="text-xs text-gray-400">Logo</span>
        )}
      </div>

      <div className="relative flex flex-1 flex-col overflow-hidden rounded-b-2xl">
        {/* 1. Colour wash from the logo colour, fading out by the middle. */}
        <div
          aria-hidden="true"
          className="absolute -inset-x-16 -top-16 bottom-0"
          style={{ backgroundImage: colourWash }}
        />
        {/* 2. Frosted glass on top of the wash: strong blur, translucent white,
            a bright top edge and a soft inner highlight. */}
        <div
          aria-hidden="true"
          className="absolute inset-0 border-t border-white/60 bg-white/10 backdrop-blur-3xl backdrop-saturate-150"
          style={{
            WebkitBackdropFilter: 'blur(64px) saturate(150%)',
            boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.55), inset 0 -24px 48px rgba(255, 255, 255, 0.35)',
          }}
        />
        {/* 3. Content. */}
        <div className="relative flex flex-1 flex-col p-3 sm:p-5 lg:p-7">
        <h3 className={`font-serif text-base font-bold leading-tight text-gray-900 sm:text-2xl lg:text-3xl`}>
          {card?.headline || 'Headline'}
        </h3>
        {card?.author && (
          <p className={`mt-2 text-[10px] uppercase tracking-wider line-clamp-1 sm:mt-2 sm:text-xs text-gray-700`}>
            {card.author}
          </p>
        )}
        {(card?.link || date) && (
          <div className="mt-auto flex items-end justify-between gap-3 pt-2">
            {card?.link && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-900 sm:text-sm">
                <span className="underline decoration-gray-300 underline-offset-4 transition-colors group-hover:decoration-gray-900">
                  Read article
                </span>
                <ArrowUpRight className="h-3 w-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 sm:h-4 sm:w-4" aria-hidden="true" />
              </span>
            )}
            {date && (
              <time
                dateTime={card.published_on}
                className="ml-auto flex shrink-0 flex-col items-end text-right leading-tight"
                style={{ fontFamily: DATE_FONT }}
              >
                <span className="text-[11px] font-medium text-gray-800 sm:text-sm">{date.label}</span>
                {date.ago && <span className="text-[10px] text-gray-500 sm:text-xs">{date.ago}</span>}
              </time>
            )}
          </div>
        )}
        </div>
      </div>
    </Wrapper>
  );
}
