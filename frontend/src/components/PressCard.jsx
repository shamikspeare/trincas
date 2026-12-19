import { ArrowUpRight } from 'lucide-react';

export const DEFAULT_LOGO_BG = '#ffffff';

// Plain system font for the small text (author, "Read article", date), so it
// reads cleanly instead of using the site's old-style serif.
const META_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const DAY_MS = 24 * 60 * 60 * 1000;

const plural = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;

/**
 * Up to 31 days: "N days ago". Beyond that, whole calendar months
 * ("1 month ago" .. "11 months ago"), then whole years ("1 year ago", ...).
 */
function timeAgo(days, now, year, month, day) {
  if (days < 0) return null;
  if (days === 0) return 'Today';
  if (days <= 31) return plural(days, 'day');
  let months = (now.getFullYear() - year) * 12 + (now.getMonth() - month);
  if (now.getDate() < day) months -= 1;
  months = Math.max(months, 1);
  if (months < 12) return plural(months, 'month');
  return plural(Math.floor(months / 12), 'year');
}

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
  return { label, ago: timeAgo(days, now, year, month, day) };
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
        className="relative z-10 flex h-24 shrink-0 sm:h-28 items-center justify-center overflow-hidden rounded-t-2xl px-[22%] py-4"
        // Soft black shadow cast below the logo panel to separate it from the body.
        style={{ backgroundColor: bg, boxShadow: '0 4px 10px -3px rgba(0, 0, 0, 0.28)' }}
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

      <div className="flex flex-1 flex-col p-3 sm:p-5 lg:p-7">
        <h3 className="font-serif text-base font-bold leading-tight text-gray-900 sm:text-2xl lg:text-3xl">
          {card?.headline || 'Headline'}
        </h3>
        {card?.author && (
          <p className="mt-2 text-[10px] uppercase tracking-wider text-gray-500 line-clamp-1 sm:mt-2 sm:text-xs" style={{ fontFamily: META_FONT }}>
            {card.author}
          </p>
        )}
        {(card?.link || date) && (
          <div className="mt-auto flex items-end justify-between gap-3 pt-2">
            {card?.link && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-900 sm:text-sm" style={{ fontFamily: META_FONT }}>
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
                style={{ fontFamily: META_FONT }}
              >
                <span className="text-[11px] font-medium text-gray-800 sm:text-sm">{date.label}</span>
                {date.ago && <span className="text-[10px] text-gray-500 sm:text-xs">{date.ago}</span>}
              </time>
            )}
          </div>
        )}
      </div>
    </Wrapper>
  );
}
