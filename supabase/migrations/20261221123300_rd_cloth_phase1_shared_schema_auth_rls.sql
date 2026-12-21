create extension if not exists pgcrypto;

create table public.employee_profiles (
 id uuid primary key default gen_random_uuid(), slug text not null unique, name text not null, department text not null, title text not null,
 responsibilities jsonb not null default '[]'::jsonb, status text not null default 'offline' check(status in ('active','working','waiting_for_data','needs_approval','completed','error','offline')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.products (
 id uuid primary key default gen_random_uuid(), sku text unique, name text not null, description text not null default '', design_name text, category text,
 status text not null default 'draft' check(status in ('draft','active','paused','discontinued')), metadata jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.orders (
 id uuid primary key default gen_random_uuid(), external_source text, external_order_id text, order_status text not null default 'pending',
 payment_status text not null default 'unknown', currency text not null default 'INR', revenue_amount numeric(12,2), customer_ref text,
 source_payload jsonb not null default '{}'::jsonb, ordered_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(external_source, external_order_id)
);
create table public.employee_tasks (
 id uuid primary key default gen_random_uuid(), employee_id uuid references public.employee_profiles(id), created_by_employee_id uuid references public.employee_profiles(id),
 title text not null, description text not null default '', priority text not null default 'medium' check(priority in ('critical','high','medium','low')),
 status text not null default 'pending' check(status in ('pending','in_progress','waiting_for_data','needs_approval','completed','failed','cancelled')),
 due_at timestamptz, related_order_id uuid references public.orders(id), related_product_id uuid references public.products(id),
 source_refs jsonb not null default '[]'::jsonb, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.employee_messages (
 id uuid primary key default gen_random_uuid(), sender_employee_id uuid references public.employee_profiles(id), receiver_employee_id uuid references public.employee_profiles(id),
 related_task_id uuid references public.employee_tasks(id), related_order_id uuid references public.orders(id), related_product_id uuid references public.products(id),
 message text not null, priority text not null default 'medium' check(priority in ('critical','high','medium','low')),
 status text not null default 'sent' check(status in ('queued','sent','read','answered','escalated','failed')),
 source_refs jsonb not null default '[]'::jsonb, created_at timestamptz not null default now(),
 constraint message_has_distinct_participants check(sender_employee_id is null or receiver_employee_id is null or sender_employee_id <> receiver_employee_id)
);
create table public.company_memory (
 id uuid primary key default gen_random_uuid(), category text not null, title text not null, content jsonb not null, source_refs jsonb not null default '[]'::jsonb,
 confidence numeric(4,3) check(confidence between 0 and 1), created_by_employee_id uuid references public.employee_profiles(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.business_events (
 id uuid primary key default gen_random_uuid(), event_type text not null, priority text not null default 'medium' check(priority in ('critical','high','medium','low')),
 source_employee_id uuid references public.employee_profiles(id), related_task_id uuid references public.employee_tasks(id), related_order_id uuid references public.orders(id),
 related_product_id uuid references public.products(id), payload jsonb not null default '{}'::jsonb, source_refs jsonb not null default '[]'::jsonb, deduplication_key text unique,
 status text not null default 'pending' check(status in ('pending','processing','delivered','failed','dismissed')), attempts integer not null default 0 check(attempts >= 0),
 available_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create table public.daily_reports (
 id uuid primary key default gen_random_uuid(), employee_id uuid not null references public.employee_profiles(id), report_date date not null, report jsonb not null,
 status text not null default 'draft' check(status in ('draft','submitted','reviewed','error')), created_at timestamptz not null default now(), unique(employee_id,report_date)
);
create table public.weekly_reports (
 id uuid primary key default gen_random_uuid(), employee_id uuid not null references public.employee_profiles(id), week_start date not null, report jsonb not null,
 status text not null default 'draft' check(status in ('draft','submitted','reviewed','error')), created_at timestamptz not null default now(), unique(employee_id,week_start)
);
create table public.monthly_reports (
 id uuid primary key default gen_random_uuid(), employee_id uuid not null references public.employee_profiles(id), report_month date not null, report jsonb not null,
 status text not null default 'draft' check(status in ('draft','submitted','reviewed','error')), created_at timestamptz not null default now(), unique(employee_id,report_month)
);
create table public.expenses (
 id uuid primary key default gen_random_uuid(), category text not null, description text not null, amount numeric(12,2) not null check(amount >= 0),
 currency text not null default 'INR', incurred_at date not null, verified boolean not null default false, source_ref text, metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create table public.inventory (
 id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id), variant_sku text, size text, color text,
 available_quantity integer not null default 0 check(available_quantity >= 0), reserved_quantity integer not null default 0 check(reserved_quantity >= 0),
 reorder_threshold integer not null default 0 check(reorder_threshold >= 0), supplier_status text not null default 'unknown', source_ref text, updated_at timestamptz not null default now(),
 unique(product_id,variant_sku)
);
create table public.shipping_records (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id), provider text, fulfillment_status text not null default 'unknown',
 tracking_number text, shipped_at timestamptz, delivered_at timestamptz, last_verified_at timestamptz, source_payload jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.marketing_campaigns (
 id uuid primary key default gen_random_uuid(), name text not null, platform text, status text not null default 'draft' check(status in ('draft','running','completed','paused')),
 spend_amount numeric(12,2) check(spend_amount >= 0), currency text not null default 'INR', metrics jsonb not null default '{}'::jsonb, source_refs jsonb not null default '[]'::jsonb,
 starts_at timestamptz, ends_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.approval_requests (
 id uuid primary key default gen_random_uuid(), action_type text not null check(action_type in ('ad_spend','publish_content','change_price','supplier_action','refund','payment','delete_record','other')),
 requested_by_employee_id uuid references public.employee_profiles(id), summary text not null, details jsonb not null default '{}'::jsonb,
 status text not null default 'pending' check(status in ('pending','approved','rejected','cancelled','expired')), reviewed_by uuid references auth.users(id), reviewed_at timestamptz, created_at timestamptz not null default now()
);
create table public.audit_logs (
 id uuid primary key default gen_random_uuid(), actor_user_id uuid references auth.users(id), actor_employee_id uuid references public.employee_profiles(id),
 action text not null, entity_type text not null, entity_id uuid, details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create table public.system_settings (
 key text primary key, value jsonb not null, description text not null default '', updated_at timestamptz not null default now()
);

create index employee_tasks_employee_status_idx on public.employee_tasks(employee_id,status,created_at desc);
create index employee_messages_receiver_created_idx on public.employee_messages(receiver_employee_id,created_at desc);
create index business_events_status_available_idx on public.business_events(status,available_at);
create index company_memory_category_updated_idx on public.company_memory(category,updated_at desc);
create index orders_ordered_at_idx on public.orders(ordered_at desc);
create index shipping_records_status_idx on public.shipping_records(fulfillment_status,updated_at desc);
create index approval_requests_status_created_idx on public.approval_requests(status,created_at desc);

insert into public.employee_profiles(slug,name,department,title,responsibilities) values
('rd-head','RD HEAD','Executive','Chief AI Business Officer','["coordinate departments","review reports","combine verified findings","assign tasks","escalate important issues","prepare owner reports"]'),
('rd-marketing','RD Marketing','Marketing','Marketing Specialist','["Instagram and Facebook marketing","campaign and audience analysis","organic growth","paid advertising analysis","budget monitoring","competitor research"]'),
('rd-creative','RD Creative','Content Creation','Creative Content Specialist','["Reels and Shorts concepts","scripts and captions","Hindi voiceovers","English on-screen text","product photography prompts","content performance analysis"]'),
('rd-operations','RD Operations','Operations','Operations Coordinator','["monitor daily operations","track pending work","identify delays","coordinate departments","prepare operations reports"]'),
('rd-sales','RD Sales','Sales Management','Sales Analyst','["track orders and sales","analyze trends","identify best sellers","monitor cancellations and returns","report sales opportunities"]'),
('rd-finance','RD Finance','Financial Management','Finance Analyst','["track payments and expenses","calculate verified profit and margins","track refunds","monitor marketing and packaging costs","prepare financial reports"]'),
('rd-inventory','RD Inventory','Inventory Management','Inventory Specialist','["monitor variants and stock","track reservations","monitor supplier availability","identify low and unavailable stock","track inventory movement"]'),
('rd-shipping','RD Shipping','Shipping and Fulfillment','Fulfillment Specialist','["sync verified Shopify and Qikink data when connected","track production and shipping","report verified tracking and delivery status","identify delays and returns"]'),
('rd-pricing','RD Pricing','Pricing and Competitor Intelligence','Pricing Analyst','["research competitor prices","compare positioning and shipping","calculate margins from verified costs","recommend prices without changing them"]'),
('rd-packaging','RD Packaging','Packaging and Brand Experience','Packaging Specialist','["track packaging stock and expenses","compare suppliers and quality","calculate packaging cost per order","maintain Black Gold and Cream brand guidance"]'),
('rd-customer-care','RD Customer Care','Customer Support','Customer Care Specialist','["handle customer queries","share verified order information","track return and refund requests","summarize feedback and complaints"]'),
('rd-analytics','RD Analytics','Business Intelligence','Business Analyst','["compare daily weekly and monthly results","analyze product and design performance","analyze profit trends","prepare evidence-based recommendations"]'),
('rd-growth','RD Growth','Business Growth and Strategy','Growth Strategist','["research clothing categories and market trends","identify expansion opportunities","recommend channels and improvements using evidence"]')
on conflict(slug) do nothing;

do $$
declare t text;
begin
 foreach t in array array['employee_profiles','employee_tasks','employee_messages','company_memory','business_events','daily_reports','weekly_reports','monthly_reports','products','orders','expenses','inventory','shipping_records','marketing_campaigns','approval_requests','audit_logs','system_settings'] loop
  execute format('alter table public.%I enable row level security',t);
  if t='audit_logs' then
   execute format('create policy owner_read_audit_logs on public.%I for select to authenticated using ((select auth.jwt()->''app_metadata''->>''role'') = ''owner'')',t);
  else
   execute format('create policy owner_manage_%I on public.%I for all to authenticated using ((select auth.jwt()->''app_metadata''->>''role'') = ''owner'') with check ((select auth.jwt()->''app_metadata''->>''role'') = ''owner'')',t,t);
  end if;
  execute format('revoke all on public.%I from anon',t);
  if t='audit_logs' then execute format('grant select on public.%I to authenticated',t);
  else execute format('grant select,insert,update,delete on public.%I to authenticated',t); end if;
  execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;
grant usage,select on all sequences in schema public to service_role;
