import type { IsoDate } from "./types.ts";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Builds an ISO date, rejecting impossible days such as 31 February. */
export function isoDate(year: number, month: number, day: number): IsoDate {
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  if (
    !Number.isInteger(year) ||
    year < 1 ||
    year > 9999 ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new RangeError(
      `Invalid date: ${String(year)}-${String(month)}-${String(day)}`,
    );
  }
  return date.toISOString().slice(0, 10);
}

export function parseIsoDate(text: string): IsoDate {
  const match = ISO_DATE.exec(text);
  if (match === null) {
    throw new RangeError(`Invalid ISO date: ${text}`);
  }
  return isoDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

/** Adds whole days, in UTC so time zones and daylight saving never shift the result. */
export function addDays(date: IsoDate, days: number): IsoDate {
  const [year, month, day] = parseIsoDate(date).split("-").map(Number) as [
    number,
    number,
    number,
  ];
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}
