// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {describe, expect, it} from 'vitest';
import describeUserAgent from '../describeUserAgent';

describe('describeUserAgent', () => {
  it.each([
    [
      'Chrome on macOS',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
      {browser: 'Chrome', os: 'macOS'},
    ],
    [
      'Safari on iOS',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      {browser: 'Safari', os: 'iOS'},
    ],
    [
      'Edge on Windows',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0',
      {browser: 'Edge', os: 'Windows'},
    ],
    [
      'Firefox on Linux',
      'Mozilla/5.0 (X11; Linux x86_64; rv:131.0) Gecko/20100101 Firefox/131.0',
      {browser: 'Firefox', os: 'Linux'},
    ],
    [
      'Samsung Internet on Android',
      'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',
      {browser: 'Samsung Internet', os: 'Android'},
    ],
    [
      'Opera on Windows',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36 OPR/114.0.0.0',
      {browser: 'Opera', os: 'Windows'},
    ],
    [
      'Chrome on ChromeOS',
      'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
      {browser: 'Chrome', os: 'ChromeOS'},
    ],
    [
      'the Android SDK',
      'ThunderID-Android/1.4.0 (Android 11; Redmi Note 8 Pro)',
      {device: 'Redmi Note 8 Pro', os: 'Android', app: true},
    ],
    ['the iOS SDK', 'ThunderID-iOS/1.4.0 (iOS 15.8; iPhone 7)', {device: 'iPhone 7', os: 'iOS', app: true}],
    ['a mobile SDK without a device', 'ThunderID-iOS/1.4.0 (iOS 15.8)', {device: undefined, os: 'iOS', app: true}],
    [
      'an iOS in-app browser as Safari',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
      {browser: 'Safari', os: 'iOS'},
    ],
    [
      'an Android in-app browser as Chrome',
      'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36',
      {browser: 'Chrome', os: 'Android'},
    ],
    [
      'an iOS or macOS app without the SDK',
      'Quickstart/3 CFNetwork/3860.600.12 Darwin/27.0.0',
      {client: 'Quickstart', platform: 'Apple'},
    ],
    [
      'an Apple app whose name has a space',
      'My%20App/1 CFNetwork/1568.100.1 Darwin/24.0.0',
      {client: 'My App', platform: 'Apple'},
    ],
    [
      'an Android app without the SDK',
      'Dalvik/2.1.0 (Linux; U; Android 14; Pixel 8 Build/AP2A.240805.005)',
      {device: 'Pixel 8', os: 'Android', app: true},
    ],
    [
      'an Android app on the emulator',
      'Dalvik/2.1.0 (Linux; U; Android 17; sdk_gphone16k_arm64 Build/CP31.260623.012)',
      {device: 'sdk_gphone16k_arm64', os: 'Android', app: true},
    ],
    [
      'an Android app on a build with no Build tag',
      'Dalvik/2.1.0 (Linux; U; Android 13; SM-S918B)',
      {device: 'SM-S918B', os: 'Android', app: true},
    ],
  ])('recognizes %s', (_name, userAgent, expected) => {
    expect(describeUserAgent(userAgent)).toEqual(expected);
  });

  it.each([
    ['a device', 'SmartTV/2.0', 'SmartTV 2.0'],
    ['a command-line tool', 'curl/8.7.1', 'curl 8.7.1'],
    ['a client without a version', 'node', 'node'],
    ['a client whose name has a space', 'My%20Tool/1.0', 'My Tool 1.0'],
  ])('names %s that is not a browser by its product', (_name, userAgent, client) => {
    expect(describeUserAgent(userAgent)).toEqual({client});
  });

  it('leaves a User-Agent with no product unrecognized', () => {
    expect(describeUserAgent('(compatible)')).toEqual({});
  });

  it('handles a missing User-Agent', () => {
    expect(describeUserAgent(undefined)).toEqual({});
    expect(describeUserAgent('')).toEqual({});
  });
});
