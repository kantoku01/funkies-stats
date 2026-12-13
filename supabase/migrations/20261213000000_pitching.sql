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
