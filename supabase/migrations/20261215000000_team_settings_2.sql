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
