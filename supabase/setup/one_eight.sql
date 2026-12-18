-- 新しいチームのセットアップ(ONE EIGHT)。supabase/migrations をまとめたもの。空のプロジェクトで1回だけ実行する
begin;

-- ===== 20261013000000_schema.sql =====
-- ファンキーズ打撃成績: テーブル定義
-- 保存するのは「誰が・どの試合で・何打席目に・どんな結果だったか」だけ。
-- 累計や率は持たず、アプリ側の計算関数 (src/lib/stats) で毎回求める。

-- 選手
create table public.players (
  id         uuid primary key default gen_random_uuid(),
  full_name  text not null check (length(trim(full_name)) > 0),
  kind       text not null check (kind in ('regular', 'guest')),
  joined_on  date,
  left_on    date,
  created_at timestamptz not null default now(),
  -- 正規メンバーは加入日が必須(選手の試合数の計算に使う)
  constraint players_regular_joined_on check (kind = 'guest' or joined_on is not null),
  constraint players_left_after_joined check (left_on is null or joined_on is null or left_on >= joined_on)
);

-- シーズン別背番号
-- 前シーズンからの引き継ぎは「そのシーズン以前で最新の行」を表示することで実現し、行のコピーはしない
create table public.season_numbers (
  season    int  not null check (season between 2000 and 2100),
  player_id uuid not null references public.players (id) on delete cascade,
  number    text not null check (number ~ '^[0-9]{1,3}$'), -- "0" と "00" を区別するため文字列
  primary key (season, player_id),
  unique (season, number)
);

-- 試合
create table public.games (
  id             uuid primary key default gen_random_uuid(),
  game_date      date not null,
  season         int generated always as (extract(year from game_date)::int) stored,
  opponent       text,
  team_score     int check (team_score >= 0),
  opponent_score int check (opponent_score >= 0),
  result         text not null check (result in ('win', 'lose', 'draw')),
  memo           text,
  created_at     timestamptz not null default now()
);
create index games_season_date_idx on public.games (season, game_date desc);

-- 参加者
-- 選手の削除は、試合の記録があると止める(辞めた選手は退団日で扱う)
create table public.game_participants (
  game_id            uuid not null references public.games (id) on delete cascade,
  player_id          uuid not null references public.players (id) on delete restrict,
  batting_order      int check (batting_order between 1 and 30),
  extra_stolen_bases int not null default 0 check (extra_stolen_bases between 0 and 3), -- 打席外の盗塁(代走など)
  primary key (game_id, player_id)
);
create index game_participants_player_idx on public.game_participants (player_id);

-- 打席
-- 参加者を外すと、その選手の打席も連動して消える
create table public.plate_appearances (
  id           uuid primary key default gen_random_uuid(),
  game_id      uuid not null,
  player_id    uuid not null,
  seq          int  not null check (seq >= 1),
  result       text not null check (result in (
                 'single', 'double', 'triple', 'home_run',
                 'walk', 'hbp', 'sac_fly', 'sac_bunt', 'out')),
  rbi          int  not null default 0 check (rbi between 0 and 4),
  stolen_bases int  not null default 0 check (stolen_bases between 0 and 3),
  unique (game_id, player_id, seq),
  foreign key (game_id, player_id)
    references public.game_participants (game_id, player_id) on delete cascade
);
create index plate_appearances_player_idx on public.plate_appearances (player_id);

-- 選手の初期値(2026年の移行用。打数・安打・塁打数は持たず計算で出す)
create table public.season_baselines (
  season       int  not null check (season between 2000 and 2100),
  player_id    uuid not null references public.players (id) on delete cascade,
  games        int  not null default 0 check (games >= 0),
  attendance   int  not null default 0 check (attendance >= 0),
  pa           int  not null default 0 check (pa >= 0),
  singles      int  not null default 0 check (singles >= 0),
  doubles      int  not null default 0 check (doubles >= 0),
  triples      int  not null default 0 check (triples >= 0),
  home_runs    int  not null default 0 check (home_runs >= 0),
  walks        int  not null default 0 check (walks >= 0),
  hbp          int  not null default 0 check (hbp >= 0),
  sac_flies    int  not null default 0 check (sac_flies >= 0),
  sac_bunts    int  not null default 0 check (sac_bunts >= 0),
  rbi          int  not null default 0 check (rbi >= 0),
  stolen_bases int  not null default 0 check (stolen_bases >= 0),
  primary key (season, player_id)
);

-- チームの初期値(移行用。as_of は初期値の時点)
create table public.team_season_baselines (
  season int  primary key check (season between 2000 and 2100),
  games  int  not null check (games >= 0),
  wins   int  not null check (wins >= 0),
  losses int  not null check (losses >= 0),
  draws  int  not null default 0 check (draws >= 0),
  as_of  date not null
);

-- 編集者(Supabase Auth のユーザーと紐づけ。追加・削除はダッシュボードから直接行う)
create table public.editors (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
);

-- ===== 20261013000100_rls.sql =====
-- ファンキーズ打撃成績: 権限 (RLS)
-- 読み取りは誰でも(ログイン不要)、書き込みは editors に登録されたユーザーだけ。
-- editors 自体は、ログインした本人が自分の行を読めるだけにする(編集者の一覧を外に出さない)。

