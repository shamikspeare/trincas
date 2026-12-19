-- Allow a CMS page layout row for the Music Legacy page so it can carry
-- editable page text like the other music sub-pages.
alter table public.page_layouts
  drop constraint if exists page_layouts_page_key_check;

alter table public.page_layouts
  add constraint page_layouts_page_key_check
  check (
    page_key ~ '^(food:[a-z0-9-]+|music|music-schedule|music-tavern-schedule|music-legacy|history:[0-9]{4}|book)$'
  );
