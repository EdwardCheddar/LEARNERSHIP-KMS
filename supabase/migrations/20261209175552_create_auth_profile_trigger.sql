drop trigger if exists kms_on_auth_user_created on auth.users;
create trigger kms_on_auth_user_created
    after insert on auth.users
    for each row execute procedure kms.create_profile_for_new_user();
