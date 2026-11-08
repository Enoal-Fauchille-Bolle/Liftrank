import { FONT_FACES } from "./fonts.ts";

// Served at /static/style.css. Kept as a string so the compiled server needs no copied file.
export const STYLE = `
${FONT_FACES}
:root {
  color-scheme: light dark;
  --bg: #f6f7f9;
  --surface: #ffffff;
  --text: #1c2026;
  --muted: #5b6470;
  --border: #d3d8df;
  /* At least 3:1 against the card and the field, for WCAG 1.4.11. */
  --input-border: #848c97;
  --accent: #1e5bc6;
  --accent-text: #ffffff;
  --error: #b3261e;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #14171b;
    --surface: #1d2127;
    --text: #e8eaed;
    --muted: #9aa3ae;
    --border: #353b44;
    --input-border: #6b7480;
    --accent: #6c9cf0;
    --accent-text: #0c1424;
    --error: #f2877f;
  }
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font: 1rem/1.5 Barlow, system-ui, sans-serif;
}
main {
  width: calc(100% - 32px);
  max-width: 24rem;
  margin: 8vh auto 16px;
  padding: 24px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
}
main.wide { max-width: 80rem; margin-top: 24px; }
/* Phones: no card around the page, so the content gets the whole width. */
@media (max-width: 599.98px) {
  body { background: var(--surface); }
  main, main.wide { width: auto; max-width: none; margin: 0; padding: 16px; border: 0; border-radius: 0; }
}
.brand { margin: 0 0 8px; font-size: 1.125rem; font-weight: 700; color: var(--text); text-decoration: none; }
.bar { background: var(--surface); border-bottom: 1px solid var(--border); }
.bar-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 24px;
  max-width: 80rem;
  margin: 0 auto;
  padding: 4px 16px;
}
.bar .brand { margin: 0; }
.bar nav { display: flex; gap: 4px; }
.bar nav a { padding: 10px 12px; border-radius: 8px; color: var(--text); text-decoration: none; }
.bar nav a[aria-current="page"] { background: var(--bg); font-weight: 600; }
.bar form { margin: 0 0 0 auto; }
button.link { width: auto; padding: 10px 0; color: var(--muted); background: none; font-weight: 400; text-decoration: underline; }
/* Phones: app name and logout on the first line, the page links on the second. */
@media (max-width: 599.98px) {
  .bar nav { order: 3; width: 100%; margin-left: -12px; }
}
h1 { margin: 0 0 16px; font-size: 1.5rem; }
p { margin: 0 0 16px; }
.muted { color: var(--muted); }
.error { color: var(--error); font-weight: 600; }
label { display: block; margin-bottom: 4px; font-weight: 600; }
input {
  display: block;
  width: 100%;
  margin-bottom: 16px;
  padding: 10px 12px;
  font: inherit;
  color: var(--text);
  background: var(--bg);
  border: 1px solid var(--input-border);
  border-radius: 8px;
}
input[aria-invalid="true"] { border-color: var(--error); }
.hint { margin: 0 0 4px; font-size: 0.875rem; color: var(--muted); }
button {
  width: 100%;
  padding: 10px 12px;
  font: inherit;
  font-weight: 600;
  color: var(--accent-text);
  background: var(--accent);
  border: 0;
  border-radius: 8px;
  cursor: pointer;
}
button.secondary {
  color: var(--text);
  background: transparent;
  border: 1px solid var(--border);
}
h2 { margin: 24px 0 8px; font-size: 1.125rem; }
.overall {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 1.25rem;
  font-weight: 600;
}
.value {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 8px;
  margin-left: auto;
  font-weight: 600;
  white-space: nowrap;
}
.emblem { flex: none; }
.muscles { display: grid; grid-template-columns: repeat(auto-fill, minmax(22rem, 1fr)); align-items: start; column-gap: 32px; }
@media (max-width: 599.98px) {
  .muscles { grid-template-columns: 1fr; }
}
details { border-top: 1px solid var(--border); }
summary {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  cursor: pointer;
  font-weight: 600;
  list-style: none;
}
summary::-webkit-details-marker { display: none; }
/* A chevron that points right when closed and down when open. */
summary::after {
  content: "";
  flex: none;
  width: 8px;
  height: 8px;
  margin: 0 4px 0 2px;
  border-right: 2px solid var(--muted);
  border-bottom: 2px solid var(--muted);
  transform: rotate(-45deg);
  transition: transform 0.15s;
}
details[open] > summary::after { transform: rotate(45deg); }
@media (prefers-reduced-motion: reduce) {
  summary::after { transition: none; }
}
.lines { margin: 0 0 12px; padding: 0; list-style: none; }
.lines li {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 0 6px 12px;
}
.lines .name { min-width: 0; }
.lines .detail { display: block; font-size: 0.875rem; color: var(--muted); }
/* Very narrow screens: the rank goes under the name instead of squeezing it. */
@media (max-width: 359.98px) {
  .overall, summary, .lines li { flex-wrap: wrap; }
}
details > p { margin: 0 0 8px 12px; }
.review { margin-top: 32px; color: var(--muted); }
.review h2, .review summary { font-weight: 500; }
code { font: 0.875em ui-monospace, monospace; }
code.command { display: inline-block; padding: 6px 10px; background: var(--bg); border: 1px solid var(--border); border-radius: 6px; overflow-wrap: anywhere; }
form { margin-top: 24px; }
a { color: var(--accent); }
h3 { margin: 16px 0 4px; font-size: 1rem; }
/* Columns no narrower than the chart box (360 units), so axis text never shrinks below 11 px. */
.charts { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(22.5rem, 100%), 1fr)); gap: 8px 32px; }
svg.chart { display: block; width: 100%; max-width: 34rem; height: auto; }
/* From 1100 px the page is at least 1000 px wide, so the wide copy keeps 11 px text or more. */
svg.only-wide { display: none; max-width: none; }
@media (min-width: 1100px) {
  svg.only-narrow { display: none; }
  svg.only-wide { display: block; }
}
.chart .band { fill: var(--bg); }
.chart .grid { stroke: var(--border); stroke-width: 1; }
.chart .axis { fill: var(--muted); font: 11px system-ui, sans-serif; }
.chart .line { fill: none; stroke: var(--accent); stroke-width: 2; stroke-linejoin: round; }
.chart .end { fill: var(--accent); }
:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
`;
