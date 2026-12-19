-- Which notifications were already sent (#55), so each one goes out once however often the app
-- asks. `kind` names the notification type (new types widen the check), `subject_id` the record it
-- is about (for new_expense: the expense). Only the sending Edge Function (service role) uses it.

create table if not exists public.sent_notifications (
  kind text not null constraint sent_notifications_kind_known check (kind in ('new_expense')),
  subject_id uuid not null,
  sent_at timestamptz not null default now(),
  primary key (kind, subject_id)
);

comment on table public.sent_notifications is
  'One row per notification already sent (type + record), so it is never sent twice. Service role only.';

-- RLS on with no policy: the API roles see nothing; the service role bypasses RLS.
alter table public.sent_notifications enable row level security;

grant select, insert on public.sent_notifications to service_role;
