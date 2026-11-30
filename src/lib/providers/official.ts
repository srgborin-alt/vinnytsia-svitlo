import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";

import { mergeOutages } from "../schedule-utils";
import { kyivTime } from "../time";
import type { AddressChoice, AddressScheduleResult, Outage } from "../types";

const BASE_URL = process.env.OFFICIAL_SITE_URL ?? "https://www.voe.com.ua";
const FORM_PATH = "/disconnection/detailed";
const FORM_URL = `${BASE_URL}${FORM_PATH}`;
const FORM_ID = "disconnection_detailed_search_form";
const USER_AGENT = "vinnytsia-svitlo/0.1 (Mozilla/5.0)";
const BUILD_ID_RE = /^form-[A-Za-z0-9_-]{20,100}$/;
const CHALLENGE_MARKERS = ["Just a moment", "challenge-platform", "cf-chl", "Attention Required!", "Verify you are human"];
const CONFIRMED_LEVEL = 3;
const MAX_DAYS = 7;

export const OFFICIAL_BLOCK_MESSAGE =
  "Офіційний сайт Вінницяобленерго з 28.10.2026 знаходиться за перевіркою Cloudflare, тому запит до нього з цього сервера не проходить.";

export class OfficialUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OfficialUnavailableError";
  }
}

function assertNoChallenge(html: string): void {
  const head = html.slice(0, 20_000);
  if (CHALLENGE_MARKERS.some((marker) => head.includes(marker))) {
    throw new OfficialUnavailableError(OFFICIAL_BLOCK_MESSAGE);
  }
}

async function request(url: string, init?: RequestInit): Promise<string> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
      "Accept-Language": "uk-UA,uk;q=0.9",
      ...init?.headers,
    },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
    redirect: "follow",
  });
  const html = await response.text();
  if (!response.ok) {
    throw new OfficialUnavailableError(`Вінницяобленерго відповів ${response.status}`);
  }
  assertNoChallenge(html);
  return html;
}

async function formBuildId(): Promise<string> {
  const html = await request(FORM_URL);
  const $ = cheerio.load(html);
  const form = $(`form#${FORM_ID}`);
  if (form.length === 0) {
    throw new OfficialUnavailableError("Форма пошуку за адресою змінилася або недоступна");
  }
  const buildId = form.find('input[name="form_build_id"]').first().attr("value") ?? "";
  const formId = form.find('input[name="form_id"]').first().attr("value");
  if (formId !== FORM_ID || !BUILD_ID_RE.test(buildId)) {
    throw new OfficialUnavailableError("Форма пошуку за адресою змінилася");
  }
  return buildId;
}

function cleanLabel(value: string): string {
  return value.replace(/\s+/g, " ").replace(/^[.!?\s]+|[.!?\s]+$/g, "").replace(/\.\./g, ".").trim();
}

/** Підказки з відкритих автозаповнювачів форми обленерго. */
export async function lookupAddress(step: number, path: string[], query: string): Promise<AddressChoice[]> {
  if (query.trim().length < 1) return [];
  let url: string;
  if (step === 0) {
    url = `${FORM_URL}/autocomplete/read_city?q=${encodeURIComponent(query)}`;
  } else if (step === 1 && /^\d+$/.test(path[0] ?? "")) {
    url = `${FORM_URL}/autocomplete/read_street/${path[0]}?q=${encodeURIComponent(query)}`;
  } else if (step === 2 && /^\d+$/.test(path[1] ?? "")) {
    url = `${FORM_URL}/autocomplete/read_house/${path[1]}?q=${encodeURIComponent(query.replace(/[\s№-]+/g, ""))}`;
  } else {
    return [];
  }

  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json", "Accept-Language": "uk-UA,uk;q=0.9" },
    signal: AbortSignal.timeout(12_000),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new OfficialUnavailableError(
      `Довідник адрес Вінницяобленерго зараз недоступний (HTTP ${response.status}). Скористайтеся загальним графіком черг вище.`,
    );
  }

  const payload: unknown = await response.json();
  if (!Array.isArray(payload)) return [];

  const method = step === 0 ? "read_city" : step === 1 ? "read_street" : "read_house";
  const choices: AddressChoice[] = [];
  for (const item of payload.slice(0, 100)) {
    if (typeof item !== "object" || item === null) continue;
    const entry = item as { value?: unknown; label?: unknown };
    if (typeof entry.label !== "string" || entry.label.length > 2000) continue;
    const $ = cheerio.load(entry.label);
    const node = $.root().find(".change_api_autocomplit").first();
    if (node.length === 0 || node.attr("data-method") !== method) continue;
    const id = node.attr("data-id") ?? "";
    if (!/^\d{1,12}$/.test(id)) continue;
    const raw = typeof entry.value === "string" ? entry.value : node.text();
    const label = cleanLabel(raw);
    if (label) choices.push({ id, label });
  }
  return choices.slice(0, 30);
}

