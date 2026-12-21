-- Improve foreign-key lookup performance and cache the owner claim once per statement.
create index if not exists approval_requests_requested_by_employee_id_idx on public.approval_requests(requested_by_employee_id);
create index if not exists approval_requests_reviewed_by_idx on public.approval_requests(reviewed_by);
create index if not exists audit_logs_actor_employee_id_idx on public.audit_logs(actor_employee_id);
create index if not exists audit_logs_actor_user_id_idx on public.audit_logs(actor_user_id);
create index if not exists business_events_related_order_id_idx on public.business_events(related_order_id);
create index if not exists business_events_related_product_id_idx on public.business_events(related_product_id);
create index if not exists business_events_related_task_id_idx on public.business_events(related_task_id);
create index if not exists business_events_source_employee_id_idx on public.business_events(source_employee_id);
create index if not exists company_memory_created_by_employee_id_idx on public.company_memory(created_by_employee_id);
create index if not exists employee_messages_related_order_id_idx on public.employee_messages(related_order_id);
create index if not exists employee_messages_related_product_id_idx on public.employee_messages(related_product_id);
create index if not exists employee_messages_related_task_id_idx on public.employee_messages(related_task_id);
create index if not exists employee_messages_sender_employee_id_idx on public.employee_messages(sender_employee_id);
create index if not exists employee_tasks_created_by_employee_id_idx on public.employee_tasks(created_by_employee_id);
create index if not exists employee_tasks_related_order_id_idx on public.employee_tasks(related_order_id);
create index if not exists employee_tasks_related_product_id_idx on public.employee_tasks(related_product_id);
create index if not exists shipping_records_order_id_idx on public.shipping_records(order_id);

do $$
declare t text;
begin
 foreach t in array array['employee_profiles','employee_tasks','employee_messages','company_memory','business_events','daily_reports','weekly_reports','monthly_reports','products','orders','expenses','inventory','shipping_records','marketing_campaigns','approval_requests','audit_logs','system_settings'] loop
  if t='audit_logs' then
   execute format('drop policy owner_read_audit_logs on public.%I',t);
   execute format('create policy owner_read_audit_logs on public.%I for select to authenticated using (((select auth.jwt())->''app_metadata''->>''role'') = ''owner'')',t);
  else
   execute format('drop policy owner_manage_%I on public.%I',t,t);
   execute format('create policy owner_manage_%I on public.%I for all to authenticated using (((select auth.jwt())->''app_metadata''->>''role'') = ''owner'') with check (((select auth.jwt())->''app_metadata''->>''role'') = ''owner'')',t,t);
  end if;
 end loop;
end $$;
