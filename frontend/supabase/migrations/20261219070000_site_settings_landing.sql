-- Landing page CMS: the home page image buttons (Dining Spaces, Food &
-- Beverages, Music, History, Press, Book & Blog) are stored as one more
-- `site_settings` row with key 'landing'. Images go in the existing
-- `page-content` bucket under `landing/`. The table's admin-only write
-- policies already cover the new row.
alter table public.site_settings drop constraint if exists site_settings_key_check;
alter table public.site_settings
  add constraint site_settings_key_check check (key in ('header', 'footer', 'landing'));
