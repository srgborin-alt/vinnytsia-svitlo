import { mergeOutages } from "./schedule-utils";
import { addDays, kyivTime } from "./time";
import type { Outage, SchedulePayload } from "./types";

export const DEFAULT_GROUPS = [
  "1.1", "1.2", "2.1", "2.2", "3.1", "3.2",
  "4.1", "4.2", "5.1", "5.2", "6.1", "6.2",
];

function demoOutages(index: number, dayOffset: number): Outage[] {
  const shift = ((index * 45 + dayOffset * 60) % 480) - 120;
  const first = Math.max(6 * 60, Math.min(14 * 60, 8 * 60 + shift));
  const second = Math.max(16 * 60, Math.min(22 * 60, 17 * 60 + (shift % 120)));
  return mergeOutages([
    { start: first, end: first + 120 },
    { start: second, end: Math.min(24 * 60, second + 120) },
  ]);
}

/** Демонстраційні дані, щоб інтерфейс працював навіть без доступу до джерел. */
export function demoPayload(): SchedulePayload {
  const today = kyivTime().dateKey;
  const now = new Date().toISOString();
  const days = [0, 1].map((offset) => {
    const date = addDays(today, offset);
    return {
      date,
      groups: Object.fromEntries(DEFAULT_GROUPS.map((group, index) => [group, demoOutages(index, offset)])),
    };
  });

  return {
    city: "Вінниця",
    groups: DEFAULT_GROUPS,
    days,
    updatedAt: now,
    checkedAt: now,
    status: "demo",
    source: {
      id: "demo",
      name: "Демонстраційні дані",
      url: "https://www.voe.com.ua/disconnection/detailed",
      official: false,
    },
    warnings: [
      "Не вдалося отримати актуальний графік. Показано демонстраційні дані — не використовуйте їх для планування.",
    ],
  };
}
