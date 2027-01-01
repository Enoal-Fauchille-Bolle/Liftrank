import { FONT_FACES } from "./fonts.ts";

// Served at /static/style.css. Kept as a string so the compiled server needs no copied file.

/** Card colours, also read by the glow strength in `glow.ts`. */
export const SURFACE = { light: "#f8f7f3", dark: "#181b1f" } as const;

/** Light colour tokens: the default, and the light preview of the theme tiles. */
const LIGHT = `
  --bg: #e7e5df;
  --surface: ${SURFACE.light};
  --surface-2: #efede7;
  --line: #d3cfc6;
  --text: #16181b;
  --muted: #575c63;
  /* At least 3:1 against the card and the field, for WCAG 1.4.11. */
  --input-border: #7d828a;
  /* At least 4.5:1 against the page background, for WCAG 1.4.3: links and gains are text. */
  --accent: #b03a0a;
  --accent-text: #ffffff;
  --error: #b3261e;
  --error-text: #ffffff;
  /* A loaded or updated reference file: 4.5:1 or more with --ok-text on it. */
  --ok: #1d7a43;
  --ok-text: #ffffff;
  --rim: #3d424a;
  --locked: #e1ded6;
  --locked-line: #8b8f96;
  --track: #dcd8cf;
  /* Lines of the "Compare" chart, in order: contrast of 4 or more on the cards. */
  --series-1: #1f66d1;
  --series-2: #c8342f;
  --series-3: #1d8046;
  --series-4: #8344d4;
  --series-5: #a86b00;
  --series-6: #0b7f8c;
  --series-7: #c42f86;
  --series-8: #5f7f0f;
  /* 0 in the light theme, 1 in the dark one: picks the glow strength of a ranked card. */
  --dark: 0;
`;

/** Dark colour tokens: the device setting, the picked dark theme and the dark preview. */
const DARK = `
  --bg: #0f1113;
  --surface: ${SURFACE.dark};
  --surface-2: #20242a;
  --line: #2c3137;
  --text: #ecebe6;
  --muted: #9ba2aa;
  --input-border: #6b7480;
  --accent: #ff6b2c;
  --accent-text: #170a03;
  --error: #ff8a80;
  --error-text: #170a03;
  --ok: #3dbd6f;
  --ok-text: #04150a;
  --rim: rgba(0, 0, 0, 0.45);
  --locked: #23272c;
  --locked-line: #5c636b;
  --track: #2c3137;
  --series-1: #5b9cf0;
  --series-2: #f0676b;
  --series-3: #3dbd6f;
  --series-4: #b18af5;
  --series-5: #e2a82a;
  --series-6: #2bbfcc;
  --series-7: #ee6db6;
  --series-8: #9cc83a;
  --dark: 1;
`;

