/** The `id` of a form's error message, so the fields it concerns can point to it. */
export const ERROR_ID = "form-error";

/**
 * Screen-reader attributes of a form field: marked invalid when the error concerns it,
 * and described by its hint and by that error.
 */
export function fieldAria(invalid: boolean, hintId?: string) {
  const ids = [hintId, invalid ? ERROR_ID : undefined].filter(
    (id) => id !== undefined,
  );
  return {
    "aria-invalid": invalid ? "true" : undefined,
    "aria-describedby": ids.length > 0 ? ids.join(" ") : undefined,
  };
}
