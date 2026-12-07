// The load-rule form of « Données »: what was typed, its checks, and the rules list it
// gives. Rules have no key of their own and keep their file order, since the first rule
// covering a set's date wins: a rule is found by its position, and its `ruleKeys` entry
// tells whether that position still holds the same rule.
import { z } from "zod";
import type { LoadRule } from "../ranking/index.ts";
import { LOAD_ENTRY_KINDS } from "../reference/enums.ts";
import type { ReferenceParts } from "../reference/types.ts";
import { text } from "./language.ts";

/** The value of « Autre » in the equipment list. */
export const NEW_EQUIPMENT = "+";
/** The value of « En premier » in « Placer après ». */
export const AT_START = "start";

export type LoadEntryKind = (typeof LOAD_ENTRY_KINDS)[number];

/** The fields of the load-rule form, as typed. */
export interface LoadRuleTyped {
  /** The position of the rule before this edit; empty for a new rule. */
  readonly at: string;
  /** The `ruleKeys` entry of that rule. */
  readonly key: string;
  readonly exercise: string;
  readonly from: string;
  readonly until: string;
  readonly entry: string;
  readonly equipment: string;
  readonly newEquipment: string;
  readonly comment: string;
  /** The key of the rule this one follows, or `AT_START`. */
  readonly after: string;
}

export type LoadRuleField =
  "exercise" | "from" | "until" | "entry" | "equipment" | "after";

export interface LoadRuleProblem {
  readonly field: LoadRuleField;
  readonly message: string;
}

/** FNV-1a, enough to tell rules apart in a list of a few hundred. */
function hash(value: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

const cells = (r: LoadRule) =>
  [
    r.exercise,
    r.from,
    r.until ?? "",
    r.entry.kind,
    r.entry.kind === "add_empty_weight" ? r.entry.equipment : "",
    r.entry.kind === "not_comparable" ? (r.entry.comment ?? "") : "",
  ].join("\u0000");

/**
 * One key per rule, from its fields and how many equal rules come before it: the same
 * rule keeps its key when the rules around it move.
 */
export function ruleKeys(rules: readonly LoadRule[]): string[] {
  const seen = new Map<string, number>();
  return rules.map((r) => {
    const h = hash(cells(r));
    const n = seen.get(h) ?? 0;
    seen.set(h, n + 1);
    return `${h}-${String(n)}`;
  });
}

/** The position `at` names, when it still holds the rule of key `key`. */
export function ruleAt(
  rules: readonly LoadRule[],
  at: string,
  key: string,
): number | undefined {
  if (!/^\d+$/.test(at)) return undefined;
  const i = Number(at);
  return ruleKeys(rules)[i] === key ? i : undefined;
}

/** The form of a saved rule, before any change. */
export function loadRuleTyped(
  rules: readonly LoadRule[],
  at: number,
): LoadRuleTyped {
  const keys = ruleKeys(rules);
  const r = rules[at];
  if (r === undefined) throw new RangeError(`no load rule at ${String(at)}`);
  return {
    at: String(at),
    key: keys[at] ?? "",
    exercise: r.exercise,
    from: r.from,
    until: r.until ?? "",
    entry: r.entry.kind,
    equipment: r.entry.kind === "add_empty_weight" ? r.entry.equipment : "",
    newEquipment: "",
    comment: r.entry.kind === "not_comparable" ? (r.entry.comment ?? "") : "",
    after: at === 0 ? AT_START : (keys[at - 1] ?? AT_START),
  };
}

/** A form for a new rule, placed after the last one. */
export function newLoadRule(rules: readonly LoadRule[]): LoadRuleTyped {
  return {
    at: "",
    key: "",
    exercise: "",
    from: "",
    until: "",
    entry: "as_entered",
    equipment: "",
    newEquipment: "",
    comment: "",
    after: ruleKeys(rules).at(-1) ?? AT_START,
  };
}

const isoDate = z.iso.date();
const isEntry = (v: string): v is LoadEntryKind =>
  (LOAD_ENTRY_KINDS as readonly string[]).includes(v);

/**
 * The rule the form gives, or its first problem. The equipment and comment only count
 * for the entry that uses them, whatever the hidden fields hold.
 */
export function readLoadRule(
  typed: LoadRuleTyped,
  saved: ReferenceParts,
): LoadRule | LoadRuleProblem {
  const p = text().import.edit.rules.problems;
  if (!saved.exercises?.has(typed.exercise)) {
    return { field: "exercise", message: p.exerciseUnknown };
  }
  const from = typed.from.trim();
  if (!isoDate.safeParse(from).success) {
    return { field: "from", message: p.fromInvalid };
  }
  const until = typed.until.trim();
  if (until !== "" && !isoDate.safeParse(until).success) {
    return { field: "until", message: p.untilInvalid };
  }
  if (until !== "" && until < from) {
    return { field: "until", message: p.untilBeforeFrom };
  }
  if (!isEntry(typed.entry)) {
    return { field: "entry", message: p.entryInvalid };
  }
  const others = ruleKeys(saved.loadRules ?? []).filter(
    (k) => k !== typed.key || typed.at === "",
  );
  if (typed.after !== AT_START && !others.includes(typed.after)) {
    return { field: "after", message: p.afterUnknown };
  }
  const base = { exercise: typed.exercise, from, until: until || null };
  switch (typed.entry) {
    case "add_empty_weight": {
      const equipment = (
        typed.equipment === NEW_EQUIPMENT ? typed.newEquipment : typed.equipment
      ).trim();
      if (equipment === "") {
        return { field: "equipment", message: p.equipmentEmpty };
      }
      return { ...base, entry: { kind: "add_empty_weight", equipment } };
    }
    case "not_comparable": {
      const comment = typed.comment.trim();
      return {
        ...base,
        entry: { kind: "not_comparable", comment: comment || null },
      };
    }
    case "as_entered":
      return { ...base, entry: { kind: "as_entered" } };
  }
}

/**
 * The rules with `row` saved: the original rule at `typed.at` taken out, if any, and
 * `row` put right after the rule of key `typed.after`, or first.
 */
export function withLoadRule(
  rules: readonly LoadRule[],
  typed: Pick<LoadRuleTyped, "at" | "after">,
  row: LoadRule,
): LoadRule[] {
  const keys = ruleKeys(rules);
  const rest = rules
    .map((rule, i) => ({ rule, key: keys[i] }))
    .filter((_, i) => String(i) !== typed.at);
  const at =
    typed.after === AT_START
      ? 0
      : rest.findIndex((r) => r.key === typed.after) + 1;
  rest.splice(at, 0, { rule: row, key: "" });
  return rest.map((r) => r.rule);
}

/** The rules with the one at `at` swapped with its neighbour, if it has one. */
export function movedLoadRule(
  rules: readonly LoadRule[],
  at: number,
  direction: "up" | "down",
): LoadRule[] {
  const other = direction === "up" ? at - 1 : at + 1;
  const list = [...rules];
  const a = list[at];
  const b = list[other];
  if (a === undefined || b === undefined) return list;
  list[at] = b;
  list[other] = a;
  return list;
}
