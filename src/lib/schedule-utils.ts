import type { DaySchedule, Outage, SchedulePayload } from "./types";
import { formatTime, parseTime } from "./time";

export interface TimeState {
  active: Outage | null;
  next: Outage | null;
  minutesToChange: number;
  totalMinutes: number;
  elapsedMinutes: number;
}

export function findDay(payload: SchedulePayload, dateKey: string): DaySchedule | undefined {
  return payload.days.find((day) => day.date === dateKey);
}

export function stateAt(outages: Outage[], minutes: number): TimeState {
  const sorted = [...outages].sort((a, b) => a.start - b.start);
  const active = sorted.find((item) => minutes >= item.start && minutes < item.end) ?? null;
  const next = sorted.find((item) => item.start > minutes) ?? null;
  const minutesToChange = active ? active.end - minutes : next ? next.start - minutes : 24 * 60 - minutes;
  const totalMinutes = active ? active.end - active.start : next ? 24 * 60 - minutes : 0;
  const elapsedMinutes = active ? minutes - active.start : 0;

  return { active, next, minutesToChange, totalMinutes, elapsedMinutes };
}

export function formatOutage(outage: Outage): string {
  return `${formatTime(outage.start)} – ${formatTime(outage.end)}`;
}

export function outageList(outages: Outage[]): string {
  return outages.map(formatOutage).join(", ");
}

export interface RawInterval {
  from: string;
  to: string;
  state: string;
}

/** Перетворюємо інтервали джерела в список відключень. */
export function outagesFromIntervals(intervals: RawInterval[]): Outage[] {
  const outages: Outage[] = [];
  for (const interval of intervals) {
    const start = parseTime(interval.from);
    const end = parseTime(interval.to);
    if (start === null || end === null || end <= start) continue;
    const state = interval.state.toUpperCase();
    if (state === "ON" || state === "YES" || state === "CONNECTED") continue;
    outages.push({ start, end, possible: state === "POSSIBLE" || state === "MAYBE" || state === "PROBABLE" });
  }
  return mergeOutages(outages);
}

export function mergeOutages(outages: Outage[]): Outage[] {
  if (outages.length === 0) return [];
  const sorted = [...outages].sort((a, b) => a.start - b.start);
  const merged: Outage[] = [{ ...sorted[0] }];
  for (const item of sorted.slice(1)) {
    const last = merged[merged.length - 1];
    if (item.start <= last.end && item.possible === last.possible) {
      last.end = Math.max(last.end, item.end);
    } else {
      merged.push({ ...item });
    }
  }
  return merged;
}
