import { ArrowUpRight } from 'lucide-react';

export const DEFAULT_LOGO_BG = '#ffffff';

// How much of the logo colour shows at the top of the card body. Kept low so
// the fade to white is gentle and dark logo colours still leave the headline
// readable.
const TINT_STRENGTH = 0.18;

/** Blend a #rrggbb colour with white. amount = 1 keeps the colour, 0 is white. */
function tintHex(hex, amount) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!match) return '#ffffff';
  const value = parseInt(match[1], 16);
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  const mixed = channels.map((c) => Math.round(255 - (255 - c) * amount));
  return `#${mixed.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/** Format a yyyy-mm-dd date as "12 Mar 2025" without timezone drift. */
export function formatPressDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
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
  const dateLabel = formatPressDate(card?.published_on);
  const bodyGradient = `linear-gradient(to bottom, ${tintHex(bg, TINT_STRENGTH)} 0%, #ffffff 100%)`;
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

      <div
        className="flex flex-1 flex-col rounded-b-2xl p-3 sm:p-5 lg:p-7"
        style={{ backgroundImage: bodyGradient }}
      >
        <h3 className="font-serif text-base font-bold leading-tight text-gray-900 sm:text-2xl lg:text-3xl">
          {card?.headline || 'Headline'}
        </h3>
        {card?.author && (
          <p className="mt-2 text-[10px] uppercase tracking-wider text-gray-600 line-clamp-1 sm:mt-2 sm:text-xs">
            {card.author}
          </p>
        )}
        {(card?.link || dateLabel) && (
          <div className="mt-auto flex items-end justify-between gap-3 pt-2">
            {card?.link && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-900 sm:text-sm">
                <span className="underline decoration-gray-300 underline-offset-4 transition-colors group-hover:decoration-gray-900">
                  Read article
                </span>
                <ArrowUpRight className="h-3 w-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 sm:h-4 sm:w-4" aria-hidden="true" />
              </span>
            )}
            {dateLabel && (
              <time
                dateTime={card.published_on}
                className="ml-auto shrink-0 text-[10px] uppercase tracking-wider text-gray-500 sm:text-xs"
              >
                {dateLabel}
              </time>
            )}
          </div>
        )}
      </div>
    </Wrapper>
  );
}
