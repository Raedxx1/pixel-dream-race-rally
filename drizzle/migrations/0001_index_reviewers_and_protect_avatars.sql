create index run_reviews_reviewer_idx on public.run_reviews(reviewer_id);
create index speedruns_reviewed_by_idx on public.speedruns(reviewed_by);
create policy "Players read their own avatars" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);