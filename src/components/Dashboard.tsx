"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import AddressFinder from "./AddressFinder";
import GroupChips, { buildStatuses } from "./GroupChips";
import IntervalList from "./IntervalList";
import NotificationToggle from "./NotificationToggle";
import StatusHero from "./StatusHero";
import Timeline from "./Timeline";
import { addDays, formatDateUk, formatDateTimeUk, formatTime, kyivTime, type KyivTime } from "@/lib/time";
import type { SchedulePayload } from "@/lib/types";

interface Props {
  initial: SchedulePayload;
}

const GROUP_STORAGE_KEY = "svitlo:group";

export default function Dashboard({ initial }: Props) {
  const [payload, setPayload] = useState(initial);
  const [selected, setSelected] = useState(() => (initial.groups.includes("1.1") ? "1.1" : initial.groups[0] ?? ""));
  const [dayOffset, setDayOffset] = useState(0);
  const [now, setNow] = useState<KyivTime>(() => kyivTime());
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async (force: boolean) => {
    setRefreshing(true);
    try {
      const response = await fetch(`/api/schedule${force ? "?force=1" : ""}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Не вдалося оновити графік");
      setPayload((await response.json()) as SchedulePayload);
    } catch {
      // Залишаємо останні дані — інтерфейс покаже час останньої перевірки.
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const stored = localStorage.getItem(GROUP_STORAGE_KEY);
    if (stored && payload.groups.includes(stored)) setSelected(stored);
  }, [payload.groups]);

  useEffect(() => {
    const timer = setInterval(() => setNow(kyivTime()), 15_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => void refresh(false), 5 * 60_000);
    return () => clearInterval(timer);
  }, [refresh]);

  function selectGroup(group: string) {
    setSelected(group);
    localStorage.setItem(GROUP_STORAGE_KEY, group);
  }

  const targetDate = addDays(now.dateKey, dayOffset);
  const todayGroups = useMemo(
    () => payload.days.find((day) => day.date === now.dateKey)?.groups ?? payload.days[0]?.groups ?? {},
    [payload.days, now.dateKey],
  );
  const day = payload.days.find((item) => item.date === targetDate) ?? payload.days[dayOffset] ?? payload.days[0];
  const isToday = day?.date === now.dateKey;
  const outages = day?.groups[selected] ?? [];
  const statuses = useMemo(() => buildStatuses(payload.groups, todayGroups, now.minutes), [payload.groups, todayGroups, now.minutes]);
  const maxOff = useMemo(
    () => Math.max(0, ...Object.values(todayGroups).map((items) => items.reduce((sum, item) => sum + item.end - item.start, 0))),
    [todayGroups],
  );

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="brand">
          <span className="brand__icon" aria-hidden="true">⚡</span>
          <div>
            <strong>Коли світло</strong>
            <span>Вінниця та область</span>
          </div>
        </div>
        <div className="header-actions">
          <span className="clock">
            <span className="clock__dot" aria-hidden="true" />
            Київський час {formatTime(now.minutes)}
          </span>
          <button type="button" className="refresh-button" onClick={() => void refresh(true)} disabled={refreshing}>
            <span aria-hidden="true">{refreshing ? "◌" : "↻"}</span>
            {refreshing ? "Оновлюємо" : "Оновити"}
          </button>
        </div>
      </header>

      <main className="main">
        {payload.warnings.length > 0 && (
          <div className="alerts">
            {payload.warnings.map((warning) => (
              <div key={warning} className="alert alert--warn" role="status">
                <span aria-hidden="true">⚠</span> {warning}
              </div>
            ))}
          </div>
        )}

        <div className="source-bar">
          <span>
            Джерело:{" "}
            <a href={payload.source.url} target="_blank" rel="noreferrer">
              {payload.source.name} ↗
            </a>
          </span>
          <span>Оновлено: {formatDateTimeUk(payload.updatedAt)}</span>
          <span>Перевірено: {formatDateTimeUk(payload.checkedAt)}</span>
          {payload.source.note && <span className="source-bar__note">{payload.source.note}</span>}
          <a href="https://www.voe.com.ua/disconnection/detailed" target="_blank" rel="noreferrer">
            Сайт Вінницяобленерго ↗
          </a>
        </div>

        <StatusHero
          group={selected}
          dayDate={day?.date ?? now.dateKey}
          outages={outages}
          now={now}
          hoursOff={maxOff}
        />

        <section className="card">
          <div className="section-head">
            <div>
              <span className="eyebrow">Оберіть свою чергу</span>
              <h2>Черги відключень</h2>
            </div>
            <span className="section-head__hint">Клацніть по черзі, щоб побачити деталі</span>
          </div>
          <GroupChips groups={payload.groups} selected={selected} statuses={statuses} onSelect={selectGroup} />
        </section>

        <section className="card">
          <div className="section-head section-head--wrap">
            <div>
              <span className="eyebrow">Добовий графік</span>
              <h2>Коли буде світло</h2>
            </div>
            <div className="day-tabs" role="tablist" aria-label="День графіка">
              {[0, 1].map((offset) => (
                <button
                  key={offset}
                  type="button"
                  role="tab"
                  aria-selected={dayOffset === offset}
                  className={`day-tab ${dayOffset === offset ? "day-tab--active" : ""}`}
                  onClick={() => setDayOffset(offset)}
                >
                  {offset === 0 ? "Сьогодні" : "Завтра"}
                  <small>{formatDateUk(addDays(now.dateKey, offset), { day: "2-digit", month: "2-digit" })}</small>
                </button>
              ))}
            </div>
          </div>

          <Timeline
            groups={payload.groups}
            dayGroups={day?.groups ?? {}}
            selected={selected}
            onSelect={selectGroup}
            nowMinutes={now.minutes}
            isToday={isToday}
          />

          <div className="legend">
            <span><i className="legend__swatch legend__swatch--on" /> Світло є</span>
            <span><i className="legend__swatch legend__swatch--off" /> Без світла</span>
            <span><i className="legend__swatch legend__swatch--possible" /> Можливе відключення</span>
            <span className="legend__note">Час за Києвом · клітинка = 30 хв</span>
          </div>
        </section>

        <section className="card">
          <div className="section-head">
            <div>
              <span className="eyebrow">Черга {selected}</span>
              <h2>Інтервали на {isToday ? "сьогодні" : "завтра"}</h2>
            </div>
            <NotificationToggle group={selected} outages={isToday ? outages : []} dateKey={now.dateKey} now={now} />
          </div>
          {day ? <IntervalList outages={outages} /> : <p>Графік на цю дату ще не опубліковано.</p>}
        </section>

        <AddressFinder onSelectGroup={selectGroup} />

        <footer className="footer">
          <p>
            Проєкт не є офіційним і не представляє АТ «Вінницяобленерго». Графік може змінитися, а аварійні відключення не відображаються.
            Першоджерело — <a href="https://www.voe.com.ua/disconnection/detailed" target="_blank" rel="noreferrer">сайт оператора</a>.
          </p>
          {payload.source.id === "aggregator" && (
            <p>
              Дані графиків отримано з відкритого дзеркала{" "}
              <a href="https://bezsvitla.com.ua/vinnytska-oblast/vinnica" target="_blank" rel="noreferrer"> Bez svitla ↗</a>.
            </p>
          )}
          <p>© {new Date().getFullYear()} Коли світло — Вінниця · Слава Україні 🇺🇦</p>
        </footer>
      </main>
    </div>
  );
}
