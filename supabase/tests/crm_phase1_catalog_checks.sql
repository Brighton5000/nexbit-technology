-- Read-only catalog checks for CRM Phase 1.
-- Run only after the migration has been separately approved and applied.
-- This script performs no INSERT, UPDATE, DELETE, or schema changes.

do $$
declare
  tbl text;
  expected_tables text[] := array[
    'crm_organizations',
    'crm_contacts',
    'crm_leads',
    'crm_opportunities',
    'crm_activities',
    'crm_followups'
  ];
begin
  foreach tbl in array expected_tables loop
    if to_regclass(format('public.%I', tbl)) is null then
      raise exception 'Missing CRM table: %', tbl;
    end if;

    if not exists (
      select 1
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relname = tbl
        and c.relrowsecurity
    ) then
      raise exception 'RLS is not enabled on public.%', tbl;
    end if;

    if has_table_privilege('anon', format('public.%I', tbl), 'SELECT')
       or has_table_privilege('anon', format('public.%I', tbl), 'INSERT')
       or has_table_privilege('anon', format('public.%I', tbl), 'UPDATE')
       or has_table_privilege('anon', format('public.%I', tbl), 'DELETE') then
      raise exception 'Anonymous table privilege unexpectedly exists on public.%', tbl;
    end if;

    if not exists (
      select 1 from pg_policies p
      where p.schemaname = 'public'
        and p.tablename = tbl
        and p.roles @> array['authenticated']::name[]
        and coalesce(p.qual, '') ilike '%shamteally03@gmail.com%'
    ) then
      raise exception 'Expected admin policy not found on public.%', tbl;
    end if;
  end loop;

  if has_table_privilege('authenticated', 'public.crm_activities', 'UPDATE')
     or has_table_privilege('authenticated', 'public.crm_activities', 'DELETE')
     or has_table_privilege('authenticated', 'public.crm_activities', 'TRUNCATE')
     or has_table_privilege('authenticated', 'public.crm_activities', 'REFERENCES')
     or has_table_privilege('authenticated', 'public.crm_activities', 'TRIGGER') then
    raise exception 'CRM activity history must remain append-only for authenticated users';
  end if;

  if (select count(*) from pg_policies
      where schemaname = 'public' and left(tablename, 4) = 'crm_') <> 22
     or exists (
       select 1 from pg_policies
       where schemaname = 'public' and left(tablename, 4) = 'crm_'
         and cmd = 'ALL'
     ) then
    raise exception 'CRM must use explicit per-operation policies, not FOR ALL';
  end if;

  if exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'crm_activities'
      and cmd not in ('SELECT', 'INSERT')
  ) then
    raise exception 'CRM activities may only have SELECT and INSERT policies';
  end if;

  if has_table_privilege('authenticated', 'public.crm_organizations', 'TRUNCATE')
     or has_table_privilege('authenticated', 'public.crm_contacts', 'TRUNCATE')
     or has_table_privilege('authenticated', 'public.crm_leads', 'TRUNCATE')
     or has_table_privilege('authenticated', 'public.crm_opportunities', 'TRUNCATE')
     or has_table_privilege('authenticated', 'public.crm_followups', 'TRUNCATE') then
    raise exception 'Authenticated CRM users must not receive TRUNCATE privileges';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'crm_activities_opportunity_lead_fk'
      and contype = 'f'
      and conrelid = 'public.crm_activities'::regclass
  ) or not exists (
    select 1 from pg_constraint
    where conname = 'crm_followups_opportunity_lead_fk'
      and contype = 'f'
      and conrelid = 'public.crm_followups'::regclass
  ) then
    raise exception 'CRM lead/opportunity composite foreign keys are missing';
  end if;

  if not exists (
    select 1 from pg_indexes
    where schemaname = 'public'
      and indexname = 'crm_leads_source_request_uidx'
      and indexdef ilike '%unique%'
  ) then
    raise exception 'Unique source-request index is missing';
  end if;
end;
$$;

select
  p.tablename,
  p.policyname,
  p.cmd,
  p.roles,
  p.qual,
  p.with_check
from pg_policies p
where p.schemaname = 'public'
  and left(p.tablename, 4) = 'crm_'
order by p.tablename, p.policyname;
