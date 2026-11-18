// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {describe, expect, it} from 'vitest';
import {DEFAULT_TABS, isBuiltInTab, resolveTabs, type AccountTab} from '../accountLayout';

describe('resolveTabs', () => {
  it('uses the default layout without a configuration', () => {
    expect(resolveTabs(undefined)).toEqual(DEFAULT_TABS);
  });

  it('keeps the configured order and drops hidden tabs', () => {
    const tabs: AccountTab[] = [
      {id: 'home', hidden: true, sections: []},
      {id: 'security', sections: [{id: 'passkeys', type: 'passkeys'}]},
      {id: 'help', custom: true, icon: 'help', sections: [{id: 'support', type: 'link', url: 'https://example.com'}]},
    ];

    expect(resolveTabs(tabs).map((tab: AccountTab) => tab.id)).toEqual(['security', 'help']);
  });

  it('drops sections it cannot render, such as an unknown type or a link that is not https', () => {
    const tabs = [
      {
        id: 'help',
        custom: true,
        sections: [
          {id: 'map', type: 'map'},
          {id: 'insecure', type: 'link', url: 'http://example.com'},
          {id: 'ok', type: 'link', url: 'https://example.com'},
        ],
      },
    ] as AccountTab[];

    expect(resolveTabs(tabs)[0].sections.map((section) => section.id)).toEqual(['ok']);
  });

  it('falls back to the default layout when every tab is hidden', () => {
    expect(resolveTabs([{id: 'home', hidden: true, sections: []}])).toEqual(DEFAULT_TABS);
  });

  it('knows the built-in tabs', () => {
    expect(isBuiltInTab('security')).toBe(true);
    expect(isBuiltInTab('help')).toBe(false);
  });
});
