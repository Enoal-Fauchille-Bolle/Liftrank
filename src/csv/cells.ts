import { z } from "zod";

// Cells arrive as trimmed strings. `z.coerce.number()` is avoided on purpose: it turns
// an empty cell into 0, and "empty" and "0" mean different things in the data.
const isNumber = (s: string) => s !== "" && Number.isFinite(Number(s));

export const nonEmpty = z.string().min(1, "must not be empty");
export const num = z
  .string()
  .refine(isNumber, "expected a number")
  .transform(Number);
export const positive = num.refine((n) => n > 0, "must be greater than 0");
export const notNegative = num.refine((n) => n >= 0, "must not be negative");

/** An empty cell becomes `null`; anything else must satisfy `schema`. */
export const emptyAsNull = <T extends z.ZodType>(schema: T) =>
  z.union([z.literal("").transform(() => null), schema]);
