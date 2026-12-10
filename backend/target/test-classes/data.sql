insert into learners (id, full_name, email, id_number, phone_number, date_of_birth, address, city, highest_qualification, employment_status, employer_name, emergency_contact_name, emergency_contact_phone, learnership_program, status)
values
    (1, 'Demo Learner One', 'learner.one@example.invalid', 'TEST-ID-001', 'TEST-PHONE', '2000-01-01', 'Test Address 1', 'Cape Town', 'National Diploma', 'Employed', 'Demo Employer', 'Demo Contact One', 'TEST-PHONE', 'Software Development', 'Approved'),
    (2, 'Demo Learner Two', 'learner.two@example.invalid', 'TEST-ID-002', 'TEST-PHONE', '2000-02-02', 'Test Address 2', 'Johannesburg', 'Certificate', 'Unemployed', '', 'Demo Contact Two', 'TEST-PHONE', 'Data Analytics', 'Pending'),
    (3, 'Demo Learner Three', 'learner.three@example.invalid', 'TEST-ID-003', 'TEST-PHONE', '2000-03-03', 'Test Address 3', 'Durban', 'Matric', 'Student', '', 'Demo Contact Three', 'TEST-PHONE', 'Project Management', 'Approved'),
    (4, 'Demo Learner Four', 'learner.four@example.invalid', 'TEST-ID-004', 'TEST-PHONE', '2000-04-04', 'Test Address 4', 'Pretoria', 'Higher Certificate', 'Employed', 'Demo Employer', 'Demo Contact Four', 'TEST-PHONE', 'Business Administration', 'Pending');

insert into approved_learners (learner_id)
values (1), (3);

insert into user_profiles (id, role, display_name)
values ('00000000-0000-0000-0000-000000000001', 'facilitator', 'Demo Facilitator');

insert into facilitators (id, user_id, full_name, email)
values (1, '00000000-0000-0000-0000-000000000001', 'Demo Facilitator', 'facilitator@example.invalid');

insert into facilitator_courses (facilitator_id, course_name)
values (1, 'Software Development');

insert into facilitator_tasks (id, facilitator_id, title, description, action, meta, status)
values
    (1, 1, 'Review learner submissions', 'Review submitted portfolios', 'Review queue', 'Assess evidence and assignments', 'Open'),
    (2, 1, 'Record today''s attendance', 'Software Development · 09:00', 'Take attendance', 'Confirm learner presence and absences', 'Open'),
    (3, 1, 'Schedule learner check-ins', '4 check-ins this week', 'Open calendar', 'Plan follow-up meetings', 'Open'),
    (4, 1, 'Manage learner support plans', 'Review support requests and record follow-ups', 'Open support plans', 'Document barriers and interventions', 'In progress'),
    (5, 1, 'Upload course materials', 'Share learning resources for learners to download', 'Manage materials', 'Publish learning packs and notes', 'Open'),
    (6, 1, 'Track learner progress', 'Compare activity completion and performance', 'View progress', 'Monitor milestones and attendance', 'Open'),
    (7, 1, 'Provide learner feedback', 'Give feedback on activities and workplace evidence', 'Give feedback', 'Capture coaching notes and direction', 'Open'),
    (8, 1, 'Escalate at-risk learners', 'Notify coordinators about barriers or missed milestones', 'Raise concern', 'Flag learners needing intervention', 'Open');

alter table learners alter column id restart with 5;
alter table facilitators alter column id restart with 2;
alter table facilitator_tasks alter column id restart with 9;
