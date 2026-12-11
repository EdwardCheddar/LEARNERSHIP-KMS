# Supabase data model

The migration in `migrations/20261208100000_initial_schema.sql` defines the
initial Supabase Auth, Postgres, and private Storage schema for KMS. It covers
learner applications and documents, facilitator assignments and tasks, cohorts,
course materials, learner activity/evidence, and attendance.

## Apply the schema

For a new Supabase project, open the SQL Editor in the Supabase dashboard and
run the migration SQL. Do not apply it to an existing project without reviewing
its existing tables and policies first.

New Supabase Auth users receive the `learner` role. Assign staff roles through a
trusted administrative process; never allow a browser client to update a
profile's `role`. The migration intentionally keeps the Storage buckets private
and enables row-level security on application tables.

To bootstrap the first Training Coordinator, create the user through Supabase
Auth, then promote that account from the Supabase SQL Editor:

```sql
update public.user_profiles
set role = 'training_coordinator'
where id = (select id from auth.users where email = 'coordinator@example.com');
```

The app's onboarding page can then provision facilitator Auth users and course
assignments. This action needs the backend-only service-role key.

## Current application status

The workspace had no existing database to copy. Its Spring APIs now use
Supabase Postgres for learners, cohorts, facilitators, and course-material
metadata. Learner documents and course materials use private Supabase Storage,
and workspace sign-in uses Supabase Auth. Existing local course-material
uploads and browser-local learner activity have not been imported. Browser data
can only be imported from the browser/device where it currently resides.

## Spring API connection

The backend uses a PostgreSQL connection from the Supabase dashboard's
**Connect** panel and validates Supabase access tokens against the project's
JWKS endpoint. Copy `backend/.env.example` values into the backend process
environment (do not commit a filled-in copy). Use the direct or session-pooler
JDBC connection details supplied by Supabase, with SSL enabled. Never put the
database password or a service-role key in frontend code.

The API transaction sets the validated user's claims and `authenticated` role
for that database transaction, so the migration's row-level security policies
remain in effect. The API therefore requires a valid Supabase access token.
The static pages use the project's publishable key and Supabase Auth. The
facilitator-onboarding API additionally needs `SUPABASE_SERVICE_ROLE_KEY` to
provision Auth users; it is read only by the backend and must never be placed
in a page or checked into source control.
For Render deployments, set this value in the service's Environment settings.
`render.yaml` declares it as a non-synced secret so the key remains outside the
repository.

Browser-local learner activity (evidence metadata, submissions, support
requests, session responses, and attendance) still needs an authenticated
API/import path.

Copy the safe defaults from `backend/.env.example` into the backend process
environment, then set the private database password and service-role key from
the Supabase dashboard. For a PowerShell session, use `$env:NAME = 'value'`
before starting the backend. Do not save those private values in the repository.
