-- The Dec 19 events were indoor tests. Their photos are hidden too, because a photo is
-- only public when its event is. Nothing is deleted.
alter policy "Public can read events from Dec 19 on"
  on public.events
  using (created_at >= '2026-12-23 22:00:00-08');

alter policy "Public can read events from Dec 19 on"
  on public.events
  rename to "Public can read events from launch on";
