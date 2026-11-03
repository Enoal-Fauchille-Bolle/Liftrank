import { isoDate } from "../ranking/dates.ts";
import type { IsoDate } from "../ranking/types.ts";

const FRENCH_MONTHS: ReadonlyMap<string, number> = new Map([
  ["janv", 1],
  ["févr", 2],
  ["mars", 3],
  ["avr", 4],
  ["mai", 5],
  ["juin", 6],
  ["juil", 7],
  ["août", 8],
  ["sept", 9],
  ["oct", 10],
  ["nov", 11],
  ["déc", 12],
]);

// "1 nov. 2026, 11:26": `\p{L}` because `\w` misses accented letters such as "févr".
const FRENCH_DATE = /^(\d+) ([\p{L}\p{N}_]+)\.? (\d{4})/u;

/** Calendar date of a French Hevy export timestamp; the time of day is ignored. */
export function parseHevyDate(text: string): IsoDate {
  const match = FRENCH_DATE.exec(text.trim());
  const month =
    match?.[2] === undefined ? undefined : FRENCH_MONTHS.get(match[2]);
  if (match === null || month === undefined) {
    throw new RangeError(`Unrecognized Hevy date: ${text}`);
  }
  return isoDate(Number(match[3]), month, Number(match[1]));
}

const FRENCH_DATETIME =
  /^(\d+) ([\p{L}\p{N}_]+)\.? (\d{4}), (\d{1,2}):(\d{2})$/u;

const twoDigits = (n: number) => String(n).padStart(2, "0");

/** Date and time of a French Hevy export timestamp, written `YYYY-MM-DDTHH:MM`. */
export function parseHevyDateTime(text: string): string {
  const match = FRENCH_DATETIME.exec(text.trim());
  const month =
    match?.[2] === undefined ? undefined : FRENCH_MONTHS.get(match[2]);
  const hour = Number(match?.[4]);
  const minute = Number(match?.[5]);
  if (match === null || month === undefined || hour > 23 || minute > 59) {
    throw new RangeError(`Unrecognized Hevy date and time: ${text}`);
  }
  const date = isoDate(Number(match[3]), month, Number(match[1]));
  return `${date}T${twoDigits(hour)}:${twoDigits(minute)}`;
}
