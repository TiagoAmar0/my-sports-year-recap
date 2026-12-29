-- Only shown, a few letters at a time, to tell apart people in a team with the same first name.
alter table users add column surname text not null default '';
