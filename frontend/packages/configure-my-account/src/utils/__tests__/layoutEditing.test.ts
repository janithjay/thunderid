// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {describe, expect, it} from 'vitest';
import {DEFAULT_TABS} from '../../constants/catalog';
import type {MyAccountTab} from '../../models/my-account';
import {
  addCustomTab,
  addSection,
  allowedSections,
  layoutOf,
  layoutProblem,
  moveItem,
  moveSection,
  removeSection,
  removeTab,
  setText,
  toggleTabHidden,
  uniqueId,
  usedIds,
} from '../layoutEditing';

const ids = (tabs: MyAccountTab[]): string[] => tabs.map((tab: MyAccountTab) => tab.id);

describe('layout editing', () => {
  it('moves an item within the list and leaves the original as it was', () => {
    const tabs: MyAccountTab[] = DEFAULT_TABS;

    expect(ids(moveItem(tabs, 2, -1))).toEqual(['home', 'security', 'personal', 'devices']);
    expect(ids(moveItem(tabs, 0, -1))).toEqual(ids(tabs));
    expect(ids(moveItem(tabs, 3, 1))).toEqual(ids(tabs));
    expect(ids(tabs)).toEqual(['home', 'personal', 'security', 'devices']);
  });

  it('hides, adds and removes tabs; a built-in tab can only be hidden', () => {
    const hidden: MyAccountTab[] = toggleTabHidden(DEFAULT_TABS, 'home');
    expect(hidden[0].hidden).toBe(true);
    expect(toggleTabHidden(hidden, 'home')[0].hidden).toBe(false);

    const withHelp: MyAccountTab[] = addCustomTab(DEFAULT_TABS, 'help', 'help');
    expect(withHelp[4]).toEqual({id: 'help', custom: true, icon: 'help', sections: []});
    expect(ids(removeTab(withHelp, 'help'))).toEqual(ids(DEFAULT_TABS));
    expect(ids(removeTab(withHelp, 'home'))).toEqual(ids(withHelp));
  });

  it('adds, moves and removes components', () => {
    let tabs: MyAccountTab[] = addSection(DEFAULT_TABS, 'security', {id: 'pin', type: 'credential', attribute: 'pin'});
    expect(tabs[2].sections.map((section) => section.id)).toEqual(['password', 'passkeys', 'pin']);

    tabs = moveSection(tabs, 'security', 2, -2);
    expect(tabs[2].sections.map((section) => section.id)).toEqual(['pin', 'password', 'passkeys']);

    tabs = removeSection(tabs, 'security', 'password');
    expect(tabs[2].sections.map((section) => section.id)).toEqual(['pin', 'passkeys']);
  });

  it('offers Home cards only in Home, other components elsewhere, and links anywhere', () => {
    const home = allowedSections(DEFAULT_TABS[0]).map((entry) => entry.type);
    const security = allowedSections(DEFAULT_TABS[2]).map((entry) => entry.type);

    expect(home).toEqual(['home.personalInfo', 'home.securityCheckup', 'home.devices', 'home.apps', 'link']);
    expect(security).toEqual(['profile', 'credential', 'passkeys', 'sessions', 'link']);
  });

  it('makes an unused ID in the form the server accepts', () => {
    const used: Set<string> = usedIds(DEFAULT_TABS);

    expect(uniqueId('Help Center', used)).toBe('help-center');
    expect(uniqueId('Passkeys', used)).toBe('passkeys-2');
    expect(uniqueId('42 ways!', used)).toBe('ways');
    expect(uniqueId('!!!', used)).toBe('item');
  });

  it('sets text and removes it when emptied', () => {
    const text = setText({}, 'en-US', 'tabs.home', 'Overview');
    expect(text).toEqual({'en-US': {'tabs.home': 'Overview'}});
    expect(setText(text, 'en-US', 'tabs.home', '')).toEqual({});
  });

  it('says why a layout cannot be saved', () => {
    expect(layoutProblem(DEFAULT_TABS)).toBeUndefined();
    expect(layoutProblem(DEFAULT_TABS.map((tab) => ({...tab, hidden: true})))?.[0]).toBe('validation.noVisibleTab');
    expect(
      layoutProblem(addSection(DEFAULT_TABS, 'personal', {id: 'l', type: 'link', url: 'http://example.com'}))?.[0],
    ).toBe('validation.invalidLink');
    expect(layoutProblem(addCustomTab(DEFAULT_TABS, 'Bad ID', 'info'))?.[0]).toBe('validation.invalidId');
  });

  it('reads the layout from the application metadata, and falls back to the default one', () => {
    const tabs: MyAccountTab[] = [{id: 'security', sections: []}];
    const text = {'en-US': {'tabs.security': 'Sign-in'}};

    expect(layoutOf({id: 'a', name: 'A', metadata: {myAccount: {tabs, text}}})).toEqual({tabs, text});
    expect(layoutOf({id: 'a', name: 'A', metadata: {myAccount: {tabs}}})).toEqual({tabs, text: {}});
    expect(layoutOf({id: 'a', name: 'A'})).toEqual({tabs: DEFAULT_TABS, text: {}});
    expect(layoutOf({id: 'a', name: 'A', metadata: {myAccount: 'home'}})).toEqual({tabs: DEFAULT_TABS, text: {}});
    expect(layoutOf({id: 'a', name: 'A', metadata: {myAccount: {tabs: 'home'}}})).toEqual({
      tabs: DEFAULT_TABS,
      text: {},
    });
  });
});
