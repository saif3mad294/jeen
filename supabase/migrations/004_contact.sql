update homepage_sections set name='Collection' where name='The rail';
create table contact_messages(id uuid primary key default gen_random_uuid(), name text not null,email text not null,message text not null,created_at timestamptz default now());
alter table contact_messages enable row level security;
revoke all on contact_messages from anon,authenticated;
grant insert on contact_messages to service_role;
grant select on contact_messages to authenticated;
create policy owner_inbox on contact_messages for select to authenticated using(is_owner());
