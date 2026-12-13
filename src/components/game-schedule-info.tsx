import { defaultMeetTime, formatGameTime, formatTime } from "@/lib/games/form";

export type ScheduleInfo = {
  startTime: string | null;
  meetTime: string | null;
  venue: string | null;
  venueMapUrl?: string | null;
  uniform: string | null;
  bringBases: boolean | null;
  umpire?: boolean | null;
};

// 試合予定の情報(集合・開始・場所・ユニフォーム・ベース持参)。入っている項目だけ出す
// times: 設定の試合の長さ・集合の分(なければ既定値)
export function GameScheduleInfo({
  info,
  className = "",
  times = {},
}: {
  info: ScheduleInfo;
  className?: string;
  times?: { gameMinutes?: number; meetBeforeMinutes?: number };
}) {
  const rows = [
    // 集合時間が未入力なら、開始の(設定の分)前
    ["集合", formatTime(info.meetTime ?? (info.startTime ? defaultMeetTime(info.startTime, times.meetBeforeMinutes) : null))],
    ["時間", formatGameTime(info.startTime, times.gameMinutes)],
    ["場所", info.venue],
    ["ユニフォーム", info.uniform],
    ["ベース持参", info.bringBases === null ? null : info.bringBases ? "必要" : "不要"],
    ["派遣審判", info.umpire === undefined || info.umpire === null ? null : info.umpire ? "有り" : "無し"],
  ].filter((r): r is [string, string] => Boolean(r[1]));
  if (rows.length === 0) return null;
  return (
    <dl className={`grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm ${className}`}>
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-slate-500">{label}</dt>
          <dd className={`font-medium ${label === "ベース持参" && value === "必要" ? "text-accent-600" : ""}`}>
            {value}
            {label === "場所" && info.venueMapUrl && (
              <a href={info.venueMapUrl} target="_blank" rel="noopener noreferrer" className="ml-2 font-normal text-brand-700">
                地図を開く ›
              </a>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export const scheduleOf = (g: {
  start_time: string | null;
  meet_time: string | null;
  venue: string | null;
  venue_map_url?: string | null;
  uniform: string | null;
  bring_bases: boolean | null;
  dispatched_umpire?: boolean | null;
}): ScheduleInfo => ({
  startTime: g.start_time,
  meetTime: g.meet_time,
  venue: g.venue,
  venueMapUrl: g.venue_map_url ?? null,
  uniform: g.uniform,
  bringBases: g.bring_bases,
  umpire: g.dispatched_umpire ?? null,
});
