// Served at /static/style.css. Kept as a string so the compiled server needs no copied file.
export const STYLE = `
:root {
  color-scheme: light dark;
  --bg: #f6f7f9;
  --surface: #ffffff;
  --text: #1c2026;
  --muted: #5b6470;
  --border: #d3d8df;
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
    --accent: #6c9cf0;
    --accent-text: #0c1424;
    --error: #f2877f;
  }
}
* { box-sizing: border-box; }
body {
  margin: 0;
  padding: 16px;
  background: var(--bg);
  color: var(--text);
  font: 1rem/1.5 system-ui, sans-serif;
}
main {
  max-width: 24rem;
  margin: 8vh auto 0;
  padding: 24px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
}
main.wide { max-width: 48rem; margin-top: 4vh; }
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
  border: 1px solid var(--border);
  border-radius: 8px;
}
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
  justify-content: space-between;
  gap: 12px;
  font-size: 1.25rem;
  font-weight: 600;
}
.value {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  text-align: right;
}
.emblem { flex: none; }
details { border-top: 1px solid var(--border); }
summary {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  cursor: pointer;
  font-weight: 600;
}
.lines { margin: 0 0 12px; padding: 0; list-style: none; }
.lines li {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 0 6px 12px;
}
details > p { margin: 0 0 8px 12px; }
form { margin-top: 24px; }
a { color: var(--accent); }
h3 { margin: 16px 0 4px; font-size: 1rem; }
.charts { display: grid; grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr)); gap: 8px 24px; }
svg.chart { display: block; width: 100%; max-width: 34rem; height: auto; }
.chart .band { fill: var(--bg); }
.chart .grid { stroke: var(--border); stroke-width: 1; }
.chart .axis { fill: var(--muted); font: 11px system-ui, sans-serif; }
.chart .line { fill: none; stroke: var(--accent); stroke-width: 2; stroke-linejoin: round; }
.chart .end { fill: var(--accent); }
:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
`;
