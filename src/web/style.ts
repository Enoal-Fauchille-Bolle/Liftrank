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
:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
`;
