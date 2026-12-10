-- One active family per person for now (#7): the app has no family switcher, and the current
-- family is looked up by user. Enforced here for every writer (create_family(), the join function
-- in #8, scripts), not only inside one function. Deactivated rows do not count, so a former member
-- can start or join another family. Dropping this index is how several families per person begins.

create unique index if not exists family_members_one_active_family_idx
  on public.family_members (user_id)
  where is_active;
