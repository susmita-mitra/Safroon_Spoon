-- 0030 Taka only (owner decision 2026-12-18): onboarding offers Bangladesh only,
-- so every new kitchen prices in BDT. Other countries are dropped from the
-- catalog, not deleted elsewhere; add an entry back to re-enable a region.
-- Existing sample kitchens move to BDT when `npm run db:seed` is re-run.
update public.platform_settings
   set value = jsonb_build_object('BD', coalesce(value -> 'BD', '{"currency":"BDT","time_zone":"Asia/Dhaka"}'::jsonb)),
       description = 'Countries enabled for onboarding, with their default currency and time zone. Bangladesh (BDT) only for now.'
 where key = 'regions.catalog';
