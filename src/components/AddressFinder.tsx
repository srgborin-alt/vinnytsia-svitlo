"use client";

import { useEffect, useState } from "react";

import { formatDateUk, formatTime } from "@/lib/time";
import type { AddressChoice, AddressScheduleResult } from "@/lib/types";

const STEP_LABELS = ["Населений пункт", "Вулиця", "Будинок"];
const STEP_PLACEHOLDERS = ["Наприклад: Вінниця", "Наприклад: Соборна", "Наприклад: 2"];

interface Props {
  onSelectGroup: (group: string) => void;
}

export default function AddressFinder({ onSelectGroup }: Props) {
  const [path, setPath] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [choices, setChoices] = useState<AddressChoice[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AddressScheduleResult | null>(null);

  const step = path.length;

  useEffect(() => {
    if (step >= 3 || query.trim().length < (step === 2 ? 1 : 2)) {
      setChoices([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setBusy(true);
      setError(null);
      try {
        const params = new URLSearchParams({ step: String(step), q: query.trim(), path: path.join(",") });
        const response = await fetch(`/api/address/lookup?${params}`, { signal: controller.signal });
        const data = (await response.json()) as { choices?: AddressChoice[]; error?: string };
        if (!response.ok) throw new Error(data.error ?? "Довідник адрес недоступний");
        setChoices(data.choices ?? []);
      } catch (cause) {
        if ((cause as Error).name !== "AbortError") {
          setError(cause instanceof Error ? cause.message : "Помилка пошуку адреси");
        }
      } finally {
        setBusy(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, path, step]);

  function choose(choice: AddressChoice) {
    setPath((previous) => [...previous, choice.id]);
    setQuery("");
    setChoices([]);
    setResult(null);
    setError(null);
  }

  function reset() {
    setPath([]);
    setQuery("");
    setChoices([]);
    setResult(null);
    setError(null);
  }

  async function loadSchedule() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/address/schedule?address=${encodeURIComponent(path.join("/"))}`);
      const data = (await response.json()) as AddressScheduleResult & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Не вдалося отримати графік");
      setResult(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося отримати графік");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card address-card" id="address">
      <div className="section-head">
        <div>
          <span className="eyebrow">Офіційний сайт обленерго</span>
          <h2>Знайдіть свою чергу за адресою</h2>
        </div>
        <button type="button" className="ghost-button" onClick={reset}>
          Скинути
        </button>
      </div>
      <p className="section-note">
        Пошук використовує відкритий довідник і форму Вінницяобленерго. Адреса та номер рахунку нікуди не надсилаються, окрім офіційного сайту оператора.
      </p>

      {step < 3 ? (
        <>
          <label className="field-label" htmlFor="address-query">
            Крок {step + 1} з 3 · {STEP_LABELS[step]}
          </label>
          <div className="input-row">
            <input
              id="address-query"
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={STEP_PLACEHOLDERS[step]}
              autoComplete="off"
            />
            {busy && <span className="input-hint">Пошук…</span>}
          </div>
          {choices.length > 0 && (
            <ul className="suggestions">
              {choices.map((choice) => (
                <li key={choice.id}>
                  <button type="button" onClick={() => choose(choice)}>{choice.label}</button>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <div className="address-done">
          <p>Адресу знайдено. Запитуємо графік на офіційному сайті…</p>
          <button type="button" className="primary-button" onClick={loadSchedule} disabled={busy}>
            {busy ? "Завантаження…" : "Перевірити графік"}
          </button>
        </div>
      )}

      {path.length > 0 && (
        <p className="breadcrumbs">
          {path.map((item, index) => (
            <span key={`${index}-${item}`}>
              {index > 0 && " › "}
              <button
                type="button"
                onClick={() => {
                  setPath(path.slice(0, index));
                  setQuery("");
                  setResult(null);
                }}
              >
                {STEP_LABELS[index]}
              </button>
            </span>
          ))}
        </p>
      )}

      {error && <div className="alert alert--warn">{error}</div>}

      {result && (
        <div className="address-result">
          <strong>
            {result.groups.length > 0 ? `Ваша черга: ${result.groups.join(", ")}` : "Чергу не визначено"}
          </strong>
          {result.reason && <p>{result.reason}</p>}
          {result.groups.map((group) => (
            <button key={group} type="button" className="ghost-button" onClick={() => onSelectGroup(group)}>
              Показати чергу {group} на дошці
            </button>
          ))}
          <ul className="address-days">
            {result.days.map((day) => (
              <li key={day.date}>
                {formatDateUk(day.date, { day: "2-digit", month: "2-digit" })}:{" "}
                {Object.entries(day.groups)
                  .map(([group, outages]) => `${group} — ${outages.map((item) => `${formatTime(item.start)}–${formatTime(item.end)}`).join(", ") || "без відключень"}`)
                  .join(" · ")}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
