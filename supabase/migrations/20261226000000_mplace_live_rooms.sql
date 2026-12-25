-- MPlace Live standalone tables. Client roles cannot read or write room secrets.
create extension if not exists pgcrypto;
create table if not exists public.mplace_live_rooms (
 id uuid primary key default gen_random_uuid(),
 pin text not null unique check (pin ~ '^[0-9]{6}$'),
 host_token_hash text not null check (length(host_token_hash)=64),
 title text not null,
 game text not null check (game in ('quiz','closest','impostor')),
 pack jsonb not null check (jsonb_typeof(pack)='object'),
 status text not null default 'lobby' check (status in ('lobby','question','results','finished')),
 question_index integer not null default 0 check (question_index>=0),
 question_started_at timestamptz,
 impostor_id uuid,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+interval '4 hours')
);
create index if not exists mplace_live_rooms_expiration_idx on public.mplace_live_rooms (expires_at);
create table if not exists public.mplace_live_players (
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references public.mplace_live_rooms(id) on delete cascade,
 nickname text not null check (char_length(nickname) between 2 and 24),
 token_hash text not null unique check (length(token_hash)=64),
 score integer not null default 0 check (score>=0),
 joined_at timestamptz not null default now()
);
create unique index if not exists mplace_live_nickname_idx on public.mplace_live_players(room_id,lower(nickname));
create index if not exists mplace_live_players_room_idx on public.mplace_live_players(room_id);
create table if not exists public.mplace_live_answers (
 player_id uuid not null references public.mplace_live_players(id) on delete cascade,
 room_id uuid not null references public.mplace_live_rooms(id) on delete cascade,
 question_index integer not null check (question_index>=0),
 answer jsonb not null,
 points integer not null default 0 check (points between 0 and 1000),
 answered_at timestamptz not null default now(),
 primary key (player_id,question_index)
);
create index if not exists mplace_live_answers_room_idx on public.mplace_live_answers(room_id,question_index);
create table if not exists public.mplace_live_rate_limits (
 key text primary key,
 hits integer not null,
 window_start timestamptz not null default now()
);
alter table public.mplace_live_rooms enable row level security;
alter table public.mplace_live_players enable row level security;
alter table public.mplace_live_answers enable row level security;
alter table public.mplace_live_rate_limits enable row level security;
revoke all on public.mplace_live_rooms,public.mplace_live_players,public.mplace_live_answers,public.mplace_live_rate_limits from anon,authenticated;
grant all on public.mplace_live_rooms,public.mplace_live_players,public.mplace_live_answers,public.mplace_live_rate_limits to service_role;

create or replace function public.mplace_live_check_rate_limit(actor text, max_hits integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare current_hits integer;
begin
 if length(actor) <> 64 or max_hits < 1 or max_hits > 240 then return false; end if;
 insert into public.mplace_live_rate_limits(key,hits,window_start)
 values(actor,1,now())
 on conflict (key) do update set
 hits = case when public.mplace_live_rate_limits.window_start < now()-interval '1 minute' then 1 else public.mplace_live_rate_limits.hits+1 end,
 window_start = case when public.mplace_live_rate_limits.window_start < now()-interval '1 minute' then now() else public.mplace_live_rate_limits.window_start end
 returning hits into current_hits;
 return current_hits<=max_hits;
end;
$$;
revoke all on function public.mplace_live_check_rate_limit(text,integer) from public,anon,authenticated;
grant execute on function public.mplace_live_check_rate_limit(text,integer) to service_role;

create or replace function public.mplace_live_score_answer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
 r public.mplace_live_rooms%rowtype;
 q jsonb;
 valid_limit integer;
 elapsed numeric;
 choice integer;
 target numeric;
 guess numeric;
begin
 select * into r from public.mplace_live_rooms where id=new.room_id for share;
 if not found or r.status <> 'question' or r.expires_at<=now() or r.question_index<>new.question_index then
  raise exception 'This question is no longer accepting answers';
 end if;
 if r.game not in ('quiz','closest') then raise exception 'This game does not accept numerical submissions'; end if;
 if not exists (select 1 from public.mplace_live_players where id=new.player_id and room_id=new.room_id) then
  raise exception 'Invalid player';
 end if;
 q:=r.pack->'questions'->r.question_index;
 if q is null then raise exception 'Invalid question'; end if;
 valid_limit:=(q->>'timeLimit')::integer;
 elapsed:=extract(epoch from (now()-r.question_started_at));
 if elapsed < -1 or elapsed > valid_limit then raise exception 'Time is up'; end if;
 if jsonb_typeof(new.answer) <> 'number' then raise exception 'Expected a numeric answer'; end if;
 new.points:=0;
 if r.game='quiz' then
  choice:=(new.answer #>> '{}')::integer;
  if choice<0 or choice>3 then raise exception 'Invalid option'; end if;
  if choice=(q->>'correctIndex')::integer then
   new.points:=greatest(500,round(1000-500*greatest(0,elapsed)/greatest(valid_limit,1)))::integer;
  end if;
 else
  guess:=(new.answer #>> '{}')::numeric;
  target:=(q->>'answer')::numeric;
  if abs(guess)>1000000000000 then raise exception 'Guess out of range'; end if;
  new.points:=greatest(100,round(1000/(1+(abs(guess-target)/greatest(abs(target),1))/0.1)))::integer;
 end if;
 new.answered_at:=now();
 return new;
end;
$$;
drop trigger if exists mplace_live_score_on_answer on public.mplace_live_answers;
create trigger mplace_live_score_on_answer before insert on public.mplace_live_answers
for each row execute function public.mplace_live_score_answer();
create or replace function public.mplace_live_add_points() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 update public.mplace_live_players set score=score+new.points where id=new.player_id and room_id=new.room_id;
 return null;
end;
$$;
drop trigger if exists mplace_live_add_points_after on public.mplace_live_answers;
create trigger mplace_live_add_points_after after insert on public.mplace_live_answers
for each row execute function public.mplace_live_add_points();
revoke all on function public.mplace_live_score_answer() from public,anon,authenticated;
revoke all on function public.mplace_live_add_points() from public,anon,authenticated;
