-- Press page v2: logo-based press cards.
-- Each card shows a publication logo on a background colour that matches the
-- logo's own background, followed by the headline, author and a link.
-- The legacy press_items / press_publications tables are left untouched so the
-- old image cards can be restored if ever needed; the site no longer reads them.
create table if not exists public.press_cards (
  id uuid primary key default gen_random_uuid(),
  logo_url text not null,
  logo_bg_color text not null default '#ffffff',
  headline text not null,
  author text,
  link text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint press_cards_logo_bg_color_check
    check (logo_bg_color ~ '^#[0-9a-fA-F]{6}$'),
  constraint press_cards_headline_length_check
    check (char_length(btrim(headline)) between 1 and 500),
  constraint press_cards_author_length_check
    check (author is null or char_length(author) <= 200),
  constraint press_cards_link_check
    check (link is null or link ~* '^https?://')
);

create index if not exists press_cards_sort_order_idx
  on public.press_cards (sort_order, created_at);

alter table public.press_cards enable row level security;

revoke all on table public.press_cards from anon, authenticated;
grant select on table public.press_cards to anon, authenticated;
grant insert, update, delete on table public.press_cards to authenticated;

drop policy if exists "Public read press cards" on public.press_cards;
drop policy if exists "CMS OTP admin insert press cards" on public.press_cards;
drop policy if exists "CMS OTP admin update press cards" on public.press_cards;
drop policy if exists "CMS OTP admin delete press cards" on public.press_cards;

create policy "Public read press cards"
  on public.press_cards for select
  to anon, authenticated
  using (true);

create policy "CMS OTP admin insert press cards"
  on public.press_cards for insert
  to authenticated
  with check (
    ((select auth.jwt()) ->> 'email') in (
      'trincasrestaurant@gmail.com',
      'gshamik14@gmail.com',
      'presentedbypconsultancy@gmail.com'
    )
    and ((select auth.jwt()) -> 'amr' -> 0 ->> 'method') in ('otp', 'magiclink')
  );

create policy "CMS OTP admin update press cards"
  on public.press_cards for update
  to authenticated
  using (
    ((select auth.jwt()) ->> 'email') in (
      'trincasrestaurant@gmail.com',
      'gshamik14@gmail.com',
      'presentedbypconsultancy@gmail.com'
    )
    and ((select auth.jwt()) -> 'amr' -> 0 ->> 'method') in ('otp', 'magiclink')
  )
  with check (
    ((select auth.jwt()) ->> 'email') in (
      'trincasrestaurant@gmail.com',
      'gshamik14@gmail.com',
      'presentedbypconsultancy@gmail.com'
    )
    and ((select auth.jwt()) -> 'amr' -> 0 ->> 'method') in ('otp', 'magiclink')
  );

create policy "CMS OTP admin delete press cards"
  on public.press_cards for delete
  to authenticated
  using (
    ((select auth.jwt()) ->> 'email') in (
      'trincasrestaurant@gmail.com',
      'gshamik14@gmail.com',
      'presentedbypconsultancy@gmail.com'
    )
    and ((select auth.jwt()) -> 'amr' -> 0 ->> 'method') in ('otp', 'magiclink')
  );
