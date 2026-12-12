-- RECONNECT AI — Supabase schema. Run in the Supabase SQL editor.
-- The backend talks to these tables with the service role key, so RLS is enabled with no public policies.

create table if not exists users (
  id uuid primary key,
  role text not null default 'patient' check (role in ('patient','doctor')),
  doctor_id uuid references users(id) on delete set null,   -- patients: the doctor who created the account
  assigned_level int not null default 1 check (assigned_level between 1 and 3),  -- set by the doctor
  email text unique not null,
  password_hash text not null,
  display_name text not null,
  interests text[] not null default '{}',
  language text not null default 'en',
  availability text not null default 'evenings',
  comm_prefs text[] not null default '{text}',
  xp int not null default 0,
  level int not null default 1 check (level between 1 and 3),
  streak int not null default 0,
  last_active_date date,
  onboarding jsonb not null default '{}',   -- clinical data entered by the doctor (private)
  created_at timestamptz not null default now()
);
create index if not exists users_level_idx on users(level);
create index if not exists users_doctor_idx on users(doctor_id);

-- If you created the table with an earlier version of this file:
alter table users add column if not exists role text not null default 'patient';
alter table users add column if not exists doctor_id uuid references users(id) on delete set null;
alter table users add column if not exists assigned_level int not null default 1;
alter table users add column if not exists city text;
alter table users add column if not exists country text;

create table if not exists challenge_completions (
  id uuid primary key,
  user_id uuid not null references users(id) on delete cascade,
  challenge_id text not null,
  date date not null,
  xp int not null,
  created_at timestamptz not null default now(),
  unique (user_id, challenge_id, date)
);

-- photo proof: a challenge is validated (and XP granted) when the patient sends a photo
alter table challenge_completions add column if not exists status text not null default 'completed';
alter table challenge_completions add column if not exists proof_id uuid;

create table if not exists challenge_proofs (
  id uuid primary key,
  user_id uuid not null references users(id) on delete cascade,
  challenge_id text not null,
  completion_id uuid not null references challenge_completions(id) on delete cascade,
  date date not null,
  image text not null,              -- data URL (JPEG compressed in the browser, < 1 MB)
  note text,
  status text not null default 'submitted' check (status in ('submitted','rejected')),
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists challenge_proofs_user_idx on challenge_proofs(user_id, created_at);

create table if not exists user_badges (
  id uuid primary key,
  user_id uuid not null references users(id) on delete cascade,
  badge_id text not null,
  created_at timestamptz not null default now(),
  unique (user_id, badge_id)
);

create table if not exists practice_sessions (
  id uuid primary key,
  user_id uuid not null references users(id) on delete cascade,
  kind text not null check (kind in ('chat','meeting')),
  scenario text not null,
  transcript jsonb not null default '[]',
  feedback jsonb,
  avg_stress real,
  created_at timestamptz not null default now()
);

create table if not exists stress_sessions (
  id uuid primary key,
  user_id uuid not null references users(id) on delete cascade,
  practice_session_id uuid references practice_sessions(id) on delete set null,
  scenario text not null,
  baseline jsonb not null,
  timeline jsonb not null default '[]',
  avg_score real not null,
  peak_score real not null,
  alerts int not null default 0,
  created_at timestamptz not null default now()
);

-- posture / voice coach (0-100, higher = better); avg_score = overall composure
alter table stress_sessions add column if not exists avg_posture real;
alter table stress_sessions add column if not exists avg_voice real;

create table if not exists matches (
  id uuid primary key,
  user_a uuid not null references users(id) on delete cascade,
  user_b uuid not null references users(id) on delete cascade,
  status text not null check (status in ('pending','accepted','declined')),
  score real not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists messages (
  id uuid primary key,
  room text not null,              -- 'community:<roomId>' or 'dm:<matchId>'
  user_id uuid not null references users(id) on delete cascade,
  display_name text not null,
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists messages_room_idx on messages(room, created_at);

-- Level 3: community events (group activities) and their participants
create table if not exists events (
  id uuid primary key,
  host_id uuid not null references users(id) on delete cascade,
  host_name text not null,
  title text not null,
  description text not null default '',
  interest text,
  starts_at timestamptz not null,
  mode text not null check (mode in ('online','in_person')),
  location text,
  capacity int not null default 8 check (capacity between 2 and 50),
  source jsonb,                     -- outing suggestion it was created from (movie / event / idea)
  created_at timestamptz not null default now()
);
create index if not exists events_starts_idx on events(starts_at);

create table if not exists event_participants (
  event_id uuid not null references events(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

-- Real-world outings the patient checked in (cinema, events, activities)
create table if not exists outings (
  id uuid primary key,
  user_id uuid not null references users(id) on delete cascade,
  kind text not null check (kind in ('movie','event','idea','community_event')),
  title text not null,
  ref text,
  with_whom text not null default 'alone' check (with_whom in ('alone','match','group')),
  comfort int check (comfort between 1 and 5),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists outings_user_idx on outings(user_id, created_at);

alter table users enable row level security;
alter table challenge_completions enable row level security;
alter table user_badges enable row level security;
alter table practice_sessions enable row level security;
alter table stress_sessions enable row level security;
alter table matches enable row level security;
alter table messages enable row level security;
alter table events enable row level security;
alter table event_participants enable row level security;
alter table outings enable row level security;
alter table challenge_proofs enable row level security;
