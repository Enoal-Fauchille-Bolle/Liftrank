/** What a User-Agent says about the device, as far as the rules below recognise it. */
export interface DeviceName {
  readonly browser: string | undefined;
  readonly system: string | undefined;
}

// First match wins. A browser's text often names the ones it derives from (Edge and
// Opera write "Chrome/", Chrome writes "Safari/"), so each comes before those names.
const BROWSERS: readonly (readonly [string, RegExp])[] = [
  ["Edge", /\bEdg(?:e|A|iOS)?\//],
  ["Opera", /\b(?:OPR|OPiOS)\/|\bOpera\b/],
  ["Samsung Internet", /\bSamsungBrowser\//],
  ["Firefox", /\b(?:Firefox|FxiOS)\//],
  ["Chrome", /\b(?:Chrome|CriOS)\//],
  ["Safari", /\bVersion\/[\d.]+.*\bSafari\//],
];

// Android writes "Linux" and iOS writes "like Mac OS X", so both come first.
const SYSTEMS: readonly (readonly [string, RegExp])[] = [
  ["Android", /\bAndroid\b/],
  ["iOS", /\b(?:iPhone|iPad|iPod)\b/],
  ["Windows", /\bWindows\b/],
  ["macOS", /\bMac OS X\b|\bMacintosh\b/],
  ["Linux", /\bLinux\b/],
];

const first = (
  rules: readonly (readonly [string, RegExp])[],
  userAgent: string,
) => rules.find(([, pattern]) => pattern.test(userAgent))?.[0];

/** The browser and system a User-Agent names, each undefined when unrecognised. */
export function deviceName(userAgent: string): DeviceName {
  return {
    browser: first(BROWSERS, userAgent),
    system: first(SYSTEMS, userAgent),
  };
}
