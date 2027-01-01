import { describe, expect, test } from "vitest";
import { parseHevyDate, parseHevyDateTime } from "./date.ts";

describe("parseHevyDate", () => {
  test.each([
    ["3 janv. 2026, 08:00", "2026-01-03"],
    ["14 févr. 2026, 18:30", "2026-02-14"],
    ["1 mars 2026, 10:00", "2026-03-01"],
    ["9 avr. 2026, 07:15", "2026-04-09"],
    ["31 mai 2026, 12:00", "2026-05-31"],
    ["2 juin 2026, 19:45", "2026-06-02"],
    ["21 juil. 2026, 06:05", "2026-07-21"],
    ["15 août 2026, 17:00", "2026-08-15"],
    ["30 sept. 2026, 09:30", "2026-09-30"],
    ["11 oct. 2026, 11:26", "2026-10-11"],
    ["1 nov. 2026, 11:26", "2026-11-01"],
    ["25 déc. 2026, 23:59", "2026-12-25"],
    ["1 Jan 2026, 11:26", "2026-01-01"],
    ["2 Feb 2026, 11:26", "2026-02-02"],
    ["3 Mar 2026, 11:26", "2026-03-03"],
    ["4 Apr 2026, 11:26", "2026-04-04"],
    ["5 May 2026, 11:26", "2026-05-05"],
    ["6 Jun 2026, 11:26", "2026-06-06"],
    ["7 Jul 2026, 11:26", "2026-07-07"],
    ["8 Aug 2026, 11:26", "2026-08-08"],
    ["9 Sep 2026, 11:26", "2026-09-09"],
    ["10 Oct 2026, 11:26", "2026-10-10"],
    ["11 Nov 2026, 11:26", "2026-11-11"],
    ["12 Dec 2026, 11:26", "2026-12-12"],
  ])("%s", (text, expected) => {
    expect(parseHevyDate(text)).toBe(expected);
  });

  test("ignores surrounding spaces", () => {
    expect(parseHevyDate("  7 oct. 2026, 10:00 ")).toBe("2026-10-07");
  });

  test.each([
    "7 octo. 2026",
    "7 Octo 2026",
    "31 févr. 2026",
    "31 Feb 2026",
    "2026-10-07",
  ])("rejects %s", (text) => {
    expect(() => parseHevyDate(text)).toThrow(RangeError);
  });
});

describe("parseHevyDateTime", () => {
  test.each([
    ["1 nov. 2026, 11:26", "2026-11-01T11:26"],
    ["3 janv. 2026, 08:00", "2026-01-03T08:00"],
    ["14 févr. 2026, 7:05", "2026-02-14T07:05"],
    ["25 déc. 2026, 23:59", "2026-12-25T23:59"],
    ["1 mars 2026, 00:00", "2026-03-01T00:00"],
    ["31 Dec 2026, 12:45", "2026-12-31T12:45"],
  ])("%s", (text, expected) => {
    expect(parseHevyDateTime(text)).toBe(expected);
  });

  test("ignores surrounding spaces", () => {
    expect(parseHevyDateTime("  7 oct. 2026, 10:00 ")).toBe("2026-10-07T10:00");
  });

  test.each([
    "7 oct. 2026",
    "7 octo. 2026, 10:00",
    "7 Octo 2026, 10:00",
    "31 févr. 2026, 10:00",
    "7 oct. 2026, 24:00",
    "7 oct. 2026, 10:60",
    "2026-10-07T10:00",
  ])("rejects %s", (text) => {
    expect(() => parseHevyDateTime(text)).toThrow(RangeError);
  });
});
