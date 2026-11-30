"use client";

import { useEffect, useState } from "react";

import { stateAt } from "@/lib/schedule-utils";
import { formatTime, kyivTime, type KyivTime } from "@/lib/time";
import type { Outage } from "@/lib/types";

interface Props {
  group: string;
  outages: Outage[];
  dateKey: string;
  now: KyivTime;
}

const STORAGE_KEY = "svitlo:notifications";

export default function NotificationToggle({ group, outages, dateKey, now }: Props) {
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (typeof window === "undefined" || typeof Notification === "undefined") return;
    setEnabled(Notification.permission === "granted" && localStorage.getItem(STORAGE_KEY) === "1");
  }, []);

  useEffect(() => {
    if (!enabled || dateKey !== now.dateKey || typeof Notification === "undefined") return;

    const check = () => {
      const state = stateAt(outages, kyivTime().minutes);
      if (!state.next || state.minutesToChange > 10 || state.minutesToChange <= 0) return;
      const key = `svitlo:notified:${dateKey}:${group}:${state.next.start}`;
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
      new Notification("Невдовзі вимкнуть світло", {
        body: `Черга ${group}: відключення о ${formatTime(state.next.start)} (через ${state.minutesToChange} хв).`,
        icon: "/icon.svg",
      });
    };

    const timer = setInterval(check, 60_000);
    check();
    return () => clearInterval(timer);
  }, [enabled, group, outages, dateKey, now.dateKey]);

  async function toggle() {
    if (typeof Notification === "undefined") {
      setMessage("Цей браузер не підтримує сповіщення");
      return;
    }
    if (enabled) {
      localStorage.removeItem(STORAGE_KEY);
      setEnabled(false);
      setMessage("Сповіщення вимкнено");
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setMessage("Дозвіл на сповіщення не надано");
      return;
    }
    localStorage.setItem(STORAGE_KEY, "1");
    setEnabled(true);
    setMessage(`Нагадаємо за 10 хвилин до відключення черги ${group}`);
  }

  return (
    <div className="notification-control">
      <button type="button" className={`ghost-button ${enabled ? "ghost-button--on" : ""}`} onClick={toggle}>
        <span aria-hidden="true">{enabled ? "🔔" : "🔕"}</span>
        {enabled ? "Сповіщення увімкнено" : "Нагадати перед відключенням"}
      </button>
      {message && <span className="notification-control__hint">{message}</span>}
    </div>
  );
}
