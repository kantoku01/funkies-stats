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
