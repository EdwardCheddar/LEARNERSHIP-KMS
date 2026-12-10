create table if not exists public.approved_learners (
    learner_id bigint primary key references public.learners(id) on delete cascade,
    approved_at timestamptz not null default now(),
    approved_by uuid references auth.users(id) on delete set null
);

insert into public.approved_learners (learner_id, approved_at)
select id, updated_at
from public.learners
where status = 'Approved'
on conflict (learner_id) do nothing;

alter table public.approved_learners enable row level security;

revoke all on public.approved_learners from anon, authenticated;
grant select on public.approved_learners to authenticated;

create policy approved_learners_select_authorized
    on public.approved_learners
    for select to authenticated
    using ((select kms.can_access_learner(learner_id)));

create policy approved_learners_insert_coordinator
    on public.approved_learners
    for insert to authenticated
    with check ((select kms.current_role()) = 'training_coordinator');

create policy approved_learners_delete_coordinator
    on public.approved_learners
    for delete to authenticated
    using ((select kms.current_role()) = 'training_coordinator');
