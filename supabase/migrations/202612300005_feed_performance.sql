-- Feed performance and cursor pagination.
-- Staging-first: apply only after reviewing existing function grants and verifying
-- that all feed consumers accept chronological cursor pagination.
begin;
create index if not exists posts_city_created_at_id_idx
  on public.posts (city, created_at desc, id desc);
create index if not exists posts_created_at_id_idx
  on public.posts (created_at desc, id desc);

create or replace function public.get_ranked_posts(
  p_city text default null,
  p_limit integer default 30,
  p_before timestamptz default null
)
returns setof public.posts
language sql
stable
set search_path = public
as $function$
  with candidates as materialized (
    select p.*
    from public.posts p
    where (p_city is null or p.city = p_city)
      and (p_before is null or (p.created_at, p.id) < (p_before, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
    order by p.created_at desc, p.id desc
    limit 1000
  )
  select c.*
  from candidates c
  order by (
    coalesce(c.likes,0) * 2
    + coalesce(c.comments,0) * 3
    + extract(epoch from (now() - c.created_at)) / -7200
  ) desc,
  c.created_at desc,
  c.id desc
  limit greatest(1, least(coalesce(p_limit,30),100));
$function$;
commit;