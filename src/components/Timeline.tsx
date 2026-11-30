"use client";

import { formatTime } from "@/lib/time";
import type { Outage } from "@/lib/types";

interface Props {
  groups: string[];
  dayGroups: Record<string, Outage[]>;
  selected: string;
  onSelect: (group: string) => void;
  nowMinutes: number;
  isToday: boolean;
}

const SLOTS = Array.from({ length: 48 }, (_, index) => index);
const HOUR_LABELS = Array.from({ length: 12 }, (_, index) => index * 2);

function slotState(outages: Outage[], start: number): "on" | "off" | "possible" {
  const match = outages.find((item) => start >= item.start && start < item.end);
  if (!match) return "on";
  return match.possible ? "possible" : "off";
}

export default function Timeline({ groups, dayGroups, selected, onSelect, nowMinutes, isToday }: Props) {
  return (
    <div className="timeline__scroll">
      <div className="timeline">
        <div className="timeline__corner">Черга</div>
        {HOUR_LABELS.map((hour) => (
          <div key={hour} className="timeline__hour" style={{ gridColumn: "span 4" }}>
            {String(hour).padStart(2, "0")}:00
          </div>
        ))}

        {groups.map((group) => {
          const outages = dayGroups[group] ?? [];
          return (
            <div key={group} className="timeline__row" style={{ display: "contents" }}>
              <button
                type="button"
                className={`timeline__label ${selected === group ? "timeline__label--active" : ""}`}
                onClick={() => onSelect(group)}
              >
                <span className={`chip-dot ${outages.some((item) => nowMinutes >= item.start && nowMinutes < item.end) && isToday ? "chip-dot--off" : "chip-dot--on"}`} aria-hidden="true" />
                {group}
              </button>
              {SLOTS.map((slot) => {
                const start = slot * 30;
                const state = slotState(outages, start);
                const past = isToday && start + 30 <= nowMinutes;
                const current = isToday && nowMinutes >= start && nowMinutes < start + 30;
                return (
                  <div
                    key={slot}
                    className={`timeline__cell timeline__cell--${state} ${past ? "timeline__cell--past" : ""} ${current ? "timeline__cell--current" : ""}`}
                    title={`Черга ${group}, ${formatTime(start)}–${formatTime(start + 30)}: ${state === "on" ? "світло є" : state === "off" ? "без світла" : "можливе відключення"}`}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
