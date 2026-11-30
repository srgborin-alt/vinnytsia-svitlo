"use client";

import { stateAt, formatOutage } from "@/lib/schedule-utils";
import { formatDuration, formatTime, type KyivTime } from "@/lib/time";
import type { Outage } from "@/lib/types";

interface Props {
  group: string;
  dayDate: string;
  outages: Outage[];
  now: KyivTime;
  hoursOff: number;
}

export default function StatusHero({ group, dayDate, outages, now, hoursOff }: Props) {
  const isToday = dayDate === now.dateKey;
  const state = stateAt(outages, isToday ? now.minutes : -1);
  const off = isToday && state.active !== null;
  const title = !isToday
    ? "Графік на завтра"
    : off
      ? "Зараз без світла"
      : outages.length === 0
        ? "Відключень не заплановано"
        : "Зараз світло є";

  const subtitle = !isToday
    ? outages.length > 0
      ? `Перше відключення о ${formatTime(outages[0].start)}`
      : "За цим графіком відключень немає"
    : off && state.active
      ? `Світло має повернутися о ${formatTime(state.active.end)}`
      : state.next
        ? `Наступне відключення о ${formatTime(state.next.start)}`
        : "Найближчого відключення за графіком немає";

  const countLabel = !isToday
    ? outages.length > 0
      ? "до першого відключення"
      : "графік без відключень"
    : off
      ? "до повернення світла"
      : state.next
        ? "до відключення"
        : "залишок доби";

  const progress = off && state.totalMinutes > 0 ? Math.min(100, (state.elapsedMinutes / state.totalMinutes) * 100) : 0;

  return (
    <section className={`hero card ${off ? "hero--off" : "hero--on"}`} aria-live="polite">
      <div className="hero__top">
        <span className="eyebrow">Обрана черга · {group}</span>
        <span className={`pill ${off ? "pill--off" : "pill--on"}`}>
          <span className="pill__dot" aria-hidden="true" />
          {!isToday ? "Завтра" : off ? "Вимкнено" : "Є світло"}
        </span>
      </div>

      <div className="hero__main">
        <div className={`bulb ${off ? "bulb--off" : "bulb--on"}`} aria-hidden="true">
          <svg viewBox="0 0 24 24" focusable="false">
            <path d="M9 18h6M10 21h4M8.4 14.6A6 6 0 1 1 15.7 14c-.8.7-1.3 1.5-1.5 2.5h-4.4c-.2-.8-.7-1.4-1.4-1.9Z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M12 1.5v2.2M4.3 4.3l1.6 1.6M19.7 4.3l-1.6 1.6M2 12h2.2M19.8 12H22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </div>
        <div className="hero__copy">
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
      </div>

      <div className="hero__countdown">
        <span className="hero__countdown-value">{isToday || outages.length > 0 ? formatDuration(state.minutesToChange) : "—"}</span>
        <span className="hero__countdown-label">{countLabel}</span>
      </div>

      <div className="hero__progress" aria-hidden="true">
        <span style={{ width: `${progress}%` }} />
      </div>

      <div className="hero__stats">
        <div className="stat">
          <span className="stat__label">Без світла за добу</span>
          <strong className="stat__value">{formatDuration(outages.reduce((sum, item) => sum + item.end - item.start, 0))}</strong>
        </div>
        <div className="stat">
          <span className="stat__label">Відключень у графіку</span>
          <strong className="stat__value">{outages.length}</strong>
        </div>
        <div className="stat">
          <span className="stat__label">Усього без світла по місту</span>
          <strong className="stat__value">{formatDuration(hoursOff)}</strong>
        </div>
      </div>

      {outages.length > 0 && (
        <p className="hero__outages">Час без світла: {outages.map(formatOutage).join(" · ")}</p>
      )}
    </section>
  );
}
