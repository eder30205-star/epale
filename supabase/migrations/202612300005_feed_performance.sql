-- Feed performance and stable keyset pagination. Staging-first.
begin;
create index if not exists posts_city_created_at_id_idx
  on public.posts (city, created_at desc, id desc);
create index if not exists posts_created_at_id_idx
  on public.posts (created_at desc, id desc);
drop function if exists public.get_ranked_posts(text, integer);
create function public.get_ranked_posts(
  p_city text default null,
  p_limit integer default 30,
  p_before_created_at timestamp without time zone default null,
  p_before_id uuid default null
)
returns setof public.posts
language sql stable set search_path = public
as $function$
  with candidates as materialized (
    select p.* from public.posts p
    where (p_city is null or p.city = p_city)
      and (p_before_created_at is null or p_before_id is null
        or (p.created_at, p.id) < (p_before_created_at, p_before_id))
    order by p.created_at desc nulls last, p.id desc
    limit 1000
  )
  select c.* from candidates c
  order by (coalesce(c.likes,0)*2 + coalesce(c.comments,0)*3
    + extract(epoch from (now()-c.created_at))/-7200) desc,
    c.created_at desc nulls last, c.id desc
  limit greatest(1,least(coalesce(p_limit,30),100));
$function$;
grant execute on function public.get_ranked_posts(text,integer,timestamp without time zone,uuid)
  to anon, authenticated, service_role;
commit;