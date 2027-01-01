import { isoDate } from "../ranking/dates.ts";
import type { IsoDate } from "../ranking/types.ts";

// The export follows the language Hevy is set to.
const MONTHS: ReadonlyMap<string, number> = new Map([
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
  ["Jan", 1],
  ["Feb", 2],
  ["Mar", 3],
  ["Apr", 4],
  ["May", 5],
  ["Jun", 6],
  ["Jul", 7],
  ["Aug", 8],
  ["Sep", 9],
  ["Oct", 10],
  ["Nov", 11],
  ["Dec", 12],
]);

// "1 nov. 2026, 11:26" or "1 Nov 2026, 11:26": `\p{L}` because `\w` misses accented letters such as "févr".
const DATE = /^(\d+) ([\p{L}\p{N}_]+)\.? (\d{4})/u;

/** Calendar date of a Hevy export timestamp; the time of day is ignored. */
export function parseHevyDate(text: string): IsoDate {
  const match = DATE.exec(text.trim());
  const month = match?.[2] === undefined ? undefined : MONTHS.get(match[2]);
  if (match === null || month === undefined) {
    throw new RangeError(`Unrecognized Hevy date: ${text}`);
  }
  return isoDate(Number(match[3]), month, Number(match[1]));
}

const DATETIME = /^(\d+) ([\p{L}\p{N}_]+)\.? (\d{4}), (\d{1,2}):(\d{2})$/u;

const twoDigits = (n: number) => String(n).padStart(2, "0");

/** Date and time of a Hevy export timestamp, written `YYYY-MM-DDTHH:MM`. */
export function parseHevyDateTime(text: string): string {
  const match = DATETIME.exec(text.trim());
  const month = match?.[2] === undefined ? undefined : MONTHS.get(match[2]);
  const hour = Number(match?.[4]);
  const minute = Number(match?.[5]);
  if (match === null || month === undefined || hour > 23 || minute > 59) {
    throw new RangeError(`Unrecognized Hevy date and time: ${text}`);
  }
  const date = isoDate(Number(match[3]), month, Number(match[1]));
  return `${date}T${twoDigits(hour)}:${twoDigits(minute)}`;
}