function parseDayLabel(label: string): string | null {
  const match = /(\d{1,2})\.(\d{1,2})/.exec(label.slice(0, 40));
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const todayKey = kyivTime().dateKey;
  const [year] = todayKey.split("-").map(Number);
  let best: Date | null = null;
  for (const candidateYear of [year - 1, year, year + 1]) {
    const date = new Date(Date.UTC(candidateYear, month - 1, day));
    if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) continue;
    if (!best || Math.abs(date.getTime() - Date.parse(`${todayKey}T00:00:00Z`)) < Math.abs(best.getTime() - Date.parse(`${todayKey}T00:00:00Z`))) {
      best = date;
    }
  }
  return best ? best.toISOString().slice(0, 10) : null;
}

function parseSpan(style: string): [number, number] | null {
  const start = /--start\s*:\s*([\d.]+)/.exec(style);
  const size = /--size\s*:\s*([\d.]+)/.exec(style);
  if (!start || !size) return null;
  const from = Number(start[1]);
  const length = Number(size[1]);
  if (!Number.isFinite(from) || !Number.isFinite(length) || from < 0 || length <= 0 || from + length > 100.001) return null;
  const begin = Math.round(from * 0.6);
  const end = Math.round((from + length) * 0.6);
  return begin < end ? [begin, end] : null;
}

function parseCell(cell: cheerio.Cheerio<AnyNode>, hour: number): [number, number, boolean][] | null {
  const classes = new Set((cell.attr("class") ?? "").split(/\s+/).filter(Boolean));
  const block = cell.find(".hour_block").first();
  for (const name of (block.attr("class") ?? "").split(/\s+/).filter(Boolean)) classes.add(name);

  const off = classes.has("has_disconnection");
  if (off && classes.has("no_disconnection")) return null;

  const levels = [...classes].map((name) => /^confirm_(\d{1,2})$/.exec(name)).filter((m): m is RegExpExecArray => m !== null).map((m) => Number(m[1]));
  const possible = classes.has("confirmed") ? false : levels.length > 0 ? Math.max(...levels) < CONFIRMED_LEVEL : false;

  const fills = cell.find(".fill").toArray().slice(0, 4);
  if (fills.length > 0) {
    const spans: [number, number, boolean][] = [];
    for (const fill of fills) {
      const span = parseSpan(fill.attribs.style ?? "");
      if (!span) return null;
      const fillClasses = new Set((fill.attribs.class ?? "").split(/\s+/).filter(Boolean));
      const fillLevels = [...fillClasses].map((name) => /^confirm_(\d{1,2})$/.exec(name)).filter((m): m is RegExpExecArray => m !== null).map((m) => Number(m[1]));
      const fillPossible = fillClasses.has("confirmed") ? false : fillLevels.length > 0 ? Math.max(...fillLevels) < CONFIRMED_LEVEL : possible;
      spans.push([hour * 60 + span[0], hour * 60 + span[1], fillPossible]);
    }
    return spans;
  }

  if ([...classes].some((name) => name.endsWith("first_half") || name.endsWith("first-half"))) {
    return [[hour * 60, hour * 60 + 30, possible]];
  }
  if ([...classes].some((name) => name.endsWith("second_half") || name.endsWith("second-half"))) {
    return [[hour * 60 + 30, hour * 60 + 60, possible]];
  }
  if (off) return [[hour * 60, hour * 60 + 60, possible]];
  if (classes.has("no_disconnection")) return [];
  return null;
}

