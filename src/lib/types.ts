export type SourceId = "official" | "aggregator" | "demo";
export type DataStatus = "live" | "cached" | "demo";

export interface Outage {
  /** Хвилини від 00:00 за київським часом */
  start: number;
  end: number;
  possible?: boolean;
}

export interface DaySchedule {
  /** YYYY-MM-DD, дата за київським часом */
  date: string;
  groups: Record<string, Outage[]>;
}

export interface SourceInfo {
  id: SourceId;
  name: string;
  url: string;
  official: boolean;
  note?: string;
}

export interface SchedulePayload {
  city: string;
  groups: string[];
  days: DaySchedule[];
  updatedAt: string;
  checkedAt: string;
  source: SourceInfo;
  status: DataStatus;
  warnings: string[];
}

export interface ProviderResult {
  days: DaySchedule[];
  updatedAt: string;
  source: SourceInfo;
}

export interface ScheduleProvider {
  load(): Promise<ProviderResult>;
}

export interface AddressChoice {
  id: string;
  label: string;
}

export interface AddressScheduleResult {
  groups: string[];
  days: DaySchedule[];
  source: SourceInfo;
  reason?: string;
}
