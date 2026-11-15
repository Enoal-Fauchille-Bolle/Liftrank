/**
 * French dictionary order for the names a person reads ("Épaules" before
 * "Triceps"). The ranking keeps code point order, which the golden files
 * depend on, so pages sort again with this.
 */
export const compareFrench = new Intl.Collator("fr").compare;
