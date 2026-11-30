import * as cheerio from "cheerio";

import { outagesFromIntervals, type RawInterval } from "../schedule-utils";
import { addDays, kyivTime, parseLocalStamp } from "../time";
import type { DaySchedule, Outage, ProviderResult } from "../types";

const BASE_URL = process.env.FALLBACK_SITE_URL ?? "https://bezsvitla.com.ua";
const CITY_PATH = "/vinnytska-oblast/vinnica";
const USER_AGENT = "vinnytsia-svitlo/0.1 (Mozilla/5.0; local project)";

async function fetchPage(path: string): Promise<string> {
  const response = await fetch(`${BASE_URL}${path}`, {
    headers: { "User-Agent": USER_AGENT, Accept: "text/html,charset=utf-8", "Accept-Language": "uk-UA,uk;q=0.9" },
    signal: AbortSignal.timeout(15_000),
    next: { revalidate: 300 },
  });
  if (!response.ok) {
    throw new Error(`Aggregator responded with ${response.status}`);
  }
  return response.text();
}

interface ParsedPage {
  date?: string;
  groups: Record<string, Outage[]>;
  updatedAt?: string;
}

function parsePage(html: string): ParsedPage {
  const $ = cheerio.load(html);
  const groups: Record<string, Outage[]> = {};
  let date: string | undefined;
  let updatedAt: string | undefined;

  $("article.bz-schedule-card").each((_, element) => {
    const card = $(element);
    const code = card.find("[data-queue-code]").first().attr("data-queue-code")?.trim();
    const holder = card.find("[data-schedule-intervals]").first();
    const raw = holder.attr("data-schedule-intervals");
    if (!code || !raw || raw.length > 20_000) return;

    let intervals: RawInterval[];
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      intervals = parsed as RawInterval[];
    } catch {
      return;
    }

    date ??= holder.attr("data-schedule-date")?.trim() || undefined;
    groups[code] = outagesFromIntervals(intervals.slice(0, 100));

    const stamp = parseLocalStamp(card.find(".bz-schedule-card__updated").first().text());
    if (stamp && (!updatedAt || stamp > updatedAt)) updatedAt = stamp;
  });

  return { date, groups, updatedAt };
}

function sortGroupIds(groups: Record<string, Outage[]>): string[] {
  return Object.keys(groups).sort((a, b) => a.localeCompare(b, "uk", { numeric: true }));
}

/** Агрегатор, який публікує всі черги Вінниці з даних обленерго. */
export const aggregatorProvider = {
  async load(): Promise<ProviderResult> {
    const todayKey = kyivTime().dateKey;
    const tomorrowKey = addDays(todayKey, 1);
    const todayHtml = await fetchPage(CITY_PATH);
    const today = parsePage(todayHtml);

    if (Object.keys(today.groups).length === 0) {
      throw new Error("На сторінці агрегатора немає графіка на сьогодні");
    }

    const days: DaySchedule[] = [{ date: today.date ?? todayKey, groups: today.groups }];

    // Графік на завтра публікується окремою сторінкою; беремо його, коли він є.
    const $ = cheerio.load(todayHtml);
    const tomorrowLink = $(`a.bz-schedule-date-link[href$="${tomorrowKey}"]`).first().attr("href");
    if (tomorrowLink && tomorrowLink !== CITY_PATH && /^\/[\w\-/]+$/.test(tomorrowLink)) {
      try {
        const tomorrow = parsePage(await fetchPage(tomorrowLink));
        if (Object.keys(tomorrow.groups).length > 0) {
          days.push({ date: tomorrow.date ?? tomorrowKey, groups: tomorrow.groups });
        }
      } catch {
        // Графік на завтра ще не опубліковано — це нормальна ситуація.
      }
    }

    return {
      days,
      updatedAt: today.updatedAt ?? new Date().toISOString(),
      source: {
        id: "aggregator",
        name: "Без світла (агрегатор даних Вінницяобленерго)",
        url: `${BASE_URL}${CITY_PATH}`,
        official: false,
        note: "Офіційний сайт обленерго зараз за Cloudflare, тому дані беруться з відкритого дзеркала.",
      },
    };
  },
};

export { sortGroupIds };
