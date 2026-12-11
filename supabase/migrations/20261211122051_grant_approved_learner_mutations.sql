grant select, insert, update, delete on public.approved_learners to authenticated;

create policy approved_learners_update_coordinator
    on public.approved_learners
    for update to authenticated
    using ((select kms.current_role()) = 'training_coordinator')
    with check ((select kms.current_role()) = 'training_coordinator');
