import { ArrowUpRight } from 'lucide-react';

export const DEFAULT_LOGO_BG = '#ffffff';

/**
 * One press card. Keeps the original press card footprint (3:4, rounded-2xl)
 * so every card in the grid is the same shape. The logo sits in a panel
 * painted with the logo's own background colour, so a black-background logo
 * gets a black panel instead of a black box floating on white.
 */
export default function PressCard({ card, preview = false, className = '' }) {
  const bg = card?.logo_bg_color || DEFAULT_LOGO_BG;
  const hasLink = Boolean(card?.link) && !preview;
  const Wrapper = hasLink ? 'a' : 'div';
  const wrapperProps = hasLink
    ? { href: card.link, target: '_blank', rel: 'noopener noreferrer' }
    : {};

  return (
    <Wrapper
      {...wrapperProps}
      className={`group relative flex flex-col overflow-hidden rounded-2xl aspect-[3/4] bg-white shadow-sm ring-1 ring-gray-200/70 ${hasLink ? 'cursor-pointer' : ''} ${className}`}
    >
      <div
        className="relative flex h-[42%] shrink-0 items-center justify-center overflow-hidden px-[12%] py-[8%]"
        style={{ backgroundColor: bg }}
      >
        {card?.logo_url ? (
          <img
            src={card.logo_url}
            alt={card.headline ? `Publication logo for ${card.headline}` : 'Publication logo'}
            loading="lazy"
            decoding="async"
            className="max-h-full max-w-full object-contain transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <span className="text-xs text-gray-400">Logo</span>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col p-3 sm:p-5 lg:p-7">
        <h3 className="font-serif text-sm leading-snug text-gray-900 line-clamp-3 sm:line-clamp-4 sm:text-lg lg:text-2xl lg:line-clamp-5">
          {card?.headline || 'Headline'}
        </h3>
        {card?.author && (
          <p className="mt-1.5 text-[10px] uppercase tracking-wider text-gray-500 line-clamp-1 sm:mt-2 sm:text-xs">
            {card.author}
          </p>
        )}
        {card?.link && (
          <span className="mt-auto inline-flex items-center gap-1 pt-2 text-[11px] font-medium text-gray-900 sm:text-sm">
            <span className="underline decoration-gray-300 underline-offset-4 transition-colors group-hover:decoration-gray-900">
              Read article
            </span>
            <ArrowUpRight className="h-3 w-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 sm:h-4 sm:w-4" aria-hidden="true" />
          </span>
        )}
      </div>
    </Wrapper>
  );
}
