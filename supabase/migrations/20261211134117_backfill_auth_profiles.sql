insert into public.user_profiles (id, role, display_name)
select
    u.id,
    'learner',
    nullif(u.raw_user_meta_data ->> 'full_name', '')
from auth.users u
where not exists (
    select 1
    from public.user_profiles p
    where p.id = u.id
)
on conflict (id) do nothing;
