begin;

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null default '',
  code text not null,
  stamps integer not null default 0,
  flash_ready integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.members
  add column if not exists name text,
  add column if not exists phone text default '',
  add column if not exists code text,
  add column if not exists stamps integer default 0,
  add column if not exists flash_ready integer default 0,
  add column if not exists created_at timestamptz default now();
alter table public.members
  alter column phone set default '',
  alter column stamps set default 0,
  alter column flash_ready set default 0,
  alter column created_at set default now();

alter table public.members enable row level security;

do $$
declare
  constraint_name text;
  constraint_expression text;
begin
  for constraint_name, constraint_expression in
    select * from (values
      ('members_name_valid', 'name is not null and length(btrim(name)) between 1 and 60 and name ~ ''[[:alnum:]]'''),
      ('members_phone_valid', 'phone is not null and length(phone) <= 24 and phone ~ ''^\+?[0-9() .-]*$'' and (length(regexp_replace(phone, ''[^0-9]'', '''', ''g'')) = 0 or length(regexp_replace(phone, ''[^0-9]'', '''', ''g'')) between 7 and 15)'),
      ('members_code_valid', 'code is not null and code ~ ''^UI-[A-F0-9]{8}$'''),
      ('members_stamps_valid', 'stamps is not null and stamps between 0 and 3'),
      ('members_rewards_valid', 'flash_ready is not null and flash_ready between 0 and 1'),
      ('members_cycle_valid', 'stamps is not null and flash_ready is not null and ((stamps = 3 and flash_ready = 1) or (stamps < 3 and flash_ready = 0))')
    ) as checks(name, expression)
  loop
    if not exists (
      select 1 from pg_constraint
      where conname = constraint_name
        and conrelid = 'public.members'::regclass
    ) then
      execute format(
        'alter table public.members add constraint %I check (%s) not valid',
        constraint_name,
        constraint_expression
      );
    end if;
  end loop;
end $$;

create unique index if not exists members_code_unique_idx
  on public.members (code);
create unique index if not exists members_phone_unique_idx
  on public.members (regexp_replace(phone, '[^0-9]', '', 'g'))
  where regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g') <> '';

create table if not exists public.member_history (
  id uuid primary key default gen_random_uuid(),
  member_code text not null,
  member_name text not null,
  event_type text not null check (
    event_type in ('stamp_added', 'reward_generated', 'reward_redeemed')
  ),
  stamps_after integer not null,
  rewards_after integer not null,
  performed_by uuid not null,
  performed_by_email text not null,
  created_at timestamptz not null default now()
);

create index if not exists member_history_code_created_idx
  on public.member_history (member_code, created_at desc);

alter table public.member_history enable row level security;

do $$
declare
  policy_record record;
begin
  for policy_record in
    select tablename, policyname
    from pg_policies
    where schemaname = 'public' and tablename in ('members', 'member_history')
  loop
    execute format('drop policy %I on public.%I',
      policy_record.policyname, policy_record.tablename);
  end loop;
end $$;

revoke all on table public.members from public, anon, authenticated;
grant select, delete on table public.members to authenticated;
grant insert (name, phone, code) on table public.members to authenticated;
grant update (name, phone) on table public.members to authenticated;

create policy members_admin_select on public.members
  for select to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'damian1002cj@gmail.com');
create policy members_admin_insert on public.members
  for insert to authenticated
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'damian1002cj@gmail.com');
create policy members_admin_update on public.members
  for update to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'damian1002cj@gmail.com')
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'damian1002cj@gmail.com');
create policy members_admin_delete on public.members
  for delete to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'damian1002cj@gmail.com');

revoke all on table public.member_history from public, anon, authenticated;
grant select on table public.member_history to authenticated;
create policy member_history_admin_select on public.member_history
  for select to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'damian1002cj@gmail.com');

drop function if exists public.get_member_card(text);

create function public.get_member_card(p_code text)
returns table (name text, code text, stamps integer, rewards integer)
language plpgsql
security definer
set search_path = pg_catalog, public
stable
as $$
begin
  if p_code is null or p_code !~ '^UI-[A-F0-9]{8}$' then
    return;
  end if;

  return query
    select m.name, m.code, m.stamps, m.flash_ready
    from public.members as m
    where m.code = p_code
    limit 1;
end;
$$;

create or replace function public.create_member(p_name text, p_phone text default '')
returns setof public.members
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  new_code text;
  saved_member public.members%rowtype;
  clean_name text := btrim(coalesce(p_name, ''));
  clean_phone text := btrim(coalesce(p_phone, ''));