function parseTableQueue(table: cheerio.Cheerio<AnyNode>): string | null {
  const text = table.find("p").first().text().replace(/\s+/g, " ").trim().slice(0, 120);
  const match = /(\d{1,2})\s*[.,]\s*(\d{1,2})\s*черг/i.exec(text) ?? /черга\s*№?\s*(\d{1,2})\s*[.,]\s*(\d{1,2})/i.exec(text);
  return match ? `${match[1]}.${match[2]}` : null;
}

/** Парсить таблицю форми обленерго: черга адреси + добові графіки. */
export function parseOfficialPage(html: string): AddressScheduleResult {
  const $ = cheerio.load(html);
  const queues: string[] = [];
  const dayMap = new Map<string, Record<string, Outage[]>>();

  $("div.disconnection-detailed-table").each((_, tableNode) => {
    const table = $(tableNode);
    const group = parseTableQueue(table);
    const container = table.find("div.disconnection-detailed-table-container").first();
    if (container.length === 0) return;

    let currentDate: string | null = null;
    let cells: cheerio.Cheerio<AnyNode>[] = [];

    const flush = () => {
      if (!currentDate || cells.length !== 24 || !group) {
        cells = [];
        return;
      }
      const outages: { start: number; end: number; possible: boolean }[] = [];
      for (let hour = 0; hour < 24; hour += 1) {
        const spans = parseCell(cells[hour], hour);
        if (spans === null) return;
        for (const [start, end, possible] of spans) outages.push({ start, end, possible });
      }
      if (!queues.includes(group)) queues.push(group);
      const dayGroups = dayMap.get(currentDate) ?? {};
      dayGroups[group] = mergeOutages(outages);
      dayMap.set(currentDate, dayGroups);
      cells = [];
    };

    container.children().each((_, childNode) => {
      const child = $(childNode);
      if (!child.hasClass("disconnection-detailed-table-cell")) return;
      if (child.hasClass("day_col")) {
        flush();
        currentDate = parseDayLabel(child.text());
        if (!currentDate || dayMap.size >= MAX_DAYS) currentDate = null;
      } else if (child.hasClass("cell") && !child.hasClass("head") && currentDate) {
        cells.push(child);
      }
    });
    flush();
  });

  const days = [...dayMap.entries()]
    .map(([date, groups]) => ({ date, groups }))
    .sort((a, b) => a.date.localeCompare(b.date));

  return {
    groups: queues.sort((a, b) => a.localeCompare(b, "uk", { numeric: true })),
    days,
    source: {
      id: "official",
      name: "АТ «Вінницяобленерго»",
      url: FORM_URL,
      official: true,
    },
    reason: days.length === 0 ? "За цією адресою чергу не показано — можливо, зараз ГПВ не діють." : undefined,
  };
}

/** Графік для конкретної адреси з офіційної форми ( ids: місто/вулиця/будинок ). */
export async function getAddressSchedule(address: string): Promise<AddressScheduleResult> {
  if (!/^\d{1,12}\/\d{1,12}\/\d{1,12}$/.test(address)) {
    throw new OfficialUnavailableError("Некоректний ідентифікатор адреси");
  }
  const buildId = await formBuildId();
  const [cityId, streetId, houseId] = address.split("/");
  const body = new URLSearchParams({
    search_type: "0",
    city: "",
    city_id: cityId,
    street: "",
    street_id: streetId,
    house: "",
    house_id: houseId,
    form_build_id: buildId,
    form_id: FORM_ID,
    search: "Показати",
  });
  const html = await request(FORM_URL, {
    method: "POST",
    body,
    headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
  });
  return parseOfficialPage(html);
}
