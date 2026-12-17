-- Global header/footer content edited from the CMS (Site Header & Footer).
-- One row per area; `data` holds that area's fields as JSON so new fields
-- can be added without further migrations. Images live in the existing
-- `page-content` bucket under the `site/` folder.
create table if not exists public.site_settings (
  key text primary key check (key in ('header', 'footer')),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;

grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;

drop policy if exists "Public read site settings" on public.site_settings;
drop policy if exists "CMS verified admin insert site settings" on public.site_settings;
drop policy if exists "CMS verified admin update site settings" on public.site_settings;
drop policy if exists "CMS verified admin delete site settings" on public.site_settings;

create policy "Public read site settings"
  on public.site_settings for select to anon, authenticated using (true);

create policy "CMS verified admin insert site settings"
  on public.site_settings for insert to authenticated
  with check (
    (select auth.jwt() ->> 'email') in ('trincasrestaurant@gmail.com', 'gshamik14@gmail.com', 'presentedbypconsultancy@gmail.com')
    and (select auth.jwt() -> 'amr' -> 0 ->> 'method') in ('otp', 'magiclink')
  );

create policy "CMS verified admin update site settings"
  on public.site_settings for update to authenticated
  using (
    (select auth.jwt() ->> 'email') in ('trincasrestaurant@gmail.com', 'gshamik14@gmail.com', 'presentedbypconsultancy@gmail.com')
    and (select auth.jwt() -> 'amr' -> 0 ->> 'method') in ('otp', 'magiclink')
  )
  with check (
    (select auth.jwt() ->> 'email') in ('trincasrestaurant@gmail.com', 'gshamik14@gmail.com', 'presentedbypconsultancy@gmail.com')
    and (select auth.jwt() -> 'amr' -> 0 ->> 'method') in ('otp', 'magiclink')
  );

create policy "CMS verified admin delete site settings"
  on public.site_settings for delete to authenticated
  using (
    (select auth.jwt() ->> 'email') in ('trincasrestaurant@gmail.com', 'gshamik14@gmail.com', 'presentedbypconsultancy@gmail.com')
    and (select auth.jwt() -> 'amr' -> 0 ->> 'method') in ('otp', 'magiclink')
  );
