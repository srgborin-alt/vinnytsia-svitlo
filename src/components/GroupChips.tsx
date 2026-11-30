"use client";

import type { Outage } from "@/lib/types";

interface Props {
  groups: string[];
  selected: string;
  statuses: Record<string, boolean>;
  onSelect: (group: string) => void;
}

export default function GroupChips({ groups, selected, statuses, onSelect }: Props) {
  return (
    <div className="group-chips" role="group" aria-label="Виберіть чергу">
      {groups.map((group) => (
        <button
          key={group}
          type="button"
          className={`group-chip ${selected === group ? "group-chip--active" : ""}`}
          onClick={() => onSelect(group)}
          aria-pressed={selected === group}
        >
          <span className={`chip-dot ${statuses[group] ? "chip-dot--off" : "chip-dot--on"}`} aria-hidden="true" />
          <span>Черга {group}</span>
        </button>
      ))}
    </div>
  );
}

export function buildStatuses(groups: string[], dayGroups: Record<string, Outage[]>, minutes: number): Record<string, boolean> {
  const statuses: Record<string, boolean> = {};
  for (const group of groups) {
    statuses[group] = (dayGroups[group] ?? []).some((item) => minutes >= item.start && minutes < item.end);
  }
  return statuses;
}
