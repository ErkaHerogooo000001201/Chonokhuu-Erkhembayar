export const UB_TIME_ZONE = 'Asia/Ulaanbaatar';

const UB_OFFSET_MS = 8 * 60 * 60 * 1000;

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export interface UbDateParts {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
  weekday: number;
}

export function getUlaanbaatarParts(date: Date = new Date()): UbDateParts {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: UB_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
      hour12: false,
    }).formatToParts(date);

    const map: Record<string, string> = {};
    for (const part of parts) {
      map[part.type] = part.value;
    }

    const hour = map.hour === '24' ? '00' : String(map.hour || '00').padStart(2, '0');
    const weekday = map.weekday ? (WEEKDAY_MAP[map.weekday] ?? 0) : 0;

    return {
      year: map.year || '1970',
      month: String(map.month || '01').padStart(2, '0'),
      day: String(map.day || '01').padStart(2, '0'),
      hour,
      minute: String(map.minute || '00').padStart(2, '0'),
      second: String(map.second || '00').padStart(2, '0'),
      weekday,
    };
  } catch {
    const shifted = new Date(date.getTime() + UB_OFFSET_MS);
    return {
      year: String(shifted.getUTCFullYear()),
      month: String(shifted.getUTCMonth() + 1).padStart(2, '0'),
      day: String(shifted.getUTCDate()).padStart(2, '0'),
      hour: String(shifted.getUTCHours()).padStart(2, '0'),
      minute: String(shifted.getUTCMinutes()).padStart(2, '0'),
      second: String(shifted.getUTCSeconds()).padStart(2, '0'),
      weekday: shifted.getUTCDay(),
    };
  }
}

export function getUlaanbaatarDateKey(date: Date = new Date()): string {
  const { year, month, day } = getUlaanbaatarParts(date);
  return `${year}-${month}-${day}`;
}

export function getUlaanbaatarTimeStamp(date: Date = new Date()): string {
  const { hour, minute } = getUlaanbaatarParts(date);
  return `${hour}:${minute}`;
}

export function getUlaanbaatarDateTimeLabel(
  date: Date = new Date(),
  withSeconds = false
): string {
  const { year, month, day, hour, minute, second } = getUlaanbaatarParts(date);
  if (withSeconds) {
    return `${year}.${month}.${day} ${hour}:${minute}:${second}`;
  }
  return `${year}.${month}.${day} · ${hour}:${minute}`;
}

export function getUlaanbaatarHour(date: Date = new Date()): number {
  return Number(getUlaanbaatarParts(date).hour);
}

export function getUlaanbaatarWeekday(date: Date = new Date()): number {
  return getUlaanbaatarParts(date).weekday;
}

export function getUlaanbaatarHourBucket(date: Date = new Date()): string {
  const { year, month, day, hour } = getUlaanbaatarParts(date);
  return `${year}-${month}-${day}-${hour}`;
}

const FUTURE_SKEW_TOLERANCE_MS = 5 * 60 * 1000;

export function normalizeStationEpochMs(ms: number, nowMs: number = Date.now()): number {
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  if (ms > nowMs + FUTURE_SKEW_TOLERANCE_MS) {
    const shifted = ms - UB_OFFSET_MS;
    if (shifted <= nowMs + FUTURE_SKEW_TOLERANCE_MS && nowMs - shifted <= 24 * 60 * 60 * 1000) {
      return shifted;
    }
    return nowMs;
  }
  return ms;
}

export function formatUlaanbaatarFromIso(isoStr?: string | null): string | null {
  if (!isoStr) return null;
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return null;
  const safeMs = normalizeStationEpochMs(d.getTime());
  return getUlaanbaatarDateTimeLabel(new Date(safeMs), false);
}

export function formatUlaanbaatarShortFromIso(isoStr?: string | null): string {
  if (!isoStr) return 'Саяхан';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  const safeMs = normalizeStationEpochMs(d.getTime());
  const { month, day, hour, minute } = getUlaanbaatarParts(new Date(safeMs));
  return `${month}.${day} ${hour}:${minute}`;
}
