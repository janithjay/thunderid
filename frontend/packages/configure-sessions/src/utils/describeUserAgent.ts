// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

/**
 * The browser, operating system and device model a User-Agent names. A part the string doesn't reveal is
 * left undefined.
 */
export interface UserAgentDescription {
  browser?: string;
  device?: string;
  os?: string;
  /** Whether a mobile SDK sent it, so the session is a native app's and has no browser. */
  app?: boolean;
  /**
   * The name and version a client that is not a browser gives itself, such as "SmartTV 2.0" for `SmartTV/2.0`.
   * Set only when no browser or operating system is recognized.
   */
  client?: string;
  /**
   * The platform such a client runs on when its User-Agent names no operating system: `Apple` for the
   * default User-Agent of an iOS or macOS app, which does not say which.
   */
  platform?: string;
}

// The User-Agent the mobile SDKs send: `ThunderID-Android/1.4.0 (Android 14; Google Pixel 8)`, or the
// iOS equivalent. The Flutter SDK bridges to those, so its requests carry the same header. The
// first word of the comment is the operating system, the part after `;` the device.
const NATIVE_SDK = /\bThunderID-(?:Android|iOS)\/\S*\s*\((\w+)[^;)]*(?:;\s*([^)]+))?\)/;

// The User-Agent Android's own HTTP stack sends from any app that sets none: `Dalvik/2.1.0 (Linux; U;
// Android 14; Pixel 8 Build/AP2A.240805.005)`. The device is the model before ` Build/`.
const ANDROID_APP = /^Dalvik\/\S*\s*\([^)]*\bAndroid\b[^;)]*;\s*([^;)]+?)(?:\s+Build\/[^)]*)?\)/;

// The User-Agent Apple's networking stack sends from any iOS or macOS app that sets none:
// `Quickstart/3 CFNetwork/3860.600.12 Darwin/27.0.0`. The app is the name before `/`; the build after it is
// left out, and the device and operating system are not given.
const APPLE_APP = /^([^\s/]+)\/\S*\s+CFNetwork\/\S+\s+Darwin\//;

// Checked in order: several browsers also carry the tokens of the ones they derive from, so Edge,
// Opera and Samsung Internet come before Chrome, and Chrome before Safari.
const BROWSERS: [RegExp, string][] = [
  [/\bEdg(?:e|A|iOS)?\//, 'Edge'],
  [/\b(?:OPR|Opera)\//, 'Opera'],
  [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\b(?:Firefox|FxiOS)\//, 'Firefox'],
  [/\b(?:Chrome|CriOS)\//, 'Chrome'],
  [/\bVersion\/[\d.]+.*\bSafari\//, 'Safari'],
];

const OPERATING_SYSTEMS: [RegExp, string][] = [
  [/\bWindows\b/, 'Windows'],
  [/\b(?:iPhone|iPad|iPod)\b/, 'iOS'],
  [/\bAndroid\b/, 'Android'],
  [/\bCrOS\b/, 'ChromeOS'],
  [/\bMac OS X\b|\bMacintosh\b/, 'macOS'],
  [/\bLinux\b/, 'Linux'],
];

// The first product token of a User-Agent: a name, optionally followed by `/` and a version.
const PRODUCT = /^([A-Za-z][\w.%-]*)(?:\/([\w.-]+))?/;

// Turns the percent-encoded spaces and symbols a client may put in its name back into text.
function decodeName(name: string): string {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

function firstMatch(userAgent: string, patterns: [RegExp, string][]): string | undefined {
  return patterns.find(([pattern]) => pattern.test(userAgent))?.[1];
}

/**
 * Reads the browser and operating system from a User-Agent, or the device from a mobile SDK's, for
 * showing a session as, for example, "Chrome on macOS". It recognizes the common browsers only, and is for display, never for decisions.
 *
 * @param userAgent - The raw User-Agent string
 * @returns The parts of the User-Agent that could be recognized
 */
export default function describeUserAgent(userAgent: string | undefined): UserAgentDescription {
  if (!userAgent) {
    return {};
  }
  const native = NATIVE_SDK.exec(userAgent);
  if (native) {
    return {device: native[2]?.trim() || undefined, os: native[1], app: true};
  }
  const android = ANDROID_APP.exec(userAgent);
  if (android) {
    return {device: android[1].trim(), os: 'Android', app: true};
  }
  const apple = APPLE_APP.exec(userAgent);
  if (apple) {
    return {client: decodeName(apple[1]), platform: 'Apple'};
  }
  const os = firstMatch(userAgent, OPERATING_SYSTEMS);
  // An in-app browser on iOS runs Safari's engine without naming it, so it is shown as Safari.
  const browser =
    firstMatch(userAgent, BROWSERS) ?? (os === 'iOS' && /\bAppleWebKit\//.test(userAgent) ? 'Safari' : undefined);
  if (browser ?? os) {
    return {browser, os};
  }
  const product = PRODUCT.exec(userAgent.trim());
  if (!product) {
    return {};
  }
  const name = decodeName(product[1]);
  return {client: product[2] ? `${name} ${product[2]}` : name};
}
