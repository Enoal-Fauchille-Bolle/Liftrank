import { z } from "zod";

// Cells arrive as trimmed strings. `z.coerce.number()` is avoided on purpose: it turns
// an empty cell into 0, and "empty" and "0" mean different things in the data.
// Plain decimal numbers only: `Number()` alone would also take "1e3", "0x10", ".5" or "+5".
const isNumber = (s: string) =>
  /^-?\d+(\.\d+)?$/.test(s) && Number.isFinite(Number(s));

export const nonEmpty = z.string().min(1, "must not be empty");
export const num = z
  .string()
  .refine(isNumber, "expected a number")
  .transform(Number);
export const positive = num.refine((n) => n > 0, "must be greater than 0");
export const notNegative = num.refine((n) => n >= 0, "must not be negative");

/**
 * An empty cell becomes `null`; anything else must satisfy `schema`. A plain union would
 * hide the reason behind "Invalid input", so the inner issues are passed through.
 */
export const emptyAsNull = <T extends z.ZodType>(schema: T) =>
  z.string().transform((cell, ctx): z.output<T> | null => {
    if (cell === "") return null;
    const result = schema.safeParse(cell);
    if (result.success) return result.data;
    for (const issue of result.error.issues) {
      ctx.addIssue({ code: "custom", message: issue.message });
    }
    return z.NEVER;
  });
