-- Supabase checks a photo's basic info before sending it, so allow that step too.
-- Still the same photos, and still no listing.
alter policy "Public can open photos of public events"
  on storage.objects
  using (
    bucket_id = 'turret-media'
    and storage.allow_any_operation(array[
      'object.get_authenticated_info', 'object.get_authenticated'
    ])
    and exists (
      select 1 from public.events e
      where e.annotated_path = objects.name
    )
  );
