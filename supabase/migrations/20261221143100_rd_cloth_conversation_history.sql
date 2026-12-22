-- Persist owner conversations and department exchanges in the existing message log.
alter table public.employee_messages
 add column if not exists conversation_id uuid,
 add column if not exists message_kind text not null default 'department',
 add column if not exists metadata jsonb not null default '{}'::jsonb;
create index if not exists employee_messages_conversation_created_idx
 on public.employee_messages(conversation_id, created_at, id);
