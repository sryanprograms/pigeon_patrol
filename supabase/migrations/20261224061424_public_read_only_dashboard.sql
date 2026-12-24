-- Events: remove the old signed-in access
drop policy "Signed-in users can read events" on public.events;
revoke all on public.events from anon, authenticated;

-- Events: public can read these columns only
grant select (id, created_at, event_type, confidence, cx, cy, annotated_path)
  on public.events to anon;

create policy "Public can read events from Dec 19 on"
  on public.events for select to anon
  using (created_at >= '2026-12-19 00:00:00-08');

-- Photos: remove the old signed-in access
drop policy "Signed-in users can view media" on storage.objects;

-- Photos: public can open, but not list, target photos of public events
create policy "Public can open photos of public events"
  on storage.objects for select to anon
  using (
    bucket_id = 'turret-media'
    and storage.allow_only_operation('object.get_authenticated')
    and exists (
      select 1 from public.events e
      where e.annotated_path = objects.name
    )
  );
