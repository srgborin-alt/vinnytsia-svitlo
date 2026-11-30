import { demoPayload } from "./demo";
import { aggregatorProvider, sortGroupIds } from "./providers/aggregator";
import type { SchedulePayload } from "./types";

const CACHE_TTL = 5 * 60 * 1000;

let cached: { payload: SchedulePayload; expiresAt: number } | null = null;

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Невідома помилка при отриманні графіка";
}

export async function getSchedule(force = false): Promise<SchedulePayload> {
  const now = Date.now();
  if (!force && cached && cached.expiresAt > now) return cached.payload;

  try {
    const result = await aggregatorProvider.load();
    const groups = sortGroupIds(result.days[0]?.groups ?? {});
    if (groups.length === 0) throw new Error("Джерело повернуло порожній графік");

    const payload: SchedulePayload = {
      city: "Вінниця",
      groups,
      days: result.days,
      updatedAt: result.updatedAt,
      checkedAt: new Date().toISOString(),
      source: result.source,
      status: "live",
      warnings: [],
    };
    cached = { payload, expiresAt: now + CACHE_TTL };
    return payload;
  } catch (error) {
    const warning = `Актуальне джерело недоступне: ${errorMessage(error)}`;

    if (cached) {
      const stale: SchedulePayload = {
        ...cached.payload,
        status: "cached",
        checkedAt: new Date().toISOString(),
        warnings: [warning, "Показано останній успішно завантажений графік."],
      };
      return stale;
    }

    const demo = demoPayload();
    demo.warnings.unshift(warning);
    return demo;
  }
}
