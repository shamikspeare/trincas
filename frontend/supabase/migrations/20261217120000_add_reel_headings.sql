-- Optional CMS heading shown with each Instagram reel (food, music and other pages).
alter table public.page_instagram_videos
  add column if not exists heading text;
