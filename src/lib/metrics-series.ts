export type DailyPoint = { day: string; count: number };
export type PeriodRange = { from: Date; to: Date };
export type PeriodError = "invalid" | "order" | "future" | "tooLong";

const DAY = 86400000;
export const MAX_PERIOD_DAYS = 366;

function utcDay(value: Date) {
  return Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
}

function dayKey(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}

function isUtcDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function utcDateValue(value: Date) {
  return value.toISOString().slice(0, 10);
}

export function fillDailySeries(series: DailyPoint[], from: Date, to: Date) {
  const counts = new Map(series.map(point => [point.day, point.count]));
  const days: DailyPoint[] = [];
  for (let cursor = utcDay(from); cursor <= utcDay(to); cursor += DAY) {
    const day = dayKey(cursor);
    days.push({ day, count: counts.get(day) ?? 0 });
  }
  return days;
}

export function rate(part: number, total: number) {
  if (!total) return null;
  return part / total;
}

export function presetPeriod(days: number, now = new Date()): PeriodRange {
  const to = new Date(now);
  return { from: new Date(to.getTime() - days * DAY), to };
}

export function customPeriod(fromDay: string, toDay: string, now = new Date()): PeriodRange | { error: PeriodError } {
  if (!isUtcDate(fromDay) || !isUtcDate(toDay)) return { error: "invalid" };
  if (fromDay > toDay) return { error: "order" };
  if (fromDay > utcDateValue(now)) return { error: "future" };
  const from = new Date(fromDay + "T00:00:00.000Z");
  const end = new Date(toDay + "T23:59:59.999Z");
  let to = end.getTime() > now.getTime() ? new Date(now) : end;
  if (!(from.getTime() < to.getTime())) to = new Date(from.getTime() + 1);
  if (to.getTime() - from.getTime() > MAX_PERIOD_DAYS * DAY) return { error: "tooLong" };
  return { from, to };
}
