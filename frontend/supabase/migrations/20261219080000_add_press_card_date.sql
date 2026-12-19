-- Optional publication date for press cards, shown bottom right on the card.
alter table public.press_cards
  add column if not exists published_on date;