create function public.is_editor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.editors where user_id = (select auth.uid()))
$$;

revoke execute on function public.is_editor() from public;
grant execute on function public.is_editor() to anon, authenticated;

-- 閲覧用の7テーブルに、同じポリシーをまとめて付ける
do $$
declare
  t text;
begin
  foreach t in array array[
    'players', 'season_numbers', 'games', 'game_participants',
    'plate_appearances', 'season_baselines', 'team_season_baselines'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "%1$s: 誰でも閲覧可" on public.%1$I for select to anon, authenticated using (true)', t);
    execute format(
      'create policy "%1$s: 編集者のみ追加" on public.%1$I for insert to authenticated with check ((select public.is_editor()))', t);
    execute format(
      'create policy "%1$s: 編集者のみ更新" on public.%1$I for update to authenticated using ((select public.is_editor())) with check ((select public.is_editor()))', t);
    execute format(
      'create policy "%1$s: 編集者のみ削除" on public.%1$I for delete to authenticated using ((select public.is_editor()))', t);
  end loop;
end
$$;

alter table public.editors enable row level security;
create policy "editors: 本人の行のみ閲覧可" on public.editors
  for select to authenticated using (user_id = (select auth.uid()));
-- editors への書き込みポリシーは作らない(ダッシュボード / service_role からのみ変更)

-- テーブル権限(RLS の前段)。Supabase の既定に頼らず明示しておく
grant select on
  public.players, public.season_numbers, public.games, public.game_participants,
  public.plate_appearances, public.season_baselines, public.team_season_baselines
  to anon, authenticated;
grant insert, update, delete on
  public.players, public.season_numbers, public.games, public.game_participants,
  public.plate_appearances, public.season_baselines, public.team_season_baselines
  to authenticated;
revoke all on public.editors from anon, authenticated;
grant select on public.editors to authenticated;

-- ===== 20261013000200_save_player_batting.sql =====
-- 打撃入力: 1人分の打席結果をまとめて保存する。
-- 「その選手の打席を全部消して入れ直す + 打席外の盗塁を更新」を1つのトランザクションで行い、
-- 途中で失敗して打席が消えたままになるのを防ぐ。
-- security invoker(既定)なので、呼び出したユーザーの RLS がそのまま効く(編集者以外は失敗する)。

create function public.save_player_batting(
  p_game_id uuid,
  p_player_id uuid,
  p_plate_appearances jsonb, -- [{"result": "single", "rbi": 0, "stolen_bases": 1}, ...] を打席順に
  p_extra_stolen_bases int
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if jsonb_typeof(p_plate_appearances) is distinct from 'array' then
    raise exception '打席結果の形式が正しくありません' using errcode = '22023';
  end if;

  -- 参加者でなければ失敗させる(更新できた行がない = 参加者でない、または権限がない)
  update public.game_participants
     set extra_stolen_bases = p_extra_stolen_bases
   where game_id = p_game_id and player_id = p_player_id;
  if not found then
    raise exception '参加者として登録されていません' using errcode = 'P0002';
  end if;

  delete from public.plate_appearances
   where game_id = p_game_id and player_id = p_player_id;

  insert into public.plate_appearances (game_id, player_id, seq, result, rbi, stolen_bases)
  select p_game_id, p_player_id, e.ord::int, e.value ->> 'result',
         coalesce((e.value ->> 'rbi')::int, 0), coalesce((e.value ->> 'stolen_bases')::int, 0)
    from jsonb_array_elements(p_plate_appearances) with ordinality as e(value, ord);
end
$$;

revoke execute on function public.save_player_batting(uuid, uuid, jsonb, int) from public, anon;
grant execute on function public.save_player_batting(uuid, uuid, jsonb, int) to authenticated;

-- ===== 20261030000000_ledger.sql =====
-- チーム経費: 入出金を1件1行で記録する。残高や集計は保存せず、アプリ側で計算する。
--   収入: 年会費(納入者が必要)/ 繰越金 / その他収入
--   支出: player_id が空なら「部費から直接」、入っていれば「その人が立て替え」。
--         立て替えは、部費から精算した日を settled_on に入れる。

create table public.ledger_entries (
  id         uuid primary key default gen_random_uuid(),
  entry_date date not null,
  season     int generated always as (extract(year from entry_date)::int) stored,
  kind       text not null check (kind in ('income', 'expense')),
  category   text not null,
  amount     int  not null check (amount between 1 and 10000000),
  memo       text check (memo is null or length(memo) <= 200),
  player_id  uuid references public.players (id) on delete restrict, -- 年会費の納入者 / 立て替えた人
  settled_on date,                                                    -- 立て替えを精算した日
  game_id    uuid references public.games (id) on delete set null,   -- 関連する試合(任意)
  created_at timestamptz not null default now(),
  constraint ledger_category check (
    (kind = 'income' and category in ('dues', 'carryover', 'other_income')) or
    (kind = 'expense' and category in ('ground', 'umpire', 'equipment', 'tournament', 'social', 'other_expense'))
  ),
  -- 収入: 年会費だけ納入者が必要
  constraint ledger_income_player check (kind = 'expense' or (category = 'dues') = (player_id is not null)),
  -- 精算日は立て替えの支出にだけ入る
  constraint ledger_settled check (settled_on is null or (kind = 'expense' and player_id is not null))
);
create index ledger_entries_season_idx on public.ledger_entries (season, entry_date desc);
create index ledger_entries_player_idx on public.ledger_entries (player_id);

alter table public.ledger_entries enable row level security;
create policy "ledger_entries: 誰でも閲覧可" on public.ledger_entries
  for select to anon, authenticated using (true);
create policy "ledger_entries: 編集者のみ追加" on public.ledger_entries
  for insert to authenticated with check ((select public.is_editor()));
create policy "ledger_entries: 編集者のみ更新" on public.ledger_entries
  for update to authenticated using ((select public.is_editor())) with check ((select public.is_editor()));
create policy "ledger_entries: 編集者のみ削除" on public.ledger_entries
  for delete to authenticated using ((select public.is_editor()));

grant select on public.ledger_entries to anon, authenticated;
grant insert, update, delete on public.ledger_entries to authenticated;

-- ===== 20261030000100_merge_umpire_into_ground.sql =====
-- チーム経費: 「審判代」を「グラウンド代」にまとめ、項目名を「グラウンド・審判代」にする(表示名はアプリ側)。
-- 既に「審判代」で入力した記録も移す。

update public.ledger_entries set category = 'ground' where category = 'umpire';

alter table public.ledger_entries drop constraint ledger_category;
alter table public.ledger_entries add constraint ledger_category check (
  (kind = 'income' and category in ('dues', 'carryover', 'other_income')) or
  (kind = 'expense' and category in ('ground', 'equipment', 'tournament', 'social', 'other_expense'))
);

-- ===== 20261030000200_player_kind_manager.sql =====
-- 選手の区分に「マネージャー」を追加する。
-- マネージャーは成績・参加者の対象外。加入日は正規メンバーと同じく必須、背番号は任意。

alter table public.players drop constraint players_kind_check;
alter table public.players add constraint players_kind_check check (kind in ('regular', 'guest', 'manager'));

-- ===== 20261031000000_game_types.sql =====
-- 試合の種類(オープン戦 / 公式戦)と大会。
--   公式戦は 大会 → 段階(予選リーグ / 決勝トーナメント)→ 回戦など(自由入力: 「Aブロック第1戦」「準決勝」)
--   これまでに入力した試合はオープン戦として扱う(公式戦だったものは画面から直す)

create table public.tournaments (
  id         uuid primary key default gen_random_uuid(),
  season     int  not null check (season between 2000 and 2100),
  name       text not null check (length(trim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (season, name)
);

alter table public.games
  add column game_type     text not null default 'open' check (game_type in ('open', 'official')),
  add column tournament_id uuid references public.tournaments (id) on delete restrict,
  add column stage         text check (stage in ('league', 'knockout')),
  add column round_label   text check (round_label is null or length(round_label) <= 30),
  -- オープン戦は大会情報を持たない。公式戦は大会と段階が必要
  add constraint games_type_detail check (
    (game_type = 'open' and tournament_id is null and stage is null and round_label is null) or
    (game_type = 'official' and tournament_id is not null and stage is not null)
  );
create index games_tournament_idx on public.games (tournament_id);

alter table public.tournaments enable row level security;
create policy "tournaments: 誰でも閲覧可" on public.tournaments for select to anon, authenticated using (true);
create policy "tournaments: 編集者のみ追加" on public.tournaments for insert to authenticated with check ((select public.is_editor()));
create policy "tournaments: 編集者のみ更新" on public.tournaments for update to authenticated using ((select public.is_editor())) with check ((select public.is_editor()));
create policy "tournaments: 編集者のみ削除" on public.tournaments for delete to authenticated using ((select public.is_editor()));
grant select on public.tournaments to anon, authenticated;
grant insert, update, delete on public.tournaments to authenticated;

-- ===== 20261031000100_game_schedule.sql =====
-- 試合予定: 試合に「予定 / 終了」の状態と、開始・集合時間、場所、ユニフォームの色、ベース持参を持たせる。
--   予定の試合はスコアと勝敗を持たない。成績・勝敗に数えるのは終了した試合だけ(アプリ側)。
--   これまでの試合はすべて終了として扱う。

alter table public.games
  add column status      text not null default 'completed' check (status in ('scheduled', 'completed')),
  add column start_time  time,
  add column meet_time   time,
  add column venue       text check (venue is null or length(venue) <= 60),
  add column uniform     text check (uniform is null or length(uniform) <= 30),
  add column bring_bases boolean; -- ベース持参: true = 必要 / false = 不要 / null = 未定

alter table public.games alter column result drop not null;
alter table public.games add constraint games_status_result check (
  (status = 'completed' and result is not null) or
  (status = 'scheduled' and result is null and team_score is null and opponent_score is null)
);
create index games_status_date_idx on public.games (status, game_date);

-- ===== 20261031000200_attendance.sql =====
-- 月ごとの予定と出欠。
--   日付: 毎週日曜は自動で対象。schedule_dates は日曜の予定(練習 / 休み / 未定)やメモ、日曜以外に足した日付。
--         試合がある日は games から表示する(ここには持たない)。
--   出欠: 正規メンバーとマネージャーが ○(yes)/ △(maybe)/ ×(no)とコメントで答える。
--         ログインなしで答えられるよう、書き込みは answer_attendance 関数だけに絞り、中で対象の人と日付を確かめる。

create table public.schedule_dates (
  day   date primary key,
  kind  text not null default 'tbd' check (kind in ('practice', 'off', 'tbd')), -- 練習 / 休み / 未定
  note  text check (note is null or length(note) <= 100),
  extra boolean not null default false -- 日曜以外に足した日付
);

create table public.attendance_answers (
  day        date not null,
  player_id  uuid not null references public.players (id) on delete cascade,
  answer     text not null check (answer in ('yes', 'maybe', 'no')),
  comment    text check (comment is null or length(comment) <= 100),
  updated_at timestamptz not null default now(),
  primary key (day, player_id)
);
create index attendance_answers_player_idx on public.attendance_answers (player_id);

-- 出欠の回答(ログインなしでも呼べる)。p_answer が null なら回答を消す
create function public.answer_attendance(p_day date, p_player_id uuid, p_answer text, p_comment text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- 対象の日付: 日曜か、編集者が足した日付。遠すぎる過去・未来は受け付けない
  if p_day < current_date - 90 or p_day > current_date + 400 then
    raise exception '回答できない日付です' using errcode = '22023';
  end if;
  if extract(isodow from p_day) <> 7
     and not exists (select 1 from public.schedule_dates where day = p_day and extra) then
    raise exception '回答できない日付です' using errcode = '22023';
  end if;

  -- 対象の人: その日に在籍している正規メンバーかマネージャー
  if not exists (
    select 1 from public.players
     where id = p_player_id
       and kind in ('regular', 'manager')
       and joined_on <= p_day
       and (left_on is null or left_on >= p_day)
  ) then
    raise exception '回答できないメンバーです' using errcode = '22023';
  end if;

  if p_answer is null then
    delete from public.attendance_answers where day = p_day and player_id = p_player_id;
    return;
  end if;
  if p_answer not in ('yes', 'maybe', 'no') then
    raise exception '回答が正しくありません' using errcode = '22023';
  end if;

  insert into public.attendance_answers (day, player_id, answer, comment, updated_at)
  values (p_day, p_player_id, p_answer, nullif(trim(left(coalesce(p_comment, ''), 100)), ''), now())
  on conflict (day, player_id)
  do update set answer = excluded.answer, comment = excluded.comment, updated_at = now();
end
$$;

revoke execute on function public.answer_attendance(date, uuid, text, text) from public;
grant execute on function public.answer_attendance(date, uuid, text, text) to anon, authenticated;

-- 閲覧は誰でも。直接の書き込みは編集者だけ(回答は上の関数から)
alter table public.schedule_dates enable row level security;
alter table public.attendance_answers enable row level security;
create policy "schedule_dates: 誰でも閲覧可" on public.schedule_dates for select to anon, authenticated using (true);
create policy "schedule_dates: 編集者のみ追加" on public.schedule_dates for insert to authenticated with check ((select public.is_editor()));
create policy "schedule_dates: 編集者のみ更新" on public.schedule_dates for update to authenticated using ((select public.is_editor())) with check ((select public.is_editor()));
create policy "schedule_dates: 編集者のみ削除" on public.schedule_dates for delete to authenticated using ((select public.is_editor()));
create policy "attendance_answers: 誰でも閲覧可" on public.attendance_answers for select to anon, authenticated using (true);
create policy "attendance_answers: 編集者のみ削除" on public.attendance_answers for delete to authenticated using ((select public.is_editor()));

grant select on public.schedule_dates, public.attendance_answers to anon, authenticated;
grant insert, update, delete on public.schedule_dates to authenticated;
grant delete on public.attendance_answers to authenticated;

-- ===== 20261101000000_schedule_events.sql =====
-- 日付の中の別の予定(忘年会・飲み会など)と、その出欠。
--   その日の活動・試合とは別に ○△× を集計する。1日に何件でも足せる(編集者のみ)
--   回答は answer_event 関数から(ログインなし)。対象の人の確かめ方は answer_attendance と同じ

create table public.schedule_events (
  id         uuid primary key default gen_random_uuid(),
  day        date not null,
  title      text not null check (length(trim(title)) between 1 and 30),
  start_time time,
  place      text check (place is null or length(place) <= 60),
  created_at timestamptz not null default now()
);
create index schedule_events_day_idx on public.schedule_events (day);

create table public.event_answers (
  event_id   uuid not null references public.schedule_events (id) on delete cascade,
  player_id  uuid not null references public.players (id) on delete cascade,
  answer     text not null check (answer in ('yes', 'maybe', 'no')),
  comment    text check (comment is null or length(comment) <= 100),
  updated_at timestamptz not null default now(),
  primary key (event_id, player_id)
);
create index event_answers_player_idx on public.event_answers (player_id);

-- 別の予定への回答(ログインなしでも呼べる)。p_answer が null なら回答を消す
create function public.answer_event(p_event_id uuid, p_player_id uuid, p_answer text, p_comment text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date;
begin
  select day into v_day from public.schedule_events where id = p_event_id;
  if v_day is null or v_day < current_date - 90 or v_day > current_date + 400 then
    raise exception '回答できない予定です' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.players
     where id = p_player_id
       and kind in ('regular', 'manager')
       and joined_on <= v_day
       and (left_on is null or left_on >= v_day)
  ) then
    raise exception '回答できないメンバーです' using errcode = '22023';
  end if;

  if p_answer is null then
    delete from public.event_answers where event_id = p_event_id and player_id = p_player_id;
    return;
  end if;
  if p_answer not in ('yes', 'maybe', 'no') then
    raise exception '回答が正しくありません' using errcode = '22023';
  end if;

  insert into public.event_answers (event_id, player_id, answer, comment, updated_at)
  values (p_event_id, p_player_id, p_answer, nullif(trim(left(coalesce(p_comment, ''), 100)), ''), now())
  on conflict (event_id, player_id)
  do update set answer = excluded.answer, comment = excluded.comment, updated_at = now();
end
$$;

revoke execute on function public.answer_event(uuid, uuid, text, text) from public;
grant execute on function public.answer_event(uuid, uuid, text, text) to anon, authenticated;

alter table public.schedule_events enable row level security;
alter table public.event_answers enable row level security;
create policy "schedule_events: 誰でも閲覧可" on public.schedule_events for select to anon, authenticated using (true);
create policy "schedule_events: 編集者のみ追加" on public.schedule_events for insert to authenticated with check ((select public.is_editor()));
create policy "schedule_events: 編集者のみ更新" on public.schedule_events for update to authenticated using ((select public.is_editor())) with check ((select public.is_editor()));
create policy "schedule_events: 編集者のみ削除" on public.schedule_events for delete to authenticated using ((select public.is_editor()));
create policy "event_answers: 誰でも閲覧可" on public.event_answers for select to anon, authenticated using (true);
create policy "event_answers: 編集者のみ削除" on public.event_answers for delete to authenticated using ((select public.is_editor()));

grant select on public.schedule_events, public.event_answers to anon, authenticated;
grant insert, update, delete on public.schedule_events to authenticated;
grant delete on public.event_answers to authenticated;

-- ===== 20261102000000_game_cancelled.sql =====
-- 試合の状態に「雨天中止」(cancelled)を足す。
--   中止の試合はスコアと勝敗を持たず、試合数・出席・欠席には数えない(成績は終了した試合だけを数える)

alter table public.games drop constraint games_status_check;
alter table public.games add constraint games_status_check check (status in ('scheduled', 'completed', 'cancelled'));

alter table public.games drop constraint games_status_result;
alter table public.games add constraint games_status_result check (
  (status = 'completed' and result is not null) or
  (status in ('scheduled', 'cancelled') and result is null and team_score is null and opponent_score is null)
);

-- ===== 20261103000000_carpool_group.sql =====
-- 選手ごとの配車の属性: 配車グループA / 配車グループB / 個別。
--   試合前日の LINE の文面で、参加する選手をこの属性ごとに分けて並べる(未設定は個別に入れる)

alter table public.players
  add column carpool_group text check (carpool_group in ('A', 'B', 'individual'));

-- ===== 20261104000000_venue_map_url.sql =====
-- 試合の場所に Google マップの URL を足す(試合前日の LINE の連絡に入れる)

alter table public.games
  add column venue_map_url text check (venue_map_url is null or (length(venue_map_url) <= 500 and venue_map_url ~ '^https?://'));

-- ===== 20261106000000_schedule_event_note.sql =====
-- 別の予定(忘年会など)に備考を足す(会費・持ち物など)

alter table public.schedule_events
  add column note text check (note is null or length(note) <= 200);

-- ===== 20261107000000_game_costs.sql =====
-- 試合の当日のお金(グラウンド代・審判代・相手チームへの支払いなど)。
--   試合前に予定として登録し、誰でも見られる(前日の LINE にも載せる)。
--   相手チームから受け取るお金は、支払いの「うち相手チームから」(opponent_share)として合算する
--   (例: 審判代 7,000円のうち 5,000円は相手チームから → こちらの負担は 2,000円)。
--   払う人(部費から / 立て替え)が決まったら、こちらの負担分を経費(ledger_entries)に記録して ledger_entry_id でつなぐ。

-- 経費の支出に「相手チームへ」を足す
alter table public.ledger_entries drop constraint ledger_category;
alter table public.ledger_entries add constraint ledger_category check (
  (kind = 'income' and category in ('dues', 'carryover', 'other_income')) or
  (kind = 'expense' and category in ('ground', 'opponent', 'equipment', 'tournament', 'social', 'other_expense'))
);

create table public.game_costs (
  id              uuid primary key default gen_random_uuid(),
  game_id         uuid not null references public.games (id) on delete cascade,
  item            text not null check (item in ('ground', 'umpire', 'opponent', 'other')), -- グラウンド代 / 審判代 / 相手チームへ / その他
  amount          int  not null check (amount between 1 and 10000000),                     -- 支払う総額
  opponent_share  int  not null default 0,                                                  -- うち相手チームから受け取って充てる額
  payer           text not null default 'undecided' check (payer in ('undecided', 'club', 'player')),
  player_id       uuid references public.players (id) on delete restrict,                  -- 立て替えた人
  memo            text check (memo is null or length(memo) <= 100),
  ledger_entry_id uuid references public.ledger_entries (id) on delete set null,
  created_at      timestamptz not null default now(),
  constraint game_costs_share check (opponent_share >= 0 and opponent_share <= amount and (item <> 'opponent' or opponent_share = 0)),
  constraint game_costs_payer check ((payer = 'player') = (player_id is not null))
);
create index game_costs_game_idx on public.game_costs (game_id);

alter table public.game_costs enable row level security;
create policy "game_costs: 誰でも閲覧可" on public.game_costs for select to anon, authenticated using (true);
create policy "game_costs: 編集者のみ追加" on public.game_costs for insert to authenticated with check ((select public.is_editor()));
create policy "game_costs: 編集者のみ更新" on public.game_costs for update to authenticated using ((select public.is_editor())) with check ((select public.is_editor()));
create policy "game_costs: 編集者のみ削除" on public.game_costs for delete to authenticated using ((select public.is_editor()));
grant select on public.game_costs to anon, authenticated;
grant insert, update, delete on public.game_costs to authenticated;

-- ===== 20261108000000_game_costs_ground_umpire.sql =====
-- 当日のお金の項目に「グラウンド代＋審判代」を足す
alter table public.game_costs drop constraint game_costs_item_check;
alter table public.game_costs add constraint game_costs_item_check
  check (item in ('ground', 'umpire', 'ground_umpire', 'opponent', 'other'));

-- ===== 20261109000000_game_umpire.sql =====
-- 試合の派遣審判: true = 有り / false = 無し / null = 未定

alter table public.games add column dispatched_umpire boolean;

-- ===== 20261213000000_pitching.sql =====
-- 投手成績: 試合ごと・投げた人ごとの投球回(アウト数)・自責点・勝ち / 負け / セーブ。
--   防御率 = 自責点 × 7 ÷ 投球回(7イニング基準)はアプリ側で計算する。
--   投げた人はその試合の参加者に限る(参加者から外すと投手成績も消える)。勝ちと負けは1試合に1人まで

create table public.pitching_lines (
  game_id          uuid not null,
  player_id        uuid not null,
  appearance_order int  not null check (appearance_order between 1 and 20), -- 登板順
  outs             int  not null check (outs between 0 and 90),             -- 投球回をアウト数で(3回2/3 = 11)
  earned_runs      int  not null default 0 check (earned_runs between 0 and 99),
  decision         text check (decision in ('win', 'loss', 'save')),
  primary key (game_id, player_id),
  foreign key (game_id, player_id) references public.game_participants (game_id, player_id) on delete cascade,
  foreign key (game_id) references public.games (id) on delete cascade -- 試合の情報と一緒に読むため
);
create unique index pitching_lines_one_win on public.pitching_lines (game_id) where decision = 'win';
create unique index pitching_lines_one_loss on public.pitching_lines (game_id) where decision = 'loss';
create index pitching_lines_player_idx on public.pitching_lines (player_id);

alter table public.pitching_lines enable row level security;
create policy "pitching_lines: 誰でも閲覧可" on public.pitching_lines for select to anon, authenticated using (true);
create policy "pitching_lines: 編集者のみ追加" on public.pitching_lines for insert to authenticated with check ((select public.is_editor()));
create policy "pitching_lines: 編集者のみ更新" on public.pitching_lines for update to authenticated using ((select public.is_editor())) with check ((select public.is_editor()));
create policy "pitching_lines: 編集者のみ削除" on public.pitching_lines for delete to authenticated using ((select public.is_editor()));
grant select on public.pitching_lines to anon, authenticated;
grant insert, update, delete on public.pitching_lines to authenticated;

-- ===== 20261214000000_team_settings.sql =====
-- チームの設定(1行だけ)。画面の「編集 > 設定」から編集者が変える。
--   行がなければアプリ側の既定値(ファンキーズの今の値)を使う

create table public.team_settings (
  id                  boolean primary key default true check (id),
  team_name           text not null default 'ファンキーズ' check (length(trim(team_name)) between 1 and 30),
  logo_url            text check (logo_url is null or (length(logo_url) <= 500 and logo_url ~ '^https?://')),
  video_url           text check (video_url is null or (length(video_url) <= 500 and video_url ~ '^https?://')),
  game_minutes        int  not null default 120 check (game_minutes between 30 and 300),         -- 試合の長さ
  meet_before_minutes int  not null default 50 check (meet_before_minutes between 0 and 180),    -- 集合は開始の何分前
  uniform_colors      text[] not null default array['青', '黒'] check (cardinality(uniform_colors) between 1 and 6),
  schedule_weekday    int  not null default 0 check (schedule_weekday between 0 and 6),          -- 出欠を取る曜日(0 = 日曜)
  era_innings         int  not null default 7 check (era_innings between 5 and 9),               -- 防御率の基準イニング
  updated_at          timestamptz not null default now()
);
insert into public.team_settings (id) values (true);

alter table public.team_settings enable row level security;
create policy "team_settings: 誰でも閲覧可" on public.team_settings for select to anon, authenticated using (true);
create policy "team_settings: 編集者のみ更新" on public.team_settings for update to authenticated using ((select public.is_editor())) with check ((select public.is_editor()));
grant select on public.team_settings to anon, authenticated;
grant update on public.team_settings to authenticated;

-- 出欠の回答: 対象の日付は「設定の曜日」か、編集者が足した日付
create or replace function public.answer_attendance(p_day date, p_player_id uuid, p_answer text, p_comment text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_day < current_date - 90 or p_day > current_date + 400 then
    raise exception '回答できない日付です' using errcode = '22023';
  end if;
  if extract(dow from p_day) <> coalesce((select schedule_weekday from public.team_settings), 0)
     and not exists (select 1 from public.schedule_dates where day = p_day and extra) then
    raise exception '回答できない日付です' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.players
     where id = p_player_id
       and kind in ('regular', 'manager')
       and joined_on <= p_day
       and (left_on is null or left_on >= p_day)
  ) then
    raise exception '回答できないメンバーです' using errcode = '22023';
  end if;

  if p_answer is null then
    delete from public.attendance_answers where day = p_day and player_id = p_player_id;
    return;
  end if;
  if p_answer not in ('yes', 'maybe', 'no') then
    raise exception '回答が正しくありません' using errcode = '22023';
  end if;

  insert into public.attendance_answers (day, player_id, answer, comment, updated_at)
  values (p_day, p_player_id, p_answer, nullif(trim(left(coalesce(p_comment, ''), 100)), ''), now())
  on conflict (day, player_id)
  do update set answer = excluded.answer, comment = excluded.comment, updated_at = now();
end
$$;

-- ロゴの置き場所(誰でも見られる。編集者だけが置ける)。Supabase の Storage があるときだけ作る
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public) values ('team', 'team', true) on conflict (id) do nothing;
    execute $p$create policy "team: 編集者のみ追加" on storage.objects for insert to authenticated
      with check (bucket_id = 'team' and (select public.is_editor()))$p$;
    execute $p$create policy "team: 編集者のみ削除" on storage.objects for delete to authenticated
      using (bucket_id = 'team' and (select public.is_editor()))$p$;
  end if;
end
$$;

-- ===== 20261215000000_team_settings_2.sql =====
-- 設定・第二弾
--   1. 規定打席の係数      team_settings.qualify_pa_tenths(10倍の整数。12 = 試合数 × 1.2)
--   2. 年度の区切り        team_settings.season_rules と season_of()。games / ledger_entries の season をこれで決める
--   3. 試合の種類          game_types(名前・大会を入れるか・成績に含めるか・非表示)
--   4. 当日のお金の項目    cost_items(名前・払う / 受け取る・非表示)
--   5. 前日 LINE の項目    team_settings.line_sections
--   6. 配車グループ        team_settings.carpool_groups(players.carpool_group は A〜E の枠で持つ)
--   7. テーマカラー        team_settings.theme_color

alter table public.team_settings
  add column qualify_pa_tenths int not null default 12 check (qualify_pa_tenths between 5 and 30),
  -- 年度の始まりの月の履歴: [{"from": 2027, "month": 4}] = 2027年度から4月始まり(それより前は1月始まり)
  add column season_rules jsonb not null default '[]' check (jsonb_typeof(season_rules) = 'array'),
  add column line_sections text[] not null default array['bases', 'umpire', 'money', 'carpool']
    check (line_sections <@ array['bases', 'umpire', 'money', 'carpool']),
  add column carpool_groups text[] not null default array['グループA', 'グループB']
    check (cardinality(carpool_groups) between 1 and 5),
  add column theme_color text not null default 'blue'
    check (theme_color in ('blue', 'navy', 'red', 'green', 'orange', 'purple', 'pink', 'black'));

-- ---------------------------------------------------------------- 年度の区切り

-- その年度の始まりの日
create or replace function public.season_start(p_season int)
returns date
language sql
stable
set search_path = ''
as $$
  select make_date(p_season, coalesce((
    select (r ->> 'month')::int
    from public.team_settings s, jsonb_array_elements(s.season_rules) r
    where (r ->> 'from')::int <= p_season
    order by (r ->> 'from')::int desc
    limit 1
  ), 1), 1);
$$;

-- 日付がどの年度か(年度の名前は始まった年)
create or replace function public.season_of(p_date date)
returns int
language sql
stable
set search_path = ''
as $$
  select case when p_date >= public.season_start(extract(year from p_date)::int)
    then extract(year from p_date)::int
    else extract(year from p_date)::int - 1 end;
$$;

-- games / ledger_entries の season は日付から自動で計算していた(暦年)。年度の区切りに合わせて付け直せるよう普通の列にする
alter table public.games alter column season drop expression;
alter table public.ledger_entries alter column season drop expression;

create or replace function public.set_season_from_date()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_table_name = 'games' then
    new.season := public.season_of(new.game_date);
  else
    new.season := public.season_of(new.entry_date);
  end if;
  return new;
end;
$$;

create trigger games_set_season before insert or update on public.games
  for each row execute function public.set_season_from_date();
create trigger ledger_entries_set_season before insert or update on public.ledger_entries
  for each row execute function public.set_season_from_date();

-- 年度の区切りを変えたあとに付け直す(編集者が呼ぶ。RLS で編集者以外は何も変わらない)
create or replace function public.recompute_seasons()
returns void
language sql
set search_path = ''
as $$
  update public.games set season = public.season_of(game_date) where season is distinct from public.season_of(game_date);
  update public.ledger_entries set season = public.season_of(entry_date) where season is distinct from public.season_of(entry_date);
$$;
revoke execute on function public.recompute_seasons() from public, anon;
grant execute on function public.recompute_seasons() to authenticated;

-- ---------------------------------------------------------------- 試合の種類

create table public.game_types (
  id             text primary key check (id ~ '^[a-z0-9_-]{1,40}$'),
  name           text not null check (length(trim(name)) between 1 and 20),
  has_tournament boolean not null default false, -- 大会・段階・回戦を入れる(今の公式戦の形)
  in_stats       boolean not null default true,  -- 成績・勝敗に含める
  hidden         boolean not null default false, -- 新しい試合では選ばせない(使ったことのある種類は消さずにこれ)
  sort_order     int not null default 0,
  created_at     timestamptz not null default now()
);
insert into public.game_types (id, name, has_tournament, sort_order) values
  ('official', '公式戦', true, 1),
  ('open', 'オープン戦', false, 2);

alter table public.games drop constraint games_game_type_check;
alter table public.games drop constraint games_type_detail;
alter table public.games add constraint games_game_type_fkey
  foreign key (game_type) references public.game_types (id) on update cascade on delete restrict;
create index games_game_type_idx on public.games (game_type);

-- 大会のある種類は大会と段階が必要。ない種類は大会情報を持たない
create or replace function public.check_game_type_detail()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_has boolean;
begin
  select has_tournament into v_has from public.game_types where id = new.game_type;
  if v_has and (new.tournament_id is null or new.stage is null) then
    raise exception '大会と段階を選んでください' using errcode = '23514';
  end if;
  if not v_has and (new.tournament_id is not null or new.stage is not null or new.round_label is not null) then
    raise exception 'この試合の種類には大会を入れられません' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger games_check_type_detail before insert or update on public.games
  for each row execute function public.check_game_type_detail();

-- 使っている種類の「大会を入れるか」は変えさせない
create or replace function public.check_game_type_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.has_tournament <> old.has_tournament and exists (select 1 from public.games where game_type = old.id) then
    raise exception '試合で使っている種類は「大会を入れるか」を変えられません' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger game_types_check_change before update on public.game_types
  for each row execute function public.check_game_type_change();

alter table public.game_types enable row level security;
create policy "game_types: 誰でも閲覧可" on public.game_types for select to anon, authenticated using (true);
create policy "game_types: 編集者のみ追加" on public.game_types for insert to authenticated with check ((select public.is_editor()));
create policy "game_types: 編集者のみ更新" on public.game_types for update to authenticated using ((select public.is_editor())) with check ((select public.is_editor()));
create policy "game_types: 編集者のみ削除" on public.game_types for delete to authenticated using ((select public.is_editor()));
grant select on public.game_types to anon, authenticated;
grant insert, update, delete on public.game_types to authenticated;

-- ---------------------------------------------------------------- 当日のお金の項目

create table public.cost_items (
  id         text primary key check (id ~ '^[a-z0-9_-]{1,40}$'),
  name       text not null check (length(trim(name)) between 1 and 20),
  direction  text not null default 'pay' check (direction in ('pay', 'receive')), -- 払う / 相手から受け取る
  hidden     boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
insert into public.cost_items (id, name, direction, hidden, sort_order) values
  ('ground', 'グラウンド代', 'pay', false, 1),
  ('umpire', '審判代', 'pay', false, 2),
  ('ground_umpire', 'グラウンド代＋審判代', 'pay', false, 3),
  ('opponent', '相手チームへ', 'pay', false, 4),
  ('other', 'その他', 'pay', true, 99);

alter table public.game_costs drop constraint game_costs_item_check;
alter table public.game_costs add constraint game_costs_item_fkey
  foreign key (item) references public.cost_items (id) on update cascade on delete restrict;

alter table public.cost_items enable row level security;
create policy "cost_items: 誰でも閲覧可" on public.cost_items for select to anon, authenticated using (true);
create policy "cost_items: 編集者のみ追加" on public.cost_items for insert to authenticated with check ((select public.is_editor()));
create policy "cost_items: 編集者のみ更新" on public.cost_items for update to authenticated using ((select public.is_editor())) with check ((select public.is_editor()));
create policy "cost_items: 編集者のみ削除" on public.cost_items for delete to authenticated using ((select public.is_editor()));
grant select on public.cost_items to anon, authenticated;
grant insert, update, delete on public.cost_items to authenticated;

-- ---------------------------------------------------------------- 配車グループ

-- A〜E の枠。名前は team_settings.carpool_groups の順(1つ目が A)
alter table public.players drop constraint players_carpool_group_check;
alter table public.players add constraint players_carpool_group_check
  check (carpool_group in ('A', 'B', 'C', 'D', 'E', 'individual'));

-- ===== チームの設定 =====
update public.team_settings set team_name = 'ONE EIGHT', video_url = null, updated_at = now();
commit;
