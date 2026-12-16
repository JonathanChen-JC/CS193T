-- ============================================================================
-- Stanford CS193T Thinking with AI — Study Workbench
-- Supabase Multi-User Schema, Strict RLS Isolation & Server-Side Invite Gate
-- ============================================================================
-- Run this script once in your Supabase Dashboard -> SQL Editor.
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

-- 1. Invite Codes (Never readable by clients; only accessed via SECURITY DEFINER RPC)
create table if not exists public.invite_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text unique not null,
  label text default '',
  max_uses int not null default 10 check (max_uses > 0),
  used_count int not null default 0 check (used_count >= 0),
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.invite_codes enable row level security;
-- Intentionally NO RLS policies on invite_codes: anon/authenticated clients cannot SELECT/INSERT/UPDATE/DELETE.

-- 2. User Profiles
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text default '',
  invite_verified boolean not null default false,
  invite_code_id uuid references public.invite_codes(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_profiles enable row level security;

-- Prevent clients from directly spoofing invite_verified or invite_code_id
create or replace function public.guard_user_profile_invite_fields()
returns trigger
language plpgsql
as $$
begin
  if current_setting('app.allow_invite_verify', true) = 'true'
     or current_user in ('postgres', 'supabase_admin', 'service_role') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.invite_verified := false;
    new.invite_code_id := null;
  elsif tg_op = 'UPDATE' then
    if new.invite_verified is distinct from old.invite_verified
       or new.invite_code_id is distinct from old.invite_code_id then
      raise exception 'invite_verified can only be modified by redeem_invite_code()';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_user_profile_invite on public.user_profiles;
create trigger trg_guard_user_profile_invite
  before insert or update on public.user_profiles
  for each row execute function public.guard_user_profile_invite_fields();

-- Helper to verify active invite status in RLS policies
create or replace function public.is_verified_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_profiles
    where user_id = auth.uid()
      and invite_verified = true
  );
$$;

-- User profile policies (user can only view/create/update their own profile)
create policy "Users can view own profile"
  on public.user_profiles for select
  using (auth.uid() = user_id);

create policy "Users can insert own profile"
  on public.user_profiles for insert
  with check (auth.uid() = user_id);

create policy "Users can update own profile"
  on public.user_profiles for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. Lecture Progress
create table if not exists public.lecture_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  lecture_slug text not null,
  brief_read boolean not null default false,
  sections_read jsonb not null default '[]'::jsonb,
  watched_chapters jsonb not null default '[]'::jsonb,
  video_completed boolean not null default false,
  last_reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, lecture_slug)
);

alter table public.lecture_progress enable row level security;

create policy "Verified users manage own lecture_progress"
  on public.lecture_progress for all
  using (auth.uid() = user_id and public.is_verified_user())
  with check (auth.uid() = user_id and public.is_verified_user());

-- 4. Quiz Attempts (L1 Concept Discrimination + Spaced Repetition)
create table if not exists public.quiz_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  lecture_slug text not null,
  question_id text not null,
  selected_index int not null,
  is_correct boolean not null,
  attempts_count int not null default 1,
  next_review_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, lecture_slug, question_id)
);

alter table public.quiz_attempts enable row level security;

create policy "Verified users manage own quiz_attempts"
  on public.quiz_attempts for all
  using (auth.uid() = user_id and public.is_verified_user())
  with check (auth.uid() = user_id and public.is_verified_user());

-- 5. Reflections (Study Notes)
create table if not exists public.reflections (
  user_id uuid not null references auth.users(id) on delete cascade,
  lecture_slug text not null,
  old_habit text not null default '',
  new_framework text not null default '',
  no_delegation_boundary text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, lecture_slug)
);

alter table public.reflections enable row level security;

create policy "Verified users manage own reflections"
  on public.reflections for all
  using (auth.uid() = user_id and public.is_verified_user())
  with check (auth.uid() = user_id and public.is_verified_user());

-- 6. Assignment Submissions (L3 Engineering Transfer Evidence)
create table if not exists public.assignment_submissions (
  user_id uuid not null references auth.users(id) on delete cascade,
  assignment_id text not null,
  official_checks jsonb not null default '[]'::jsonb,
  upgrade_checks jsonb not null default '[]'::jsonb,
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'checked_only', 'verified_transfer')),
  project_name text not null default '',
  artifact_url text not null default '',
  artifact_snippet text not null default '',
  measurable_impact text not null default '',
  notes text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, assignment_id)
);

alter table public.assignment_submissions enable row level security;

create policy "Verified users manage own assignment_submissions"
  on public.assignment_submissions for all
  using (auth.uid() = user_id and public.is_verified_user())
  with check (auth.uid() = user_id and public.is_verified_user());

-- 7. Server-Side Invite Code Redemption RPC
create or replace function public.redeem_invite_code(raw_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_clean text := trim(coalesce(raw_code, ''));
  v_hash text;
  v_invite public.invite_codes%rowtype;
  v_already boolean;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', '请先完成邮箱登录后再验证邀请码。');
  end if;

  select invite_verified into v_already
  from public.user_profiles
  where user_id = v_uid;

  if v_already is true then
    return jsonb_build_object('ok', true, 'already_verified', true);
  end if;

  if length(v_clean) < 4 then
    return jsonb_build_object('ok', false, 'error', '邀请码格式不正确。');
  end if;

  v_hash := encode(extensions.digest(v_clean, 'sha256'), 'hex');

  select * into v_invite
  from public.invite_codes
  where code_hash = v_hash
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', '邀请码无效，请向管理员确认。');
  end if;

  if not v_invite.is_active then
    return jsonb_build_object('ok', false, 'error', '该邀请码已停用。');
  end if;

  if v_invite.expires_at is not null and v_invite.expires_at < now() then
    return jsonb_build_object('ok', false, 'error', '该邀请码已过期。');
  end if;

  if v_invite.used_count >= v_invite.max_uses then
    return jsonb_build_object('ok', false, 'error', '该邀请码使用次数已达上限。');
  end if;

  update public.invite_codes
  set used_count = used_count + 1
  where id = v_invite.id;

  perform set_config('app.allow_invite_verify', 'true', true);

  insert into public.user_profiles (user_id, invite_verified, invite_code_id, updated_at)
  values (v_uid, true, v_invite.id, now())
  on conflict (user_id) do update
  set invite_verified = true,
      invite_code_id = v_invite.id,
      updated_at = now();

  return jsonb_build_object('ok', true, 'label', v_invite.label);
end;
$$;

revoke all on function public.redeem_invite_code(text) from public;
grant execute on function public.redeem_invite_code(text) to authenticated;

-- 8. Lightweight Read-Only Heartbeat RPC for GitHub Actions anti-pause check
create or replace function public.health_ping()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('status', 'ok', 'ts', now());
$$;

revoke all on function public.health_ping() from public;
grant execute on function public.health_ping() to anon, authenticated;

-- ============================================================================
-- HOW TO CREATE AN INVITE CODE FOR YOUR FRIENDS (Run in Supabase SQL Editor):
-- Replace 'CS193T-FRIEND-2026' with your own secret invite code!
-- ============================================================================
-- insert into public.invite_codes (code_hash, label, max_uses)
-- values (
--   encode(extensions.digest('CS193T-FRIEND-2026', 'sha256'), 'hex'),
--   'Default Friends Cohort',
--   20
-- );
