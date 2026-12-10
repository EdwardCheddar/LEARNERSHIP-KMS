create index if not exists attendance_records_recorded_by_idx
    on public.attendance_records (recorded_by);

create index if not exists course_materials_uploaded_by_idx
    on public.course_materials (uploaded_by);

create index if not exists facilitator_tasks_facilitator_id_idx
    on public.facilitator_tasks (facilitator_id);

create index if not exists learner_documents_learner_id_idx
    on public.learner_documents (learner_id);

create index if not exists learner_documents_owner_id_idx
    on public.learner_documents (owner_id);

create index if not exists learner_evidence_learner_id_idx
    on public.learner_evidence (learner_id);

create index if not exists learner_evidence_owner_id_idx
    on public.learner_evidence (owner_id);

drop policy cohorts_manage_coordinator on public.cohorts;
create policy cohorts_insert_coordinator on public.cohorts
    for insert to authenticated
    with check ((select kms.current_role()) = 'training_coordinator');
create policy cohorts_update_coordinator on public.cohorts
    for update to authenticated
    using ((select kms.current_role()) = 'training_coordinator')
    with check ((select kms.current_role()) = 'training_coordinator');
create policy cohorts_delete_coordinator on public.cohorts
    for delete to authenticated
    using ((select kms.current_role()) = 'training_coordinator');

drop policy cohort_learners_manage_coordinator on public.cohort_learners;
create policy cohort_learners_insert_coordinator on public.cohort_learners
    for insert to authenticated
    with check ((select kms.current_role()) = 'training_coordinator');
create policy cohort_learners_update_coordinator on public.cohort_learners
    for update to authenticated
    using ((select kms.current_role()) = 'training_coordinator')
    with check ((select kms.current_role()) = 'training_coordinator');
create policy cohort_learners_delete_coordinator on public.cohort_learners
    for delete to authenticated
    using ((select kms.current_role()) = 'training_coordinator');

drop policy attendance_manage_staff on public.attendance_records;
create policy attendance_insert_staff on public.attendance_records
    for insert to authenticated
    with check (
        (
            (select kms.current_role()) = 'training_coordinator'
            or (
                (select kms.current_role()) = 'facilitator'
                and (select kms.can_access_learner(learner_id))
            )
        )
        and recorded_by = (select auth.uid())
    );
create policy attendance_update_staff on public.attendance_records
    for update to authenticated
    using (
        (select kms.current_role()) = 'training_coordinator'
        or (
            (select kms.current_role()) = 'facilitator'
            and (select kms.can_access_learner(learner_id))
        )
    )
    with check (
        (
            (select kms.current_role()) = 'training_coordinator'
            or (
                (select kms.current_role()) = 'facilitator'
                and (select kms.can_access_learner(learner_id))
            )
        )
        and recorded_by = (select auth.uid())
    );
create policy attendance_delete_staff on public.attendance_records
    for delete to authenticated
    using (
        (select kms.current_role()) = 'training_coordinator'
        or (
            (select kms.current_role()) = 'facilitator'
            and (select kms.can_access_learner(learner_id))
        )
    );