export const STYLE = `
${FONT_FACES}
:root {
  color-scheme: light dark;
  ${LIGHT}
  --condensed: "Barlow Condensed", Barlow, system-ui, sans-serif;
}
/* Dark when the device is dark, unless light was picked, and whenever dark was picked. */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { ${DARK} }
}
:root[data-theme="dark"] { color-scheme: dark; ${DARK} }
:root[data-theme="light"] { color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 1rem/1.5 Barlow, system-ui, sans-serif; }
main { max-width: 80rem; margin: 0 auto; padding: 24px 16px 48px; }
main.narrow { max-width: 26rem; padding-top: 8vh; }
p { margin: 0 0 16px; }
a { color: var(--accent); }
.muted { color: var(--muted); }
.visually-hidden { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
svg.defs { position: absolute; }
:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }

/* Condensed capitals for titles, ranks and labels. */
h1, h2, h3, .brand, .bar nav a, .eyebrow, .rank-name, .count, .you,
.all-ranks summary, .all-ranks .name, .side-item span, .card-rank, .ex-rank, .as-of {
  font-family: var(--condensed);
  text-transform: uppercase;
}
/* "Points" keeps its capital P, so the score stays in mixed case. */
.score { font-family: var(--condensed); }
h1 { margin: 0 0 20px; font-weight: 800; font-size: 2.25rem; line-height: 1; letter-spacing: 0.03em; }
h2 { margin: 0; font-weight: 800; font-size: 1.75rem; letter-spacing: 0.04em; }
h3 { margin: 0; font-weight: 800; font-size: 1.625rem; line-height: 1; letter-spacing: 0.03em; }
.section-head { display: flex; align-items: baseline; gap: 12px; margin: 40px 0 14px; }
.count { color: var(--muted); font-weight: 600; font-size: 1.125rem; letter-spacing: 0.06em; }
.eyebrow { margin: 0; color: var(--muted); font-weight: 700; font-size: 1rem; letter-spacing: 0.14em; }
/* In the rank card of an exercise page, sized like the "Take out of the ranking" button. */
.calc-link { margin: 8px 24px 16px; }
.calc-link .button { display: inline-block; width: auto; padding: 8px 14px; font-size: 1rem; }

/* Top bar */
.bar { background: var(--surface); border-bottom: 1px solid var(--line); }
.bar-inner { display: flex; flex-wrap: wrap; align-items: center; gap: 0 28px; max-width: 80rem; margin: 0 auto; padding: 0 16px; }
.bar.solo .bar-inner { justify-content: center; }
.brand { display: flex; align-items: center; gap: 8px; padding: 12px 0; color: var(--text); text-decoration: none; font-weight: 800; font-size: 1.5rem; letter-spacing: 0.04em; }
.bar nav { display: flex; gap: 4px; }
/* Link icons only show in the phone tab bar. */
.bar nav svg { display: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.bar nav a { position: relative; padding: 16px 12px; color: var(--muted); text-decoration: none; font-weight: 700; font-size: 1.125rem; letter-spacing: 0.06em; }
.bar nav a[aria-current="page"] { color: var(--text); }
.bar nav a[aria-current="page"]::after { content: ""; position: absolute; left: 12px; right: 12px; bottom: 0; height: 3px; background: var(--accent); border-radius: 3px 3px 0 0; }
.bar-tools { display: flex; align-items: center; gap: 16px; margin-left: auto; }
.bar-tools form { margin: 0; }
/* Theme tiles: a preview of the site in each theme, the pressed one outlined and ticked. */
.theme { margin-top: 16px; }
.theme [role="group"] { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.theme button { position: relative; display: flex; flex-direction: column; gap: 10px; padding: 8px 8px 12px; color: var(--muted); background: var(--surface-2); border: 2px solid var(--line); border-radius: 12px; box-shadow: none; font-size: 1rem; letter-spacing: 0.06em; }
.theme button:hover { border-color: var(--muted); }
.theme button[aria-pressed="true"] { color: var(--text); border-color: var(--accent); }
.theme button[aria-pressed="true"]::after { content: ""; position: absolute; top: -9px; right: -9px; width: 24px; height: 24px; border: 2px solid var(--surface); border-radius: 50%; background: var(--accent) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M6 12.5l4 4 8-9' fill='none' stroke='white' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / 16px no-repeat; }
.tile-name { display: flex; align-items: center; justify-content: center; gap: 6px; }
/* On phones the word alone fits the tile; the preview already shows the theme. */
@media (max-width: 479.98px) { .tile-name svg { display: none; } }
.theme svg { flex: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
/* A language tile has no preview: the word alone, with the height of a button. */
.language button { justify-content: center; padding: 14px 8px; }
/* The outline keeps the white of a flag visible on a light tile. */
.theme svg.flag { stroke: none; border-radius: 2px; box-shadow: 0 0 0 1px var(--line); }
/* Each drawing redefines the colour tokens, so it shows its theme whatever the page uses. */
.preview { position: relative; display: block; aspect-ratio: 4 / 3; overflow: hidden; border-radius: 6px; }
.mock { position: absolute; inset: 0; display: flex; flex-direction: column; gap: 8%; padding: 0 10% 10%; background: var(--bg); border: 1px solid var(--line); border-radius: 6px; }
.mock-light { ${LIGHT} }
.mock-dark { ${DARK} }
.mock + .mock { clip-path: polygon(100% 0, 100% 100%, 0 100%); }
/* The bar underlines its current link in the accent colour, as the real one does. */
.mock-bar { flex: none; height: 16%; margin: 0 -11%; background: linear-gradient(var(--accent), var(--accent)) 14% 100% / 22% 2px no-repeat, var(--surface); border-bottom: 1px solid var(--line); }
.mock-card { flex: 1; background: var(--surface); border: 1px solid var(--line); border-radius: 4px; }
.mock-button { flex: none; height: 12%; width: 50%; background: var(--accent); border-radius: 3px; }
/* The settings and logout pills of the top bar, as tall as the theme pill. */
.bar-tools .logout, .bar-tools .settings-link { display: flex; align-items: center; gap: 8px; width: auto; height: 40px; padding: 0 14px; color: var(--text); background: var(--surface-2); border: 1px solid var(--line); border-radius: 99px; box-shadow: none; font: 700 1rem var(--condensed); letter-spacing: 0.06em; text-decoration: none; text-transform: uppercase; }
.bar-tools .logout:hover, .bar-tools .settings-link:hover, .bar-tools .settings-link[aria-current="page"] { border-color: var(--accent); color: var(--accent); }
.logout svg, .settings-link svg { flex: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }

/* Plates */
.plate { display: block; flex: none; }
.plate .rim { fill: none; stroke: var(--rim); stroke-width: 2; }
.plate .hole { fill: var(--surface); }
.plate.locked .locked-face { fill: var(--locked); stroke: var(--locked-line); stroke-width: 2; stroke-dasharray: 4 3; }
.plate.locked .locked-ring { fill: none; stroke: var(--locked-line); stroke-opacity: 0.5; stroke-width: 1.5; }
.plate.locked .lock { fill: var(--locked-line); }
.plate.locked .shackle { fill: none; stroke: var(--locked-line); stroke-width: 2.5; }
.plate.big { filter: drop-shadow(0 10px 18px rgba(0, 0, 0, 0.35)); }
.gauge { position: relative; display: grid; flex: none; place-items: center; }
.gauge > svg:first-child { position: absolute; inset: 0; }
.gauge .track { fill: none; stroke: var(--track); stroke-width: 5; }
.gauge .arc-rim { fill: none; stroke: var(--rim); stroke-width: 7; stroke-linecap: round; }
.gauge .arc { fill: none; stroke-width: 5; stroke-linecap: round; }
/* Strip in the colour of the rank shown. Form cards have none; an orange one was
   considered, and adding .form-card::before { content: ""; display: block; height: 6px;
   background: var(--accent); } would bring it back. Only a div: the charts use the same
   class on SVG bands, whose height must stay their own. */
div.band { height: 6px; background: var(--rank); }

/* Overall rank */
.hero { overflow: hidden; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; }
.hero-body { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 32px; padding: 32px 40px 16px; }
.rank-name { margin: 0; font-weight: 800; font-size: clamp(3rem, 7vw, 5.5rem); line-height: 0.95; letter-spacing: 0.01em; }
.score { margin: 8px 0 10px; color: var(--muted); font-weight: 600; font-size: 1.25rem; }
.score strong { color: var(--text); font-weight: 800; font-size: 2rem; }
.segments { display: grid; grid-template-columns: repeat(10, 1fr); gap: 4px; max-width: 30rem; }
.seg { height: 14px; border: 1px solid var(--rim); border-radius: 3px; background: linear-gradient(90deg, var(--rank) var(--fill), var(--track) var(--fill)); transform: skewX(-14deg); }
.to-next { margin: 10px 0 0; color: var(--muted); }
.to-next strong { color: var(--accent); }
.hero-side { display: flex; flex-direction: column; gap: 18px; }
.side-item { display: flex; align-items: center; gap: 12px; }
.side-item span { display: flex; flex-direction: column; font-weight: 700; font-size: 1.25rem; line-height: 1.1; }
.side-item small { color: var(--muted); font-size: 0.8125rem; letter-spacing: 0.12em; }
.side-item em { color: var(--muted); font-style: normal; font-weight: 600; font-size: 0.9375rem; letter-spacing: 0.04em; }
.as-of { margin: 0; padding: 0 40px 20px; color: var(--muted); font-size: 0.9375rem; letter-spacing: 0.06em; }

/* Every rank, folded under the overall rank; the grid wraps when a scale has many ranks. */
.all-ranks { margin-top: 12px; }
.all-ranks summary { display: inline-flex; align-items: baseline; gap: 10px; padding: 8px 16px; background: var(--surface); border: 1px solid var(--line); border-radius: 99px; list-style: none; cursor: pointer; font-weight: 700; font-size: 1rem; letter-spacing: 0.06em; }
.all-ranks summary::-webkit-details-marker { display: none; }
.all-ranks summary::after { content: ""; align-self: center; width: 7px; height: 7px; margin: 0 2px 4px 4px; border-right: 2px solid var(--muted); border-bottom: 2px solid var(--muted); transform: rotate(45deg); }
.all-ranks[open] summary::after { margin-bottom: -2px; transform: rotate(-135deg); }
.all-ranks summary .count { font-size: 0.9375rem; }
.all-ranks ol { display: grid; grid-template-columns: repeat(auto-fill, minmax(5.25rem, 1fr)); gap: 14px 6px; margin: 10px 0 0; padding: 18px 12px 12px; list-style: none; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; }
.all-ranks li { position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 14px 2px 8px; border-radius: 12px; }
.all-ranks .name { font-weight: 700; font-size: 0.9375rem; white-space: nowrap; }
.all-ranks li.ahead { opacity: 0.45; }
.all-ranks li.current { background: var(--surface-2); outline: 2px solid var(--accent); }
.all-ranks .you { position: absolute; top: -9px; padding: 0 8px; color: var(--accent-text); background: var(--accent); border-radius: 99px; font-weight: 700; font-size: 0.75rem; letter-spacing: 0.1em; }

/* Muscle cards: they fold on phones, with a chevron down when closed and up when open. */
/* Columns of 22rem or more, filled top to bottom, so a short card leaves no gap below it. */
.cards { columns: 22rem; column-gap: 16px; }
.cards > .card { margin-bottom: 16px; break-inside: avoid; }
.card { overflow: hidden; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; }
.card summary { display: flex; align-items: center; gap: 16px; padding: 18px 20px; background: var(--surface-2); box-shadow: inset 0 6px 0 var(--rank, transparent); list-style: none; cursor: pointer; }
.card summary::-webkit-details-marker { display: none; }
.card[open] summary { border-bottom: 1px solid var(--line); }
.card summary::after { content: ""; flex: none; width: 10px; height: 10px; margin: 0 6px 6px auto; border-right: 2.5px solid var(--muted); border-bottom: 2.5px solid var(--muted); transform: rotate(45deg); transition: transform 0.15s; }
.card[open] summary::after { margin-bottom: -4px; transform: rotate(-135deg); }
@media (prefers-reduced-motion: reduce) { .card summary::after { transition: none; } }
/* From 600 px every card shows its content, whatever its open state. */
@media (min-width: 600px) {
  .card::details-content { content-visibility: visible; display: block; }
  .card summary { border-bottom: 1px solid var(--line); pointer-events: none; cursor: default; }
  .card summary::after { display: none; }
}
.card-rank { margin: 4px 0 0; font-weight: 700; font-size: 1.25rem; line-height: 1.1; }
.card-pts { margin: 0; color: var(--muted); font-size: 0.9375rem; }
.card-pts b { color: var(--text); }
.card ul { margin: 0; padding: 4px 20px 12px; list-style: none; }
.card li { border-bottom: 1px solid var(--line); }
.card li:last-child { border-bottom: 0; }
/* The whole line opens the exercise page. */
.ex-link { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 2px 12px; padding: 10px 0; color: inherit; text-decoration: none; }
.ex-link:hover .ex > span { color: var(--accent); text-decoration: underline; }
.ex { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
.ex small { color: var(--muted); font-size: 0.875rem; }
.ex-rank { display: flex; align-items: center; gap: 6px; font-weight: 700; font-size: 1.0625rem; white-space: nowrap; }
.ex-rank b { min-width: 2ch; color: var(--muted); font-weight: 600; text-align: right; }
.paused .ex > span, .paused .ex-rank { color: var(--muted); }
.mini { grid-column: 1 / -1; height: 4px; border-radius: 2px; background: linear-gradient(90deg, var(--rank) var(--fill), var(--track) var(--fill)); }

/* Exercises to check: kept apart and muted. */
/* The exercise search: its results are lines of the muscle cards, in a box of their own. */
.ex-search { margin: 24px 0; }
.ex-search-field { position: relative; margin-bottom: 8px; }
.ex-search-field > svg { position: absolute; left: 14px; top: 50%; transform: translateY(-50%); color: var(--muted); pointer-events: none; }
.ex-search-field input { margin: 0; padding-left: 44px; padding-right: 48px; border-radius: 999px; }
/* The page draws its own clear button; the browser's would be a second one. */
.ex-search-field input::-webkit-search-cancel-button { -webkit-appearance: none; appearance: none; }
.ex-search-clear { position: absolute; right: 8px; top: 50%; transform: translateY(-50%); display: grid; place-items: center; width: 32px; height: 32px; padding: 0; color: var(--text); background: var(--line); border-radius: 50%; box-shadow: none; }
.ex-search-clear[hidden] { display: none; }
.ex-search-status { margin: 0 0 8px; color: var(--muted); font-size: 0.875rem; }
.ex-search-status:empty { display: none; }
.ex-search-results { margin: 0; padding: 4px 20px; list-style: none; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; }
.ex-search-results li { border-bottom: 1px solid var(--line); }
/* The last line shown has no rule under it. */
.ex-search-results li:not(:has(~ li:not([hidden]))) { border-bottom: 0; }
.review { color: var(--muted); }
.review h2 { color: var(--muted); font-size: 1.25rem; }
.review details { margin-bottom: 12px; padding: 12px 20px; border: 1px dashed var(--line); border-radius: 12px; }
.review summary { cursor: pointer; font-weight: 600; }
.review p { margin: 8px 0; }
.review ul { margin: 0; padding-left: 20px; }
.review .unknown-list { padding-left: 0; list-style: none; }
.unknown-list li { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; overflow-wrap: anywhere; }
.unknown-list .button { flex: none; color: var(--accent-text); }
code { font: 0.875em ui-monospace, monospace; }
code.command { display: inline-block; padding: 6px 10px; background: var(--surface-2); border: 1px solid var(--line); border-radius: 6px; overflow-wrap: anywhere; }

/* Forms */
.form-card { overflow: hidden; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; scroll-margin-top: 16px; }
.form-body { padding: 24px; }
.form-body .step { margin-bottom: 6px; color: var(--accent); }
form { margin-top: 20px; }
label { display: block; margin-bottom: 4px; font-weight: 600; }
.hint { margin: 0 0 4px; color: var(--muted); font-size: 0.875rem; }
/* Under a panel, close to it; the next section keeps its own top margin. */
.gap-note { margin: 8px 0 0; }
input, select { display: block; width: 100%; margin-bottom: 16px; padding: 11px 12px; font: inherit; color: var(--text); background: var(--surface-2); border: 1px solid var(--input-border); border-radius: 8px; }
input.code { font: 600 1.25rem ui-monospace, monospace; letter-spacing: 0.2em; text-transform: uppercase; }
/* A back arrow beside the step label, its 44 px target reaching into the card padding. */
.form-top { display: flex; align-items: center; gap: 2px; margin: -12px 0 6px -12px; }
/* The back arrow beside the eyebrow of a page, its icon lined up with the text below. */
.page-top { display: flex; align-items: center; gap: 2px; margin: -12px 0 0 -12px; }
.form-body .form-top .step { margin: 0; }
.back { display: inline-flex; flex: none; align-items: center; justify-content: center; width: 44px; height: 44px; color: var(--muted); border-radius: 8px; }
.back:hover { color: var(--text); }
.back svg { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.form-body .account { margin: 12px 0 0; font-weight: 600; overflow-wrap: anywhere; }
/* A link under a form, such as the forgotten password: padded to a 44 px touch target. */
.form-link { margin: 12px 0 0; text-align: center; }
.form-link a { display: inline-block; padding: 10px 8px; font-weight: 600; }
/* A thicker border, so the field in error does not rely on its colour alone. */
input[aria-invalid="true"] { padding: 10px 11px; border: 2px solid var(--error); }
/* A password or key field, with its eye at the end. */
.secret { position: relative; display: block; margin-bottom: 16px; }
.secret input { margin: 0; }
.reveal { display: none; }
:root[data-reveal] .secret input { padding-right: 50px; }
/* Edge draws an eye of its own. */
:root[data-reveal] .secret input::-ms-reveal { display: none; }
:root[data-reveal] .reveal { position: absolute; top: 50%; right: 2px; transform: translateY(-50%); display: grid; place-items: center; width: 44px; height: 44px; padding: 0; color: var(--muted); background: none; box-shadow: none; }
:root[data-reveal] .reveal:hover { color: var(--text); }
.reveal svg { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.reveal .slash { display: none; }
.reveal[aria-pressed="true"] .slash { display: inline; }
.error { margin: 16px 0 0; padding: 10px 12px; color: var(--error); font-weight: 600; background: color-mix(in srgb, var(--error) 10%, transparent); border-left: 4px solid var(--error); border-radius: 4px; }
.notice { margin: 16px 0 0; padding: 10px 12px; font-weight: 600; background: var(--surface-2); border-left: 4px solid var(--accent); border-radius: 4px; }
.notice p, .error p { margin: 0; }
.notice ul, .error ul { margin: 8px 0 0; padding-left: 20px; font-weight: 400; }
.notice p + p, .notice ul + p { margin-top: 8px; }
.notice .warning, .error .warning { margin-top: 8px; }
/* The check of an import: over the page, the merge of the weights and two choices. */
.dialog { width: min(32rem, calc(100% - 32px)); padding: 20px; color: var(--text); background: var(--surface); border: 1px solid var(--line); border-radius: 12px; }
.dialog::backdrop { background: rgb(0 0 0 / 0.55); }
.dialog h2 { margin-top: 0; }
.dialog p { margin: 12px 0 0; }
.dialog ul { margin: 8px 0 0; padding-left: 20px; }
.dialog .warning { padding: 8px 10px; font-weight: 600; background: var(--surface-2); border-left: 4px solid var(--accent); border-radius: 4px; }
.dialog-actions { display: flex; gap: 12px; margin-top: 20px; }
.dialog-actions button { flex: 1; }
button.quiet, .button.quiet { color: var(--text); background: var(--surface-2); border: 1px solid var(--input-border); box-shadow: none; }
.check { display: flex; gap: 8px; align-items: center; margin-top: 12px; font-weight: 600; }
/* Import and settings: one card per form, side by side on wide screens. */
/* Import: one column, so the reference tiles get the width of four. */
.import-grid { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; gap: 16px; max-width: 60rem; }
/* Settings and export: two columns from 800 px, each stacking its own cards, so a tall card
   leaves no hole beside a short one. On a phone the columns merge and --order sets the order. */
.columns { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.columns > .column { display: contents; }
.columns > .column > * { order: var(--order, 0); }
@media (min-width: 800px) {
  .columns { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
  .columns > .column { display: grid; gap: 16px; }
  .columns > .column > * { order: 0; }
}
.import-grid h2, .columns h2 { margin-bottom: 8px; }
/* Settings: cards in titled groups, the most used first. A group heading is muted, with an
   accent mark before it and a rule after it; the cards keep their own, smaller headings. */
.settings-group { margin-top: 28px; }
.settings-group:first-of-type { margin-top: 8px; }
.group-title { display: flex; align-items: center; gap: 12px; margin: 0 0 12px; color: var(--muted); font-size: 1rem; letter-spacing: 0.14em; }
.group-title::before { content: ""; flex: none; width: 6px; height: 1.1em; background: var(--accent); border-radius: 2px; }
.group-title::after { content: ""; flex: 1; height: 1px; background: var(--line); }
.group-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; }
.group-grid h3 { margin-bottom: 8px; font-size: 1.375rem; }
@media (min-width: 800px) {
  .group-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .group-grid > .group-wide { grid-column: 1 / -1; }
  .muscle-switches { columns: 2; column-gap: 32px; }
  .muscle-switches li { break-inside: avoid; }
  .muscle-switches form { margin-top: 0; }
}
/* The account and assistant cards: one line per detail, its form opening under it. */
.account-row { border-bottom: 1px solid var(--line); }
.account-row:last-child { border-bottom: 0; }
.account-row summary { display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 6px 0; list-style: none; cursor: pointer; }
.account-row summary::-webkit-details-marker { display: none; }
.account-what { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.account-what b { display: block; }
.account-what span { color: var(--muted); }
.account-row .account-edit { flex: none; width: auto; padding: 8px 16px; }
.account-row details[open] .account-edit { display: none; }
.account-row form { margin-top: 8px; padding-bottom: 12px; }
.account-row .error { margin-top: 4px; }
.account-row .notice { margin: 0 0 12px; }
/* The assistant card: the address and the "no key" box are for a compatible provider only,
   and the typed name of a model for one that the list does not hold. */
.fold-line { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; min-height: 52px; padding: 6px 0; }
.fold-line .account-what { flex-basis: 140px; }
.fold-line form { margin: 0; padding: 0; }
.fold-line ~ .error { margin-bottom: 12px; }
.fold-buttons { display: flex; flex: none; gap: 8px; }
.assistant-form .options { margin-top: 0; }
.assistant-sent { margin: 0 0 16px; }
.assistant-form .for-compatible { display: none; }
.assistant-form:has(input[name="provider"][value="compatible"]:checked) .for-compatible { display: block; }
.assistant-form:has(input[name="provider"][value="compatible"]:checked) .check.for-compatible { display: flex; }
.assistant-form .typed-model.or-listed { display: none; }
.assistant-form:has(option[value=""]:checked) .typed-model { display: block; }
.assistant-form .alert { margin: 0 0 16px; }
.account-row .assistant-delete { padding-bottom: 0; }
.assistant-rates .account-row { padding-left: 20px; border-top: 1px solid var(--line); border-bottom: 0; }
.rate-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 16px; align-items: end; }
@media (min-width: 800px) {
  .assistant-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 32px; align-items: start; }
  .assistant-form.one-column { display: block; max-width: 560px; }
}
.row-actions { display: flex; gap: 12px; }
.row-actions > * { flex: 1; }
/* "Cancel" works only with settings.js, which marks the page when it runs. */
.fold-cancel { display: none; }
:root[data-fold] .fold-cancel { display: block; }
.alert { margin: 16px 0 0; padding: 10px 12px; background: color-mix(in srgb, var(--accent) 10%, transparent); border-left: 4px solid var(--accent); border-radius: 4px; }
.alert p { margin: 0 0 12px; font-weight: 600; }
.alert input { background: var(--surface); }
.alert + form { margin-top: 16px; }
.weight-add { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 8rem); gap: 0 12px; }
.weights { margin: 24px 0 0; padding: 0; list-style: none; border-top: 1px solid var(--line); }
.weights li { border-bottom: 1px solid var(--line); }
.weight-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 0; }
.weight-row .weight-date { margin: 0; min-width: 6.5rem; font-variant-numeric: tabular-nums; }
.weight-row input { width: 6rem; margin: 0; }
.weight-row .weight-unit { margin-right: auto; color: var(--muted); }
.weight-row button { width: auto; padding: 8px 12px; font-size: 1rem; }
.weights-empty { margin-top: 16px; }
/* Logged-in devices: name and dates, then the button, which wraps under them on a phone. */
.devices { margin: 8px 0 16px; padding: 0; list-style: none; border-top: 1px solid var(--line); }
.device { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 10px 0; border-bottom: 1px solid var(--line); }
.device-info { flex: 1 1 12rem; min-width: 0; }
.device-name { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin: 0; font-weight: 600; overflow-wrap: anywhere; }
.device-meta { margin: 2px 0 0; color: var(--muted); font-size: 0.875rem; }
.device form { margin: 0; }
.device button.quiet { width: auto; padding: 8px 12px; font-size: 1rem; }
.device-here { padding: 1px 8px; border: 1px solid var(--accent); border-radius: 999px; font: 700 0.75rem var(--condensed); letter-spacing: 0.06em; text-transform: uppercase; }
.device-ua { position: relative; }
button.device-label { display: inline; width: auto; padding: 0; font: inherit; letter-spacing: normal; text-transform: none; text-align: left; color: inherit; background: none; border: 0; border-radius: 0; box-shadow: none; text-decoration: underline dotted; text-underline-offset: 3px; cursor: help; }
/* Two classes, so it wins over the fixed position of the chart boxes' .tip rule. */
.device-ua .device-tip { position: absolute; top: calc(100% + 6px); left: 0; font-weight: 400; }
.device-tip .tip-date, .device-raw { display: block; }
.device-raw { overflow-wrap: anywhere; }
.devices-none { margin: 0; }
.import-grid form button { margin-top: 16px; }
/* Reference files: one tile per file, its state in its border and badge. An empty tile is
   dashed like a locked plate, a picked one glows in the accent colour until it is sent. */
/* As many 200 px columns as fit: one on a phone, four on a wide screen. */
.slots { display: grid; grid-template-columns: repeat(auto-fill, minmax(12.5rem, 1fr)); gap: 10px; margin: 16px 0; padding: 0; list-style: none; }
.slot { display: flex; flex-direction: column; gap: 2px; min-width: 0; padding: 10px 12px; background: var(--surface-2); border: 2px solid var(--line); border-radius: 12px; }
/* The \`li\` outweighs \`.button.small\`, which would show a hidden button again. */
li.slot [hidden] { display: none; }
.slot-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; min-height: 26px; }
.slot-icon { display: inline-flex; color: var(--muted); }
.slot svg, .drop svg, .icon-button svg { flex: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.slot-title { margin: 4px 0 0; font-size: 1.15rem; line-height: 1.1; letter-spacing: 0.04em; overflow-wrap: break-word; }
.slot code { color: var(--muted); font-size: 0.85rem; overflow-wrap: anywhere; }
.slot p { margin: 0; font-size: 0.9rem; }
.slot .slot-note { margin-top: 4px; color: var(--muted); font-size: 0.8125rem; line-height: 1.3; overflow-wrap: anywhere; }
/* The first problem only; the full list is under the tiles. */
.slot-problem { display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; color: var(--error); font-weight: 600; overflow-wrap: anywhere; }
.slot-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; margin-top: auto; padding-top: 8px; }
.slot-tag { font-family: var(--condensed); font-weight: 700; font-size: 0.8rem; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); }
.slot form { margin: 0; }
/* The buttons sit under the tag, side by side when the tile is wide enough. A picked
   tile has only its ✕, which stays beside the tag. */
.slot:not(.picked) .slot-tag { flex-basis: 100%; }
.slot-foot > .button, .slot-foot > form { flex: 1 1 7.5rem; text-align: center; }
.slot-foot form button { width: 100%; }
.slot.empty, .slot.missing { background: var(--locked); border-style: dashed; border-color: var(--locked-line); }
.slot.empty .slot-state, .slot.missing .slot-state { color: var(--muted); }
.slot.missing .slot-state { color: var(--error); font-weight: 600; }
.slot.updated { border-color: var(--ok); box-shadow: 0 0 16px color-mix(in srgb, var(--ok) 35%, transparent); }
.slot.refused { border-color: var(--error); background: color-mix(in srgb, var(--error) 8%, var(--surface-2)); }
.slot.picked { border-style: solid; border-color: var(--accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 25%, transparent), 0 0 18px color-mix(in srgb, var(--accent) 35%, transparent); }
.badge { padding: 1px 8px; white-space: nowrap; border-radius: 999px; font-family: var(--condensed); font-weight: 800; font-size: 0.85rem; letter-spacing: 0.08em; text-transform: uppercase; }
.badge.ok { color: var(--ok-text); background: var(--ok); }
.badge.new { color: var(--accent-text); background: var(--accent); }
.badge.bad { color: var(--error-text); background: var(--error); }
button.small, .button.small { display: inline-block; width: auto; margin: 0; padding: 6px 12px; font-size: 0.95rem; }
.import-grid form .small { margin-top: 0; }
.icon-button { display: inline-flex; flex: none; align-items: center; justify-content: center; width: 36px; height: 36px; margin: 0; padding: 0; color: var(--muted); background: none; border: 1px solid var(--input-border); border-radius: 8px; box-shadow: none; }
.icon-button:hover { color: var(--text); }
.import-grid form .icon-button { margin-top: 0; }
/* Where files are dropped or picked. Without the live script, the browser's own field. */
.drop { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; padding: 16px; color: var(--muted); border: 2px dashed var(--input-border); border-radius: 12px; }
.drop.over { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 8%, transparent); }
.drop p { flex: 1; min-width: 12rem; margin: 0; color: var(--text); }
.drop input { margin: 0; }
.drop .pick { display: none; }
.drop .pick-fallback { flex-basis: 100%; margin: 0; }
:root[data-pick] .drop .pick { display: inline-block; }
:root[data-pick] .drop .pick-fallback, :root[data-pick] .drop input[type="file"] { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
.drop-warn { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 10px 0 0; padding: 8px 12px; font-weight: 600; background: var(--surface-2); border-left: 4px solid var(--accent); border-radius: 4px; }
.drop-warn[hidden] { display: none; }
/* The sessions file once picked: its name and its ✕, framed like a picked tile. */
.picked-file { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 10px 0 0; padding: 8px 12px; border: 2px solid var(--accent); border-radius: 12px; background: var(--surface-2); }
.picked-file[hidden] { display: none; }
.picked-file code { min-width: 0; overflow-wrap: anywhere; }
.notice .outcome, .error .outcome { padding-left: 0; list-style: none; }
.outcome > li { margin-top: 6px; }
.outcome ul { margin: 4px 0 0; padding-left: 20px; font-weight: 400; }
.ok-line { color: var(--ok); }
.bad-line { color: var(--error); }
.notice .row-actions { margin-top: 12px; }
/* A link and a button side by side, the same size. */
.notice .row-actions > * { display: flex; flex: 1; align-items: center; justify-content: center; margin: 0; }
/* A checkbox before its text, the whole line clickable. */
.check { display: flex; align-items: center; gap: 10px; min-height: 44px; margin: 0 0 16px; }
.check input { flex: none; width: 20px; height: 20px; margin: 0; accent-color: var(--accent); }
.missing .button { display: inline-block; width: auto; }
button, .button { display: block; width: 100%; padding: 12px 16px; font: 800 1.25rem var(--condensed); letter-spacing: 0.08em; text-transform: uppercase; text-align: center; text-decoration: none; color: var(--accent-text); background: var(--accent); border: 0; border-radius: 8px; box-shadow: 0 3px 0 color-mix(in srgb, var(--accent) 60%, #000); cursor: pointer; }

/* Rank calculator: the form beside the result on wide screens, above it on phones. */
.calc-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; }
@media (min-width: 900px) { .calc-grid { grid-template-columns: minmax(18rem, 24rem) minmax(0, 1fr); align-items: start; } }
.calc-form { margin-top: 0; }
.live-calc .calc-form button[type="submit"]:not(.restore) { display: none; }
/* Quiet beside the accent submit button: text colour on the field background, icon in the accent. */
.calc-form .restore { display: flex; align-items: center; gap: 8px; width: auto; margin: 0; padding: 8px 12px; font: 600 1rem/1.3 Barlow, system-ui, sans-serif; letter-spacing: 0; text-transform: none; text-align: left; color: var(--text); background: var(--surface-2); border: 1px solid var(--input-border); box-shadow: none; }
.calc-form .restore:hover { border-color: var(--text); }
.calc-form .restore + button { margin-top: 12px; }
.calc-form .restore svg { flex: none; fill: none; stroke: var(--accent); stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
.calc-output { display: grid; gap: 8px; transition: opacity 0.15s; }
.calc-output.stale { opacity: 0.45; }
.switch { min-width: 0; margin: 0 0 16px; padding: 0; border: 0; }
.switch legend { margin-bottom: 4px; padding: 0; font-weight: 600; }
.switch div { display: inline-flex; padding: 3px; background: var(--surface-2); border: 1px solid var(--input-border); border-radius: 10px; }
.switch label { margin: 0; font-weight: 700; }
.switch input { position: absolute; width: 1px; height: 1px; margin: 0; opacity: 0; }
.switch span { display: block; padding: 7px 14px; border-radius: 7px; cursor: pointer; }
.switch input:checked + span { color: var(--accent-text); background: var(--accent); }
.switch input:focus-visible + span { outline: 2px solid var(--accent); outline-offset: 2px; }
/* Export page: each card a fieldset, its legend set like a card heading (h2). */
.export-form { margin-top: 0; }
.export-set { min-width: 0; margin: 0; padding: 0; border: 0; }
.export-set legend { margin: 0 0 8px; padding: 0; font: 800 1.75rem var(--condensed); letter-spacing: 0.04em; text-transform: uppercase; }
.export-set .check { margin-bottom: 0; }
/* Settings: the card that erases data, last and red so it never reads as routine. */
.danger-card { border: 2px solid var(--error); }
.danger-card h3 { color: var(--error); }
.options { min-width: 0; margin: 16px 0; padding: 0; border: 0; }
.options legend { margin-bottom: 4px; padding: 0; font-weight: 600; }
.option { display: grid; grid-template-columns: 20px minmax(0, 1fr); gap: 2px 10px; align-items: start; padding: 10px 0; border-top: 1px solid var(--line); cursor: pointer; }
.option input { width: 20px; height: 20px; margin: 2px 0 0; accent-color: var(--accent); }
.danger-card .option input { accent-color: var(--error); }
.option span { font-weight: 600; }
.option small { grid-column: 2; color: var(--muted); font-size: 0.95rem; }
.restore-zone { margin-top: 20px; padding: 16px; border: 2px solid var(--error); border-radius: 12px; }
.restore-zone h4 { margin: 0 0 6px; color: var(--error); font-size: 1.125rem; font-weight: 700; }
.restore-warning { margin: 0 0 4px; color: var(--error); font-weight: 700; }
button.danger { color: var(--error-text); background: var(--error); box-shadow: 0 3px 0 color-mix(in srgb, var(--error) 60%, #000); }
.export-sub { margin-left: 30px; }
.export-period div { flex-wrap: wrap; }
.export-dates { display: none; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 12px; margin-top: 16px; }
.export-form:has(input[name="period"][value="custom"]:checked) .export-dates { display: grid; }
.export-muscles { margin: 8px 0 0; padding: 0; list-style: none; border-bottom: 1px solid var(--line); }
.export-muscles li { border-top: 1px solid var(--line); }
.export-muscles details { margin: -6px 0 6px 30px; }
.export-muscles summary { display: inline-flex; align-items: center; gap: 10px; padding: 8px 0; color: var(--muted); font-weight: 600; list-style: none; cursor: pointer; }
.export-muscles summary::-webkit-details-marker { display: none; }
/* The same chevron as "See the n ranks", down when closed and up when open. */
.export-muscles summary::after { content: ""; width: 7px; height: 7px; margin-bottom: 4px; border-right: 2px solid var(--muted); border-bottom: 2px solid var(--muted); transform: rotate(45deg); }
.export-muscles details[open] summary::after { margin: 4px 0 0; transform: rotate(-135deg); }
.export-open, .backup-download { display: inline-block; width: auto; margin-top: 12px; }
/* The printable document: plain headings and tables, nothing about ranks. */
.export-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin: 0 0 24px; }
.export-actions button { width: auto; }
.export-actions .hint { margin: 0; }
.export-doc > header { margin-bottom: 8px; }
.export-doc h1 { margin-bottom: 4px; }
.export-part { margin-top: 32px; }
.export-part > h2 { margin-bottom: 4px; padding-bottom: 6px; border-bottom: 2px solid var(--text); }
.export-doc h3 { margin: 20px 0 8px; font-size: 1.375rem; }
.export-doc h4 { margin: 16px 0 6px; font-size: 1.0625rem; font-weight: 700; }
.export-doc .eyebrow { margin-top: 8px; }
.export-doc svg.chart { max-width: 46rem; margin-bottom: 8px; }
/* Fixed columns so the tables of a part line up. No tabular figures: their glyphs lose their
   digits when the PDF text is copied. */
.export-table { width: 100%; max-width: 46rem; border-collapse: collapse; table-layout: fixed; }
.export-table th:first-child { width: 45%; }
.export-table th, .export-table td { padding: 6px 8px 6px 0; text-align: left; vertical-align: top; border-bottom: 1px solid var(--line); }
.export-table th { color: var(--muted); font-size: 0.875rem; font-weight: 600; }
.export-exercises { margin: 0; padding: 0; list-style: none; }
.export-exercises > li { padding: 6px 0; border-bottom: 1px solid var(--line); }
.export-sets { display: flex; flex-wrap: wrap; gap: 4px 8px; margin: 4px 0 0; padding: 0; list-style: none; }
.export-sets li { padding: 1px 8px; border: 1px solid var(--line); border-radius: 6px; }
.export-sets small { color: var(--muted); }
/* On paper: the light colours on white, no bars or buttons, no block cut in two. */
@page { margin: 15mm; }
@media print {
  :root:not([data-theme="light"]), :root[data-theme] { color-scheme: light; ${LIGHT} --bg: #ffffff; }
  .bar, .no-print { display: none !important; }
  main { max-width: none; padding: 0; }
  /* Each part on a new page, so no heading is left alone at the foot of a page. */
  .export-part + .export-part { break-before: page; }
  .export-block, .export-keep, .export-table tr { break-inside: avoid; }
}
/* Full width when the phone layout spreads the hero text over the card grid. */
.calc-facts { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 12px 0 0; color: var(--muted); }
.calc-facts strong { color: var(--text); }
.calc-result .as-of p { margin: 0; }
/* − and + beside each calculator field, shown once the live script has run. A long press repeats,
   so it must not select text or open the phone's menu. */
.stepper { display: flex; gap: 6px; margin-bottom: 16px; }
.stepper input { flex: 1; min-width: 0; margin-bottom: 0; }
.stepper button { display: none; flex: none; width: 44px; padding: 0; font: 700 1.5rem/1 var(--condensed); color: var(--text); background: var(--surface-2); border: 1px solid var(--input-border); box-shadow: none; touch-action: manipulation; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.steppers .stepper button { display: block; }
.stepper button:hover:not(:disabled) { border-color: var(--text); }
.stepper button:disabled { color: var(--muted); opacity: 0.45; cursor: default; }
.field-note { margin: -12px 0 16px; }
.tiers .section-head { margin-top: 24px; }
.tiers ol { display: grid; gap: 2px; margin: 10px 0 0; padding: 8px; list-style: none; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; }
.tiers li { border-radius: 10px; }
.tiers .tier { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 12px; padding: 4px 10px; border-radius: 10px; }
/* A row that puts its value in the form: a thin border around it, the whole row pressable. */
.tiers button.tier { width: 100%; font: inherit; letter-spacing: normal; text-transform: none; text-align: left; color: var(--text); background: transparent; border: 1px solid var(--line); box-shadow: none; }
.tiers button.tier:hover { border-color: var(--accent); }
.tiers button.tier:active { transform: translateY(1px); }
.tiers .name { font: 700 1.0625rem var(--condensed); text-transform: uppercase; }
.tiers .min { font-weight: 600; font-variant-numeric: tabular-nums; text-align: right; }
.tiers li.done .min { color: var(--muted); }
.tiers li.current { background: var(--surface-2); outline: 2px solid var(--accent); }
/* Small print under the tiers: how the result is worked out. */
.method-notes { margin-top: 16px; color: var(--muted); font-size: 0.875rem; }
.method-notes h2 { margin: 0 0 4px; font-size: 1rem; color: var(--text); }
.method-notes p { margin: 4px 0 0; }

/* Not found and errors */
main.center { text-align: center; }
.lost { display: inline-grid; justify-items: center; gap: 8px; margin-bottom: 20px; }
.lost .plate { opacity: 0.7; }
.big-code { margin: 0; color: var(--muted); font: 800 3rem/1 var(--condensed); letter-spacing: 0.08em; }
main.center .button { display: inline-block; width: auto; margin-top: 8px; }

/* Ranks over time */
.panel { overflow: hidden; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; }
/* A glow of the rank colour behind the emblem of a ranked card, drawn by the emblem's box so it stays
   centred whatever the emblem size or the text height, and three times the emblem's size on every card.
   The card isolates it above its own background and crops it. Without color-mix() the card stays plain. */
.ranked { isolation: isolate; }
.hero-plate, .panel-plate { position: relative; flex: none; }
.ranked :is(.hero-plate, .panel-plate)::before { content: ""; position: absolute; z-index: -1; top: 50%; left: 50%; width: 300%; height: 300%; transform: translate(-50%, -50%); background: radial-gradient(closest-side, color-mix(in srgb, var(--rank) calc((var(--glow-l) * (1 - var(--dark)) + var(--glow-d) * var(--dark)) * 1%), transparent), transparent 72%); pointer-events: none; }
.panel-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; padding: 20px 24px 8px; }
.panel-rank { margin: 0; font: 800 2rem/1 var(--condensed); text-transform: uppercase; }
.panel-rank span, .card-rank span { color: var(--muted); font-weight: 600; font-size: 0.6em; letter-spacing: 0.04em; }
.stronger { margin: 4px 0 0; color: var(--muted); }
.since { margin: 0 0 0 auto; color: var(--muted); font-size: 0.9375rem; text-align: right; }
.since strong { display: block; color: var(--text); font: 700 1.25rem var(--condensed); text-transform: uppercase; }
.since strong.up { color: var(--accent); }
.since strong.down { color: var(--error); }
.panel .chart { padding: 0 12px 12px; }
/* One column up to 799 px, two up to 1099 px, then as many 360 px columns as fit. Stacked
   as the "Ranking" cards, so cards of different heights leave no hole. */
.chart-grid { column-gap: 16px; }
.chart-grid > .card { margin-bottom: 16px; break-inside: avoid; }
@media (min-width: 800px) { .chart-grid { column-count: 2; } }
@media (min-width: 1100px) { .chart-grid { column-count: auto; column-width: 22.5rem; } }
.chart-card summary { gap: 12px; padding: 14px 16px; }
.chart-card h3 { font-size: 1.375rem; }
.chart-card .card-rank { margin: 2px 0 0; font-size: 1.0625rem; }
.chart-card .card-rank span { font-size: 0.875rem; }
.chart-card .chart { padding: 8px 8px 4px; }
.chart-card .trends { border-top: 1px solid var(--line); }
.trend .ex { gap: 3px; }
.trend-rank { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 6px; font: 700 1.0625rem var(--condensed); text-transform: uppercase; }
.trend-rank > * { white-space: nowrap; }
.trend-rank b { color: var(--muted); font-weight: 600; }
.trend-change { color: var(--muted); font-size: 0.875rem; }
.trend-change.up { color: var(--accent); }
.trend-change.down { color: var(--error); }
.ex small.trend-dates { font-size: 0.6875rem; }
.spark { width: 120px; height: 36px; }
.spark-bg { fill: var(--track); opacity: 0.45; }
.spark-band { fill: var(--track); }
.single { margin: 0; padding: 32px 24px; color: var(--muted); text-align: center; }
.last-rank { display: flex; align-items: center; justify-content: center; gap: 8px; margin: -16px 0 0; padding: 0 24px 16px; font-weight: 600; text-align: center; }
/* One copy of the overall chart per range of widths, so its text keeps a steady size. */
svg.chart { display: block; width: 100%; height: auto; }
svg.only-medium, svg.only-large, svg.only-wide, svg.fit-row { display: none; }
@media (min-width: 600px) and (max-width: 799.98px) {
  svg.only-narrow, svg.fit-column { display: none; }
  svg.only-medium, svg.fit-row { display: block; }
}
@media (min-width: 800px) and (max-width: 1099.98px) {
  svg.only-narrow { display: none; }
  svg.only-large { display: block; }
}
@media (min-width: 1100px) {
  svg.only-narrow { display: none; }
  svg.only-wide { display: block; }
}
/* From 900 px the calculator's chart sits in the right column: a copy sized for that column. */
@media (min-width: 900px) and (max-width: 1099.98px) {
  .calc-output svg.only-large { display: none; }
  .calc-output svg.only-medium { display: block; }
}
@media (min-width: 1100px) {
  .calc-output svg.only-wide { display: none; }
  .calc-output svg.only-large { display: block; }
}
/* Each band takes a light tint of its rank colour; the current band a stronger one. */
.chart .band { fill: color-mix(in srgb, var(--rank) 9%, transparent); }
.chart .current { fill: color-mix(in srgb, var(--rank) 26%, transparent); }
.chart .rung { stroke: var(--line); stroke-width: 1; }
.chart text { font-family: var(--condensed); }
.chart .rank-label { fill: var(--muted); font-size: 12px; font-weight: 600; text-transform: uppercase; }
.chart .rank-label.is-current { fill: var(--text); font-weight: 800; }
.chart .mark { stroke: var(--line); stroke-dasharray: 2 4; }
.chart .value-label { fill: var(--muted); font-size: 12px; font-weight: 600; text-transform: uppercase; }
.chart .date { fill: var(--muted); font-size: 11px; letter-spacing: 0.04em; }
.chart .line { fill: none; stroke: var(--text); stroke-width: 2.25; stroke-linejoin: round; stroke-linecap: round; }
.chart .area { fill: var(--text); fill-opacity: 0.06; }
.chart .end { stroke: var(--text); stroke-width: 2.5; }
.chart .end-label { fill: var(--text); font-size: 13px; font-weight: 800; text-transform: uppercase; paint-order: stroke; stroke: var(--surface); stroke-width: 4px; stroke-linejoin: round; }
.chart .tick { stroke: var(--muted); stroke-width: 1; }
.chart .family-label { fill: var(--muted); font-size: 11px; font-weight: 600; text-transform: uppercase; }
.needed .chart { padding: 12px 12px 0; }
.next-rank { margin: 0; padding: 4px 24px 18px; font-weight: 600; }
.chart .dots { fill: none; stroke: var(--text); stroke-width: 4.5; stroke-linecap: round; }
.chart .future { fill: none; stroke: var(--text); stroke-width: 2; stroke-dasharray: 5 4; stroke-linejoin: round; opacity: 0.75; }
.chart .hover-path { fill: none; stroke: none; }
.future-panel .panel-head { display: block; }
.future-panel .eyebrow { margin: 0 0 4px; }
.future-panel .hint { margin: 0; }
.future-list { margin: 24px 0; }
.future-list h2 { margin: 0 0 4px; }
.future-list ol { margin: 8px 0 0; padding: 0; list-style: none; }
.future-list ol > li { padding: 12px 16px; }
.future-head { display: flex; justify-content: space-between; gap: 12px; margin: 0; }
.future-when { font: 800 1.0625rem var(--condensed); letter-spacing: 0.03em; text-transform: uppercase; }
.future-list .entry-rank { margin: 2px 0 0; }
.future-list .future-causes { margin: 6px 0 0; padding: 0; font-size: 0.875rem; color: var(--muted); }
.future-list .future-causes li { display: flex; justify-content: space-between; gap: 12px; border: 0; }
.future-causes .up { color: var(--accent); font-weight: 700; white-space: nowrap; }
.future-causes .down { color: var(--error); font-weight: 700; white-space: nowrap; }
/* The session box, drawn by the script: a finger sliding sideways moves along the line. */
svg.chart[data-curve], svg.chart[data-needed] { touch-action: pan-y; cursor: crosshair; }
/* A chart whose sessions open their page on a click. */
svg.chart[data-curve].opens, svg.chart[data-needed].opens { cursor: pointer; }
.chart .level { stroke-width: 1.75; stroke-dasharray: 4 3; }
.chart .column-focus { fill: var(--text); opacity: 0.08; }
/* "Compare": pills that pick the view, one chart, then its key or the exercises. */
.compare-picks { display: flex; flex-wrap: wrap; gap: 6px; padding: 16px 24px 4px; }
.compare-picks a { padding: 6px 12px; color: var(--text); font: 700 0.9375rem var(--condensed); letter-spacing: 0.04em; text-transform: uppercase; text-decoration: none; background: var(--surface-2); border: 1px solid var(--input-border); border-radius: 99px; }
.compare-picks a:hover:not([aria-current]) { color: var(--accent); }
/* The picked pill as the picked side of .chart-switch: tinted and outlined. */
.compare-picks a[aria-current] { background: color-mix(in srgb, var(--rank, var(--accent)) 30%, var(--surface)); border-color: var(--rank, var(--accent)); box-shadow: inset 0 0 0 1px var(--rank, var(--accent)); }
.compare-picks a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
svg.compare-chart { touch-action: pan-y; cursor: crosshair; }
.chart .compare-line { fill: none; stroke: var(--series, var(--text)); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.chart .compare-line.strong { stroke-width: 3.5; }
.chart .compare-line.dashed { stroke-dasharray: 6 4; stroke-linecap: butt; }
.chart .compare-end { fill: var(--series, var(--text)); stroke: var(--surface); stroke-width: 1.5; }
.compare-group.has-pick .compare-line:not(.is-picked), .compare-group.has-pick .compare-end:not(.is-picked) { opacity: 0.12; }
.chart .compare-line.is-picked { stroke-width: 4; }
.chart .compare-line.strong.is-picked { stroke-width: 4.5; }
.compare-swatch { flex: none; border-radius: 2px; background: var(--series, var(--text)); }
.compare-swatch.dashed { background: repeating-linear-gradient(var(--dash-dir, to right), var(--series) 0 6px, transparent 6px 10px); }
.compare-key { display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 0; padding: 0 24px 18px; list-style: none; font-size: 0.875rem; }
.compare-group:has(.compare-rows) .compare-key { padding-bottom: 6px; }
.compare-key li { display: flex; align-items: center; gap: 6px; }
.compare-key .compare-swatch { width: 14px; height: 4px; }
.compare-key li.strong .compare-swatch { height: 6px; }
.compare-key .compare-name { font-weight: 700; }
.compare-key .compare-rank { color: var(--muted); font: 0.8125rem var(--condensed); text-transform: uppercase; }
.compare-group.has-pick .compare-key li:not(.is-picked) { opacity: 0.4; }
.compare-hint { padding: 4px 24px; font-size: 0.8125rem; }
.compare-hint .by-touch { display: none; }
@media (hover: none) {
  .compare-hint .by-touch { display: inline; }
  .compare-hint .by-mouse { display: none; }
}
/* Two short lines per exercise: the name, then rank, points and change. */
.compare-rows { margin: 0; padding: 0 24px 8px; list-style: none; }
.compare-rows li + li { border-top: 1px solid var(--line); }
.ex-link.compare-row { grid-template-columns: auto 1fr; margin: 0 -8px; padding: 5px 8px; border-radius: 8px; }
.compare-row .compare-swatch { --dash-dir: to bottom; align-self: stretch; width: 5px; border-radius: 3px; }
.compare-row .ex { gap: 0; }
.compare-row .ex > span:first-child { font-size: 0.9375rem; line-height: 1.25; }
.compare-row .trend-rank { font-size: 0.9375rem; line-height: 1.2; }
.compare-row .trend-change { font-size: 0.8125rem; }
.compare-rows li.is-picked .compare-row { background: var(--surface-2); box-shadow: inset 0 0 0 2px var(--line); }
.compare-group.has-pick .compare-rows li:not(.is-picked) { opacity: 0.55; }
/* Wide screens: the rows in columns under the chart. */
@media (min-width: 1000px) {
  .compare-rows { display: grid; grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr)); column-gap: 24px; }
  .compare-rows li + li { border-top: 0; }
  .compare-rows li { border-bottom: 1px solid var(--line); }
}
.chart .guide { stroke: var(--text); stroke-width: 1; stroke-dasharray: 3 3; opacity: 0.5; }
.chart .focus { stroke: var(--text); stroke-width: 2.5; }
.tip { position: fixed; z-index: 10; width: max-content; max-width: min(17rem, calc(100vw - 24px)); padding: 10px 12px; background: var(--surface); border: 1px solid var(--line); border-radius: 10px; box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18); pointer-events: none; font-size: 0.875rem; line-height: 1.35; }
.tip[hidden] { display: none; }
.tip p { margin: 0; }
.tip-date { color: var(--muted); font: 600 0.8125rem var(--condensed); letter-spacing: 0.06em; }
.tip .tip-score { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin: 2px 0 4px; }
.tip-score strong { font: 800 1.125rem/1.1 var(--condensed); text-transform: uppercase; }
.tip-dot { width: 12px; height: 12px; border: 2px solid var(--text); border-radius: 50%; }
.tip-delta { font: 700 0.875rem var(--condensed); letter-spacing: 0.04em; text-transform: uppercase; color: var(--muted); }
.tip-delta.up { color: var(--accent); }
.tip-delta.down { color: var(--error); }
.tip-sum { font-weight: 600; }
.tip .tip-hint { margin: 6px 0 0; padding-top: 6px; border-top: 1px solid var(--line); color: var(--muted); font: 600 0.75rem var(--condensed); letter-spacing: 0.04em; text-transform: uppercase; }
.tip-list { margin: 4px 0 0; padding: 0; list-style: none; color: var(--muted); }
.tip-list .more { font-style: italic; }
/* The set that earned the session's rank, outlined as in the sessions list. */
.tip-list li.best { margin: 2px -6px; padding: 1px 6px; color: var(--text); font-weight: 600; border: 1px solid var(--rank); border-radius: 6px; box-shadow: inset 0 0 0 1px var(--rank); }
.tip-list .up { color: var(--accent); font-weight: 600; }
.tip-list .down { color: var(--error); font-weight: 600; }
/* The box over a set: what it is worth alone, written in the set (.set-box) and copied here. */
.set-tip > span { display: block; }
.set-tip .tip-score strong { font-size: 1rem; }
.set-tip .tip-estimate { font-weight: 600; }
.set-tip .tip-score + .tip-estimate { margin-top: 2px; color: var(--muted); font-weight: 400; }

/* Exercise page: one entry per session, its date and rank, then its sets as chips. */
.sessions { margin: 0; padding: 0; list-style: none; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; }
.sessions > li { display: grid; grid-template-columns: 1fr; gap: 8px; padding: 12px 20px; border-bottom: 1px solid var(--line); }
.session-head { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; }
.day-shares { color: var(--muted); font: 700 0.875rem var(--condensed); }
.session-rank { display: flex; align-items: center; gap: 8px; margin: 0; font-weight: 600; }
.session-rank.unranked { color: var(--muted); font-weight: 400; }
.sessions > li:last-child { border-bottom: 0; }
.gain { color: var(--accent); font: 700 1.125rem var(--condensed); letter-spacing: 0.04em; white-space: nowrap; }
.session-date {color: var(--muted); font: 700 1rem var(--condensed); letter-spacing: 0.06em; }
a.session-date { text-decoration: none; }
a.session-date:hover { color: var(--accent); }

/* Records page. The switch is a pair of links, styled as the calculator's. */
.switch-label { margin: 0 0 4px; font-weight: 600; }
.switch a { color: inherit; text-decoration: none; font-weight: 700; }
.switch a[aria-current] span { color: var(--accent-text); background: var(--accent); }
.pane-switch { margin: 0 0 16px; }
.switch a:hover:not([aria-current]) span { color: var(--accent); }
/* Exercise page: the selected chart takes the rank's colour, tinted so the text keeps its contrast. */
.chart-switch { margin: 4px 24px 12px; }
.chart-switch a[aria-current] span { color: var(--text); background: color-mix(in srgb, var(--rank, var(--accent)) 30%, var(--surface)); box-shadow: inset 0 0 0 2px var(--rank, var(--accent)); }
/* Sessions page: a month calendar, each session day tinted with the overall rank's colour
   as the chart switch, so its texts keep the text colour. */
.calendar { margin: 0 0 20px; padding: 12px 12px 16px; }
.cal-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 0 8px; }
.cal-head h2 { margin: 0; font-size: 1.5rem; }
.month-link { display: grid; place-items: center; width: 44px; height: 44px; color: var(--text); font: 700 1.75rem/1 var(--condensed); text-decoration: none; background: var(--surface-2); border: 1px solid var(--line); border-radius: 99px; }
a.month-link:hover { color: var(--accent); border-color: var(--accent); }
span.month-link { color: var(--muted); opacity: 0.4; }
.cal { width: 100%; border-collapse: separate; border-spacing: 4px; table-layout: fixed; }
.cal th { padding: 4px 0; color: var(--muted); font: 700 0.875rem var(--condensed); letter-spacing: 0.06em; }
.cal abbr { text-decoration: none; }
.cal td { height: 52px; padding: 4px 5px; vertical-align: top; border-radius: 8px; }
.cal-num { display: block; color: var(--muted); font-size: 0.8125rem; }
.cal td.session { background: color-mix(in srgb, var(--rank) 30%, var(--surface)); box-shadow: inset 0 0 0 2px var(--rank); }
.cal td.session .cal-num { color: var(--text); font-weight: 600; }
.cal td.unranked { background: var(--surface-2); box-shadow: inset 0 0 0 1px var(--line); }
.cal-change { display: block; color: var(--text); font: 700 1rem var(--condensed); text-align: center; }
.session-list { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; }
.session-entry { display: grid; grid-template-columns: auto 1fr; gap: 12px 14px; padding: 14px 16px; background: var(--surface); border: 1px solid var(--line); border-top: 4px solid var(--rank, var(--line)); border-radius: 12px; }
.entry-plate { min-width: 44px; }
.entry-body p { margin: 0; }
.entry-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 12px; }
.entry-date { font: 800 1.1875rem/1.15 var(--condensed); letter-spacing: 0.03em; text-transform: uppercase; }
.entry-time { color: var(--muted); font-weight: 700; }
.entry-change { color: var(--muted); font: 700 0.9375rem var(--condensed); letter-spacing: 0.04em; text-transform: uppercase; white-space: nowrap; }
.entry-change.up { color: var(--accent); }
.entry-change.down { color: var(--error); }
.entry-rank { font-weight: 600; }
.entry-count { color: var(--muted); font-size: 0.875rem; }
.entry-keep { font-size: 0.875rem; font-weight: 600; }
.entry-keep.out { color: var(--muted); font-weight: 400; }
.entry-muscles { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0 0; padding: 0; list-style: none; }
.entry-muscles li { padding: 2px 10px; font-size: 0.8125rem; font-weight: 600; background: var(--surface-2); border: 1px solid var(--line); border-radius: 99px; }
.cal-link { display: block; height: 100%; margin: -4px -5px; padding: 4px 5px; color: inherit; text-decoration: none; border-radius: 8px; }
.cal-link:hover .cal-change { color: var(--accent); }
/* The whole entry opens its day, through the date link stretched over it. */
.session-entry { position: relative; }
a.entry-date { color: inherit; text-decoration: none; }
a.entry-date::after { content: ""; position: absolute; inset: 0; border-radius: 12px; }
.session-entry:hover .entry-date { color: var(--accent); }
.day-hero .entry-muscles { margin: 8px 0 0; padding: 0; }
.day-hero { display: grid; grid-template-columns: auto 1fr; gap: 12px 16px; margin: 0 0 24px; padding: 16px; border-top: 4px solid var(--rank, var(--line)); }
.day-hero .entry-rank { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 12px; font: 800 1.5rem var(--condensed); letter-spacing: 0.03em; text-transform: uppercase; }
.day-section { margin: 0 0 24px; }
.day-section h2 { margin: 0 0 10px; font-size: 1.375rem; }
.day-section h3 { margin: 16px 0 8px; font-size: 1.125rem; }
.day-muscles, .day-others { margin: 0; padding: 0; list-style: none; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; }
.day-muscles li { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; padding: 10px 16px; border-bottom: 1px solid var(--line); scroll-margin-top: 16px; }
.day-muscles li:target { background: color-mix(in srgb, var(--rank, var(--accent)) 18%, var(--surface)); }
.day-muscles strong { flex: 1; min-width: 6rem; }
.day-others li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; padding: 10px 16px; border-bottom: 1px solid var(--line); }
.day-muscles li:last-child, .day-others li:last-child { border-bottom: 0; }
.day-exercise { font-weight: 700; }
.day-record { margin: 0; color: var(--accent); font-size: 0.875rem; font-weight: 600; }
.delta.down { color: var(--error); }
.latest { overflow: hidden; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; }
/* Header on surface-2 and tiles on surface, as the home cards: the orange texts keep 4.5:1. */
.latest-head { padding: 18px 20px 14px; background: var(--surface-2); border-bottom: 1px solid var(--line); }
.latest-head .eyebrow { color: var(--accent); }
.latest-head h2 { font-size: 2rem; }
.latest-sum { margin: 4px 0 0; color: var(--muted); font: 700 1.125rem var(--condensed); letter-spacing: 0.06em; text-transform: uppercase; }
.latest-sum .delta { font-size: 1.375rem; }
.record-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr)); gap: 12px; margin: 0; padding: 16px 20px 20px; list-style: none; }
.record-tile { display: grid; overflow: hidden; grid-template-columns: auto 1fr; align-items: center; gap: 2px 14px; height: 100%; padding: 12px 14px; color: inherit; text-decoration: none; background: var(--surface); border: 1px solid var(--line); border-top: 4px solid var(--rank, var(--line)); border-radius: 12px; }
.record-tile .panel-plate { grid-row: span 5; min-width: 52px; }
.record-tile:hover .record-name { color: var(--accent); text-decoration: underline; }
.record-name { font: 800 1.1875rem/1.15 var(--condensed); letter-spacing: 0.03em; text-transform: uppercase; }
.tile-perf { color: var(--muted); font-size: 0.875rem; }
.tile-perf .gain { font-size: 1.25rem; }
.tile-perf small { display: block; font-size: 0.8125rem; }
.rank-move { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; font: 700 0.9375rem var(--condensed); letter-spacing: 0.03em; text-transform: uppercase; }
.rank-move .was { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); }
.rank-move .arrow { color: var(--muted); }
.rank-text b { margin-left: 4px; color: var(--muted); font-weight: 600; }
/* Same look as the rank change in the chart session box (.tip-delta.up). */
.delta { color: var(--accent); font: 700 0.875rem var(--condensed); letter-spacing: 0.04em; text-transform: uppercase; white-space: nowrap; }
.record-list { margin: 0; padding: 0 20px; list-style: none; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; }
.card .record-list { padding: 4px 20px 8px; border: 0; border-radius: 0; }
.record-list li { border-bottom: 1px solid var(--line); }
.record-list li:last-child { border-bottom: 0; }
.record-line { display: grid; grid-template-columns: 2.75rem 1fr auto; align-items: center; gap: 4px 10px; padding: 10px 0; color: inherit; text-decoration: none; }
.record-line:hover .ex > span { color: var(--accent); text-decoration: underline; }
.record-line .rank-move { grid-column: 2 / -1; }
.record-date { color: var(--muted); font: 700 0.9375rem var(--condensed); letter-spacing: 0.04em; }

.set-list { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; list-style: none; }
.set-list li { padding: 2px 10px; background: var(--surface-2); border: 1px solid var(--line); border-radius: 6px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.set-list small { color: var(--muted); font-size: 0.8125rem; }
/* The set that gives the session its rank, in the rank's colour. */
.mark-preview h2 { margin: 20px 0 8px; font-size: 1.25rem; }
.mark-preview h3 { margin: 12px 0 4px; font-size: 1rem; }
.mark-preview ul { margin: 0; padding-left: 20px; }
.mark-preview p { margin: 8px 0; }
.mark-moves { padding: 0 !important; list-style: none; }
.mark-moves li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 12px; padding: 6px 0; border-bottom: 1px solid var(--line); }
.mark-actions { display: flex; gap: 12px; margin-top: 20px; }
.mark-actions > * { flex: 1; }
.mark-dialog { width: min(560px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); padding: 20px 16px; color: var(--text); background: var(--bg); border: 1px solid var(--line); border-radius: 16px; }
.mark-dialog::backdrop { background: rgb(0 0 0 / 0.5); }
.mark-dialog h1 { margin-top: 0; font-size: 1.75rem; }
.merge-dialog { width: min(640px, calc(100vw - 32px)); }
.merge h2 { margin: 20px 0 8px; font-size: 1.1rem; }
.merge-changes, .merge-lines ul { margin: 0; padding: 0; list-style: none; }
.merge-change { padding: 10px 0; border-bottom: 1px solid var(--line); }
.merge-change.missing, .merge-line.missing { padding-left: 8px; border-left: 4px solid var(--error); }
.merge-place { margin: 0 0 4px; font-weight: 600; overflow-wrap: anywhere; }
.merge-conflict { margin: 0 0 4px; color: var(--error); font-weight: 600; }
.merge-choice { display: flex; gap: 8px; align-items: flex-start; min-height: 32px; padding: 4px 0; overflow-wrap: anywhere; }
.merge-choice input { flex: none; width: 20px; height: 20px; margin: 0; padding: 0; accent-color: var(--accent); }
.merge-change .small { margin: 4px 0 0; font-size: 0.85rem; }
.merge-lines { margin: 4px 0 0 24px; padding: 0; border: 0; }
.merge-lines[disabled] { opacity: 0.5; }
.merge-line { padding: 4px 0; border-top: 1px dashed var(--line); overflow-wrap: anywhere; }
/* "Edit" screens of the Data page: a list of rows, each opening its form. */
.edit-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.edit-head .button { width: auto; flex: none; padding: 8px 14px; font-size: 1rem; }
.edit-list { margin: 16px 0 0; padding: 0; list-style: none; border-top: 1px solid var(--line); }
.edit-list li { border-bottom: 1px solid var(--line); }
.edit-list a { display: flex; flex-direction: column; gap: 2px; min-height: 52px; padding: 8px 4px; justify-content: center; color: var(--text); text-decoration: none; overflow-wrap: anywhere; }
.edit-list a:hover strong { text-decoration: underline; }
.edit-list .muted { font-size: 0.9rem; }
.new-muscle, .edit-new { display: none; }
.edit-form:has(option[value="+"]:checked) :is(.new-muscle, .edit-new) { display: block; }
.edit-unlinked h2 { margin: 20px 0 4px; font-size: 1.2rem; }
.edit-unlinked .hint { margin: 0; }
.edit-unlinked li { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 52px; padding: 8px 4px; }
.edit-unlinked li > span { display: flex; flex-direction: column; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
.edit-list a.button { display: inline-block; flex: none; min-height: 0; padding: 6px 12px; color: var(--accent-text); }
.rule-equipment, .rule-comment { display: none; }
.edit-form:has(#rule-entry option[value="add_empty_weight"]:checked) .rule-equipment, .edit-form:has(#rule-entry option[value="not_comparable"]:checked) .rule-comment { display: block; }
.edit-ordered li { display: flex; align-items: center; gap: 8px; }
.edit-ordered li > a { flex: 1; min-width: 0; }
.edit-ordered form { display: flex; flex: none; gap: 6px; }
.edit-ordered button { min-width: 44px; min-height: 44px; padding: 0; font-size: 1.2rem; }
.edit-ordered button:disabled { opacity: 0.4; cursor: default; }
.edit-used h2 { margin: 8px 0 4px; font-size: 1.1rem; }
.edit-users { margin: 0 0 16px; padding-left: 20px; overflow-wrap: anywhere; }
.edit-users li + li { margin-top: 4px; }
.edit-actions { display: flex; flex-direction: column; gap: 12px; margin-top: 8px; }
/* "Rank scale": lines with their emblem, colour swatches and a live preview. */
.edit-list a.rank-line { flex-direction: row; align-items: center; justify-content: flex-start; gap: 12px; }
.rank-hint { margin-top: 16px; }
.zone-head { margin: 20px 0 0; font-size: 1.05rem; }
.scale-start { margin: 16px 0 12px; }
.scale-switch { margin: 24px 0 0; }
.scale-start .hint { margin-top: 8px; }
.choices { margin: 0 0 16px; padding: 0; border: 0; }
.choices legend { margin-bottom: 8px; padding: 0; font-weight: 600; }
.choices label { display: flex; align-items: flex-start; gap: 10px; min-height: 44px; padding: 6px 0; font-weight: 600; }
.choices label:has(input:disabled) { opacity: 0.5; }
.choices input { flex: none; width: 20px; height: 20px; margin: 2px 0 0; padding: 0; accent-color: var(--accent); }
.choices .muted { display: block; font-weight: 400; font-size: 0.875rem; }
.start-no-levels { margin: 0 0 16px; }
.start-no-levels .hint { margin-bottom: 8px; }
.start-percentile, .start-level { display: none; }
.start-level > .hint:first-child { margin-bottom: 12px; }
.edit-form:has(input[name="basis"][value="percentile"]:checked) .start-percentile, .edit-form:has(input[name="basis"][value="level"]:checked) .start-level { display: block; }
.zone-head + .rank-list { margin-top: 8px; }
.rank-line > span { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.other-ceiling, .other-color { display: none; }
.edit-form:has(#scale-ceiling option[value="other"]:checked) .other-ceiling, .edit-form:has(input[name="color"][value="other"]:checked) .other-color { display: block; }
.swatches { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; min-width: 0; margin: 0 0 16px; padding: 0; border: 0; }
.swatches legend { margin-bottom: 8px; padding: 0; font-weight: 600; }
.swatch { position: relative; width: 40px; height: 40px; margin: 0; background: var(--swatch); border: 2px solid var(--line); border-radius: 50%; cursor: pointer; }
.swatch input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; opacity: 0; cursor: pointer; }
.swatch:has(input:checked) { outline: 3px solid var(--accent); outline-offset: 2px; }
.swatch:has(input:focus-visible) { outline: 3px solid var(--text); outline-offset: 2px; }
.swatch-text { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; margin: 0; font-weight: 400; }
.swatch-text input { width: 20px; height: 20px; margin: 0; padding: 0; accent-color: var(--accent); }
.other-color input { width: 64px; height: 44px; padding: 2px; }
.rank-preview { display: flex; align-items: center; gap: 12px; margin: 0 0 16px; padding: 12px; background: var(--surface-2); border-radius: 8px; overflow-wrap: anywhere; }
.rank-preview .label { color: var(--muted); font-size: 0.875rem; }
/* "New level": one line per standard row, its level below beside the new value. */
.level-group h3 { margin: 16px 0 4px; font-size: 1rem; overflow-wrap: anywhere; }
.level-row { display: grid; grid-template-columns: 1fr 7.5rem; align-items: center; gap: 4px 12px; padding: 6px 0; border-top: 1px solid var(--line); }
.level-row label { margin: 0; }
.level-row label .muted { display: block; font-weight: 400; font-size: 0.875rem; }
.level-row input { margin: 0; }
.level-pending { display: flex; flex-direction: column; gap: 8px; }
.level-pending p { margin: 0; }
.muscle-switches { margin: 0; padding: 0; list-style: none; }
.muscle-switches li { border-bottom: 1px solid var(--line); }
.muscle-switches li:last-child { border-bottom: 0; }
.muscle-switches form { display: flex; align-items: center; gap: 12px; min-height: 52px; }
.muscle-switches .muscle-name { flex: 1; font-weight: 600; }
.toggle { position: relative; flex: none; width: 48px; height: 28px; padding: 0; background: var(--track); border: 1px solid var(--line); border-radius: 999px; box-shadow: none; }
.toggle::after { content: ""; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; background: #fff; border-radius: 50%; box-shadow: 0 1px 2px rgb(0 0 0 / 0.3); transition: transform 0.15s; }
.toggle[aria-checked="true"] { background: var(--accent); border-color: var(--accent); }
.toggle[aria-checked="true"]::after { transform: translateX(20px); }
.mark-form { margin: 0 0 16px; }
.mark-form .button, .day-edit-link .button { display: inline-block; width: auto; padding: 8px 14px; font-size: 1rem; }
.day-edit-link { margin: 0 0 16px; }
.set-list li.set-switch { padding: 0; }
.set-switch label { display: flex; align-items: center; gap: 6px; min-height: 36px; padding: 2px 10px 2px 8px; cursor: pointer; }
.set-switch input { width: 18px; height: 18px; margin: 0; accent-color: var(--accent); }
.set-list li.off { opacity: 0.55; border-style: dashed; }
.mark-label, .card-why { margin: 4px 0 0; color: var(--muted); font-size: 0.875rem; }
.card.retired .card-rank { color: var(--muted); }
.set-list li.best { border-color: var(--rank); box-shadow: inset 0 0 0 1px var(--rank); font-weight: 600; }
/* A set that opens the calculator: the whole chip is the link. */
.set-list a.set-link { display: block; margin: -2px -10px; padding: 2px 10px; color: inherit; text-decoration: none; border-radius: 6px; }
.set-list li:has(> a.set-link:hover) { border-color: var(--accent); }

/* Below 1240 px the settings and logout pills show their icon alone, so the bar keeps
   one row; the name stays for screen readers. French, the longer language, sets the width,
   with room for a third icon and a scrollbar. */
@media (max-width: 1239.98px) {
  .bar-tools { gap: 8px; }
  .bar-tools .logout, .bar-tools .settings-link { width: 40px; padding: 0; justify-content: center; }
  .logout-label, .settings-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
}
/* Where even that row is too wide, the links take a second row under the logo and the
   pills, their first word lined up with the logo. */
@media (min-width: 600px) and (max-width: 979.98px) {
  .bar nav { order: 1; flex-basis: 100%; margin-left: -12px; }
}

/* Phones */
@media (max-width: 599.98px) {
  main.narrow { padding-top: 24px; }
  /* The links become a tab bar fixed to the bottom, one equal column each, above the
     system's bottom inset (the iPhone home indicator). The chart box (.tip) stays above it. */
  body:has(.bar nav) { padding-bottom: calc(64px + env(safe-area-inset-bottom, 0px)); }
  .bar nav { position: fixed; z-index: 5; left: 0; right: 0; bottom: 0; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 0; padding-bottom: env(safe-area-inset-bottom, 0px); background: var(--surface); border-top: 1px solid var(--line); box-shadow: 0 -4px 14px rgba(0, 0, 0, 0.08); }
  .bar nav a { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-width: 0; height: 64px; padding: 0 2px; font-size: 0.75rem; letter-spacing: 0.04em; }
  .bar nav a svg { display: block; }
  .bar nav a span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bar nav a[aria-current="page"] { color: var(--accent); }
  .bar nav a[aria-current="page"]::after { top: 0; bottom: auto; left: 22%; right: 22%; border-radius: 0 0 3px 3px; }
  .bar-inner { padding-top: 10px; padding-bottom: 10px; }
  h2 { font-size: 1.5rem; }
  .hero-body { grid-template-columns: auto 1fr; gap: 16px 20px; padding: 20px; }
  .hero-plate svg { width: 96px; height: 96px; }
  .hero-text { display: contents; }
  .hero-plate { grid-row: 1 / span 2; }
  .hero-text .eyebrow { align-self: end; }
  .rank-name { align-self: start; font-size: 2.75rem; }
  .score, .segments, .to-next, .hero-side { grid-column: 1 / -1; }
  .score { margin: 0; }
  .segments { max-width: none; }
  .hero-side { flex-direction: row; flex-wrap: wrap; gap: 12px 24px; }
  .as-of { padding: 0 20px 16px; }
  .panel-head { padding: 16px 16px 4px; }
  .chart-switch { margin: 4px 16px 12px; }
  .calc-link { margin: 8px 16px 16px; }
  .next-rank { padding: 4px 16px 16px; }
  .since { flex-basis: 100%; margin: 0; text-align: left; }
  .sessions > li { grid-template-columns: 1fr; padding: 12px 16px; }
  .latest-head { padding: 16px 16px 12px; }
  .record-tiles { grid-template-columns: 1fr; padding: 12px 16px 16px; }
  .record-list, .card .record-list { padding-left: 16px; padding-right: 16px; }
}
/* Six tab labels fit side by side: without letter spacing from 360 px, and down to 320 px
   with smaller letters and no side padding. The top bar stays on one row. */
@media (max-width: 399.98px) {
  .bar nav a { letter-spacing: 0; }
}
@media (max-width: 359.98px) {
  .bar nav a { padding: 0; font-size: 0.6875rem; }
  .bar-inner { gap: 0 12px; }
  .bar-tools { gap: 6px; }
  .theme [role="group"] { gap: 8px; }
  .theme button { padding: 6px 6px 10px; letter-spacing: 0.02em; }
  .language button { padding: 12px 6px; }
  /* "Change the password" stays on one line. */
  button, .button { padding-left: 8px; padding-right: 8px; letter-spacing: 0.04em; }
  /* A long rank name such as "Champion 1" stays inside the home and calculator cards. */
  .hero-plate svg { width: 80px; height: 80px; }
  .hero .rank-name { font-size: 2.25rem; }
}

/* The assistant: the conversations on the left, the open one beside them. The list runs
   edge to edge, and stays in view while the page scrolls. */
.bar-tools .assistant-link { justify-content: center; width: 40px; padding: 0; }
body:has(.chat-page) { display: flex; flex-direction: column; min-height: 100vh; min-height: 100dvh; }
main:has(> .chat-page) { display: grid; flex: 1; grid-template-columns: minmax(0, 1fr); width: 100%; max-width: none; padding: 0; }
.chat-page { display: grid; grid-template-columns: 18rem minmax(0, 1fr); }
.chat-page form { margin-top: 0; }
.chat-list { background: var(--surface); border-right: 1px solid var(--line); }
#chat-list { position: sticky; top: 0; max-height: 100vh; max-height: 100dvh; overflow-y: auto; padding: 20px 12px; }
.chat-list-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; padding-left: 8px; }
.chat-list-top h2 { margin: 0; font-size: 1.25rem; }
.chat-icon { display: grid; flex: none; place-items: center; width: 40px; height: 40px; color: var(--text); background: var(--surface-2); border: 1px solid var(--line); border-radius: 8px; }
.chat-icon:hover { color: var(--accent); border-color: var(--accent); }
:is(.chat-icon, .chat-new, .composer) svg { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.chat-new { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 10px; font-size: 1.0625rem; letter-spacing: 0.05em; }
.chat-none { margin: 20px 8px 0; }
.chat-list ul { margin: 20px -12px 0; padding: 0; list-style: none; border-top: 1px solid var(--line); }
.chat-list li { display: flex; align-items: center; padding-right: 10px; border-bottom: 1px solid var(--line); }
.chat-list li:hover .chat-title, .chat-list li.is-current .chat-title { color: var(--accent); }
.chat-list li.is-current { background: var(--bg); }
.chat-open { flex: 1; min-width: 0; padding: 11px 8px 11px 20px; color: inherit; text-decoration: none; }
.chat-title { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-height: 1.25; font-weight: 600; overflow-wrap: anywhere; }
.chat-date { display: block; margin-top: 2px; color: var(--muted); font: 600 0.875rem var(--condensed); letter-spacing: 0.04em; }
.chat-list li .chat-icon { width: 36px; height: 36px; color: var(--muted); background: none; border: 0; }
.chat-list li .chat-icon:hover { color: var(--error); }
.chat-delete { flex: 1; min-width: 0; padding: 12px 10px 14px 20px; }
.chat-delete p { margin: 0 0 10px; font-weight: 600; line-height: 1.25; overflow-wrap: anywhere; }
.chat-delete div { display: flex; gap: 8px; }
.chat-delete button, .chat-delete .button { padding: 8px 6px; font-size: 1rem; letter-spacing: 0.04em; }
.chat-main { display: flex; flex-direction: column; min-width: 0; }
.chat { flex: 1; width: 100%; max-width: 50rem; margin: 0 auto; padding: 20px 16px 0; }
.chat-head { display: flex; align-items: center; gap: 12px; margin-bottom: 20px; }
.chat-head h1 { flex: 1; min-width: 0; margin: 0; font-size: 1.75rem; overflow-wrap: anywhere; }
.chat-show, .chat-veil { display: none; }
.list-hidden { grid-template-columns: minmax(0, 1fr); }
.list-hidden .chat-list { display: none; }
.list-hidden .chat-show { display: grid; }
.chat-welcome .button { margin-top: 20px; }
.chat-welcome p { margin: 0 0 12px; }
.chat-question { width: fit-content; max-width: 85%; margin: 0 0 24px auto; padding: 12px 16px; background: var(--surface-2); border: 1px solid var(--line); border-radius: 16px 16px 4px 16px; white-space: pre-wrap; overflow-wrap: anywhere; }
.chat-answer { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px; margin-bottom: 28px; }
.chat-content { padding-top: 4px; overflow-wrap: anywhere; }
.chat-content :is(p, ul, ol, pre, blockquote, .chat-table) { margin: 0 0 12px; }
.chat-content :is(ul, ol) { padding-left: 22px; }
.chat-content li { margin-bottom: 4px; }
.chat-content li > :is(ul, ol, p, pre) { margin: 4px 0; }
.chat-content :is(h2, h3, h4) { margin: 20px 0 8px; line-height: 1.2; }
.chat-content h2 { font-size: 1.4375rem; }
.chat-content h3 { font-size: 1.25rem; }
.chat-content h4 { font-size: 1.0625rem; }
.chat-content hr { margin: 16px 0; border: 0; border-top: 1px solid var(--line); }
.chat-content blockquote { padding-left: 14px; color: var(--muted); border-left: 3px solid var(--line); }
.chat-content code { padding: 1px 5px; background: var(--surface-2); border-radius: 4px; }
.chat-content pre { overflow-x: auto; padding: 12px 14px; background: var(--surface-2); border: 1px solid var(--line); border-radius: 8px; overflow-wrap: normal; }
.chat-content pre code { padding: 0; background: none; }
/* A wide table scrolls in its own frame. */
.chat-table { overflow-x: auto; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; overflow-wrap: normal; }
.chat-table table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.chat-table :is(th, td) { padding: 9px 14px; text-align: left; border-bottom: 1px solid var(--line); }
.chat-table td[style$="right"] { white-space: nowrap; }
.chat-table th { color: var(--muted); font: 700 0.9375rem var(--condensed); letter-spacing: 0.06em; text-transform: uppercase; background: var(--surface-2); }
.chat-table tr:last-child td { border-bottom: 0; }
.chat-content .chat-note { color: var(--muted); font-size: 0.9375rem; }
.chat-content .chat-read { margin-top: 16px; padding-top: 10px; border-top: 1px solid var(--line); }
.chat-content .chat-read:first-child { margin-top: 0; padding-top: 0; border-top: 0; }
.chat-content .error { margin: 0 0 12px; }
/* A change to approve, then the line left once answered. */
.approval { margin: 0 0 16px; padding: 18px 20px 20px; background: var(--surface); border: 2px solid var(--accent); border-radius: 16px; }
.approval:focus, .answered:focus { outline: none; }
.chat-content :is(.approval, .answered) .eyebrow { margin: 0; }
.approval .eyebrow, .answered:not(.muted) .eyebrow { color: var(--accent); }
.chat-content .approval h2 { margin: 0 0 12px; font-size: 1.75rem; line-height: 1.15; }
.approval dl { margin: 0; border-top: 1px solid var(--line); }
.approval dl div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 16px; padding: 8px 0; border-bottom: 1px solid var(--line); }
.approval dt { color: var(--muted); }
.approval dd { margin: 0 0 0 auto; font-weight: 600; text-align: right; }
.approval dd span { display: block; }
.approval h3 { margin: 16px 0 2px; font-size: 1.125rem; line-height: 1; }
.chat-content .approval .mark-moves, .chat-content .approval .mark-moves li { margin: 0; }
.approval details { margin: 10px 0 0; }
.approval summary { width: fit-content; cursor: pointer; font-weight: 600; }
.chat-content .approval .hint { margin: 14px 0 16px; }
/* Until the answer is finished. */
.approval button:disabled { opacity: 0.5; cursor: default; }
.answered { margin: 0 0 16px; padding: 12px 16px; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; }
.chat-content .answered p { margin: 0; }
.answered button { width: auto; margin-top: 10px; padding: 8px 12px; font-size: 1rem; }
/* The copy of the chart that fits the answer, which the list narrows, not the window. */
.chat-chart { container-type: inline-size; margin: 0 0 16px; }
.chat-chart figcaption { padding: 14px 24px 8px; }
.chat-chart svg.chart { display: none; }
@container (max-width: 479.98px) { .chat-chart svg.only-narrow { display: block; } }
@container (min-width: 480px) and (max-width: 639.98px) { .chat-chart svg.only-medium { display: block; } }
@container (min-width: 640px) { .chat-chart svg.only-large { display: block; } }
.chat-chart .compare-key { margin: 0; padding: 0 24px 18px; }
.chat-chart .compare-key li { margin: 0; }
.chat-chart :is(.next-rank, .gap-note) { margin: 0; padding: 4px 24px 18px; }
.chat-retry button { width: auto; padding: 8px 14px; font-size: 1rem; }
live-answer { display: block; }
.chat-content .chat-writing { display: flex; gap: 5px; margin: 8px 0 0; }
.chat-writing span { width: 7px; height: 7px; background: var(--accent); border-radius: 50%; animation: chat-writing 1.2s infinite ease-in-out; }
.chat-writing span:nth-child(2) { animation-delay: 0.15s; }
.chat-writing span:nth-child(3) { animation-delay: 0.3s; }
@keyframes chat-writing { 0%, 60%, 100% { opacity: 0.25; } 30% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .chat-writing span { animation: none; } }
.composer { position: sticky; bottom: 0; padding: 12px 16px; background: var(--bg); border-top: 1px solid var(--line); }
.composer .error { max-width: 48rem; margin: 0 auto 10px; }
.composer .error:empty { display: none; }
.composer-inner { display: flex; align-items: flex-end; gap: 8px; max-width: 48rem; margin: 0 auto; }
.composer textarea { display: block; flex: 1; min-width: 0; max-height: 12rem; padding: 11px 12px; font: inherit; color: var(--text); background: var(--surface); border: 1px solid var(--input-border); border-radius: 8px; resize: none; field-sizing: content; }
.composer-inner button { display: grid; place-items: center; width: 48px; height: 48px; padding: 0; }
.composer-inner button.quiet svg path { fill: currentColor; }
/* The model that answers, under the question field; its form opens in its place. */
.under-ask { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; max-width: 48rem; margin: 8px auto 0; }
#chat-model { flex: 1 1 0; min-width: 0; }
#chat-model:has(form) { flex-basis: 100%; }
#chat-model:has(form) + #chat-usage { display: none; }
.chat-model { display: flex; align-items: center; gap: 4px; width: fit-content; max-width: 100%; min-height: 36px; padding: 4px 8px 4px 12px; font: 600 0.9375rem Barlow, system-ui, sans-serif; letter-spacing: 0; text-transform: none; }
.chat-model span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chat-model svg { flex: none; }
/* A turning ring, in place of the arrow beside the question, until the list of models comes. */
a[data-wait][aria-busy="true"] { cursor: progress; }
.account-row .account-edit[aria-busy="true"] { display: flex; align-items: center; }
.chat-model[aria-busy="true"] svg { display: none; }
a[data-wait][aria-busy="true"]::after { content: ""; flex: none; width: 16px; height: 16px; margin: 0 2px; border: 2px solid var(--line); border-top-color: var(--accent); border-radius: 50%; animation: turning 0.8s linear infinite; }
@keyframes turning { to { transform: rotate(1turn); } }
@media (prefers-reduced-motion: reduce) { a[data-wait][aria-busy="true"]::after { animation: none; } }
#chat-model .row-actions { margin-top: 12px; }
/* What the conversation takes, at the other end of the same line; its details open under both. */
#chat-usage { display: contents; }
.chat-spent { flex: none; }
.chat-spent, .chat-spending { font-variant-numeric: tabular-nums; }
.chat-spent[aria-expanded="true"] svg { transform: rotate(180deg); }
.chat-spending { flex-basis: 100%; margin: 0; border-top: 1px solid var(--line); }
.chat-spending > div { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 16px; padding: 8px 0; border-bottom: 1px solid var(--line); }
.chat-spending > div:last-child { padding-bottom: 0; border-bottom: 0; }
.chat-spending dt { font-weight: 600; overflow-wrap: anywhere; }
.chat-spending small { display: block; color: var(--muted); font-weight: 400; font-size: 0.875rem; }
.chat-spending dd { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px 12px; margin: 0 0 0 auto; text-align: right; }
.chat-spending .button { width: auto; padding: 8px 14px; font-size: 1rem; }
.chat-share { flex-basis: 100%; height: 6px; overflow: hidden; background: var(--line); border-radius: 3px; }
.chat-share span { display: block; height: 100%; background: var(--accent); }
#chat-model :is(button, .row-actions .button) { padding: 8px 14px; font-size: 1.0625rem; }
.composer-missing { align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; }
.composer-missing p { flex: 1 1 16rem; margin: 0; }
.composer-missing .button { width: auto; padding: 8px 14px; font-size: 1rem; }
/* Below 1000 px the list slides over the page, which a veil covers. */
@media (max-width: 999.98px) {
  .chat-page { grid-template-columns: minmax(0, 1fr); }
  .chat-list { display: none; }
  .chat-show { display: grid; }
  .list-open .chat-list { display: block; position: fixed; z-index: 21; inset: 0 auto 0 0; width: min(20rem, 85vw); }
  .list-open .chat-veil { display: block; position: fixed; z-index: 20; inset: 0; background: rgb(0 0 0 / 0.55); }
  .chat-list li .chat-icon { width: 44px; height: 44px; }
}
@media (max-width: 599.98px) {
  .chat-answer { grid-template-columns: minmax(0, 1fr); }
  .chat-avatar { display: none; }
  .chat-head h1 { font-size: 1.5rem; }
  .chat-spent .only-wide { display: none; }
  /* Above the tab bar. */
  .composer { bottom: calc(64px + env(safe-area-inset-bottom, 0px)); }
}
`;
