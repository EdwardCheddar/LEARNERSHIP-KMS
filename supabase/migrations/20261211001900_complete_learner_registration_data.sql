create or replace function kms.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.user_profiles (id, role, display_name)
    values (
        new.id,
        'learner',
        nullif(new.raw_user_meta_data ->> 'fullName', '')
    )
    on conflict (id) do nothing;

    insert into public.learners (
        user_id,
        full_name,
        email,
        id_number,
        phone_number,
        date_of_birth,
        address,
        city,
        highest_qualification,
        employment_status,
        employer_name,
        emergency_contact_name,
        emergency_contact_phone,
        learnership_program,
        status
    )
    values (
        new.id,
        nullif(new.raw_user_meta_data ->> 'fullName', ''),
        new.email,
        nullif(new.raw_user_meta_data ->> 'idNumber', ''),
        nullif(new.raw_user_meta_data ->> 'phoneNumber', ''),
        nullif(new.raw_user_meta_data ->> 'dateOfBirth', '')::date,
        nullif(new.raw_user_meta_data ->> 'address', ''),
        nullif(new.raw_user_meta_data ->> 'city', ''),
        nullif(new.raw_user_meta_data ->> 'highestQualification', ''),
        nullif(new.raw_user_meta_data ->> 'employmentStatus', ''),
        nullif(new.raw_user_meta_data ->> 'employerName', ''),
        nullif(new.raw_user_meta_data ->> 'emergencyContactName', ''),
        nullif(new.raw_user_meta_data ->> 'emergencyContactPhone', ''),
        nullif(new.raw_user_meta_data ->> 'learnershipProgram', ''),
        'Pending'
    )
    on conflict (user_id) do update
    set
        full_name = excluded.full_name,
        email = excluded.email,
        id_number = excluded.id_number,
        phone_number = excluded.phone_number,
        date_of_birth = excluded.date_of_birth,
        address = excluded.address,
        city = excluded.city,
        highest_qualification = excluded.highest_qualification,
        employment_status = excluded.employment_status,
        employer_name = excluded.employer_name,
        emergency_contact_name = excluded.emergency_contact_name,
        emergency_contact_phone = excluded.emergency_contact_phone,
        learnership_program = excluded.learnership_program,
        status = 'Pending',
        updated_at = now();

    return new;
end;
$$;