begin
  if lower(coalesce(auth.jwt() ->> 'email', '')) <> 'damian1002cj@gmail.com' then
    raise insufficient_privilege using message = 'Solo el administrador autorizado puede crear clientes.';
  end if;
  if length(clean_name) not between 1 and 60 or clean_name !~ '[[:alnum:]]' then
    raise invalid_parameter_value using message = 'El nombre debe tener entre 1 y 60 caracteres.';
  end if;
  if length(clean_phone) > 24 or clean_phone !~ '^\+?[0-9() .-]*$'
     or (length(regexp_replace(clean_phone, '[^0-9]', '', 'g')) <> 0
         and length(regexp_replace(clean_phone, '[^0-9]', '', 'g')) not between 7 and 15) then
    raise invalid_parameter_value using message = 'El teléfono debe contener entre 7 y 15 dígitos.';
  end if;
  if regexp_replace(clean_phone, '[^0-9]', '', 'g') <> ''
     and exists (
       select 1 from public.members as m
       where regexp_replace(coalesce(m.phone, ''), '[^0-9]', '', 'g')
         = regexp_replace(clean_phone, '[^0-9]', '', 'g')
     ) then
    raise unique_violation using message = 'Ese teléfono ya pertenece a un cliente.';
  end if;

  loop
    new_code := 'UI-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from public.members where code = new_code);
  end loop;

  insert into public.members (name, phone, code, stamps, flash_ready)
  values (clean_name, clean_phone, new_code, 0, 0)
  returning * into saved_member;
  return next saved_member;
end;
$$;

create or replace function public.add_member_stamp(p_code text)
returns table (code text, stamps integer, flash_ready integer)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  current_member public.members%rowtype;
  new_stamps integer;
  new_rewards integer;
  actor_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if actor_email <> 'damian1002cj@gmail.com' then
    raise insufficient_privilege using message = 'Solo el administrador autorizado puede registrar sellos.';
  end if;
  if p_code is null or p_code !~ '^UI-[A-F0-9]{8}$' then
    raise invalid_parameter_value using message = 'El código del cliente no es válido.';
  end if;

  select m.* into current_member
  from public.members as m
  where m.code = p_code
  for update;
  if not found then
    raise no_data_found using message = 'No se encontró el cliente.';
  end if;
  if coalesce(current_member.stamps, 0) >= 3 then
    raise check_violation using message = 'El ciclo está completo; entrega la recompensa antes de registrar más sellos.';
  end if;

  new_stamps := coalesce(current_member.stamps, 0) + 1;
  new_rewards := coalesce(current_member.flash_ready, 0);
  if new_stamps = 3 then
    new_rewards := new_rewards + 1;
  end if;

  update public.members as m
    set stamps = new_stamps, flash_ready = new_rewards
    where m.code = p_code;

  insert into public.member_history
    (member_code, member_name, event_type, stamps_after, rewards_after, performed_by, performed_by_email)
  values
    (current_member.code, current_member.name, 'stamp_added', new_stamps, new_rewards, auth.uid(), actor_email);

  if new_stamps = 3 then
    insert into public.member_history
      (member_code, member_name, event_type, stamps_after, rewards_after, performed_by, performed_by_email)
    values
      (current_member.code, current_member.name, 'reward_generated', new_stamps, new_rewards, auth.uid(), actor_email);
  end if;

  return query select p_code, new_stamps, new_rewards;
end;
$$;

create or replace function public.redeem_member_reward(p_code text)
returns table (code text, stamps integer, flash_ready integer)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  current_member public.members%rowtype;
  new_rewards integer;
  actor_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if actor_email <> 'damian1002cj@gmail.com' then
    raise insufficient_privilege using message = 'Solo el administrador autorizado puede entregar recompensas.';
  end if;
  if p_code is null or p_code !~ '^UI-[A-F0-9]{8}$' then
    raise invalid_parameter_value using message = 'El código del cliente no es válido.';
  end if;

  select m.* into current_member
  from public.members as m
  where m.code = p_code
  for update;
  if not found then
    raise no_data_found using message = 'No se encontró el cliente.';
  end if;
  if coalesce(current_member.flash_ready, 0) < 1 then
    raise check_violation using message = 'El cliente no tiene recompensas pendientes.';
  end if;
  if coalesce(current_member.stamps, 0) <> 3 then
    raise check_violation using message = 'Los sellos no corresponden a un ciclo completo.';
  end if;

  new_rewards := current_member.flash_ready - 1;
  update public.members as m
    set stamps = 0, flash_ready = new_rewards
    where m.code = p_code;

  insert into public.member_history
    (member_code, member_name, event_type, stamps_after, rewards_after, performed_by, performed_by_email)
  values
    (current_member.code, current_member.name, 'reward_redeemed', 0, new_rewards, auth.uid(), actor_email);

  return query select p_code, 0, new_rewards;
end;
$$;

revoke all on function public.get_member_card(text) from public, anon, authenticated;
grant execute on function public.get_member_card(text) to anon, authenticated;

revoke all on function public.create_member(text, text) from public, anon, authenticated;
grant execute on function public.create_member(text, text) to authenticated;
revoke all on function public.add_member_stamp(text) from public, anon, authenticated;
grant execute on function public.add_member_stamp(text) to authenticated;
revoke all on function public.redeem_member_reward(text) from public, anon, authenticated;
grant execute on function public.redeem_member_reward(text) to authenticated;

notify pgrst, 'reload schema';
commit;
