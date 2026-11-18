// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {DEFAULT_TABS, ITEM_ID_PATTERN, MAX_SECTIONS_PER_TAB, MAX_TABS, SECTION_CATALOG} from '../constants/catalog';
import type {SectionCatalogEntry} from '../constants/catalog';
import {
  MY_ACCOUNT_METADATA_KEY,
  type MyAccountApplication,
  type MyAccountLayout,
  type MyAccountSection,
  type MyAccountTab,
  type MyAccountTabIcon,
  type MyAccountText,
} from '../models/my-account';

/**
 * The edits the My Account editor makes. Each returns a new layout and leaves the one it is given as it is.
 */

/** Moves the item at index by delta places, staying within the list. */
export const moveItem = <T>(items: T[], index: number, delta: number): T[] => {
  const target: number = index + delta;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) {
    return items;
  }
  const moved: T[] = [...items];
  const [item] = moved.splice(index, 1);
  moved.splice(target, 0, item);
  return moved;
};

/** Changes one tab. */
const updateTab = (tabs: MyAccountTab[], tabId: string, update: (tab: MyAccountTab) => MyAccountTab): MyAccountTab[] =>
  tabs.map((tab: MyAccountTab) => (tab.id === tabId ? update(tab) : tab));

/** Shows a hidden tab, or hides a shown one. */
export const toggleTabHidden = (tabs: MyAccountTab[], tabId: string): MyAccountTab[] =>
  updateTab(tabs, tabId, (tab: MyAccountTab) => ({...tab, hidden: !tab.hidden}));

/** Adds a custom tab at the end. */
export const addCustomTab = (tabs: MyAccountTab[], id: string, icon: MyAccountTabIcon): MyAccountTab[] => [
  ...tabs,
  {id, custom: true, icon, sections: []},
];

/** Removes a custom tab. A built-in tab can only be hidden. */
export const removeTab = (tabs: MyAccountTab[], tabId: string): MyAccountTab[] =>
  tabs.filter((tab: MyAccountTab) => tab.id !== tabId || !tab.custom);

/** Moves a component within its tab. */
export const moveSection = (tabs: MyAccountTab[], tabId: string, index: number, delta: number): MyAccountTab[] =>
  updateTab(tabs, tabId, (tab: MyAccountTab) => ({...tab, sections: moveItem(tab.sections, index, delta)}));

/** Removes a component from its tab. */
export const removeSection = (tabs: MyAccountTab[], tabId: string, sectionId: string): MyAccountTab[] =>
  updateTab(tabs, tabId, (tab: MyAccountTab) => ({
    ...tab,
    sections: tab.sections.filter((section: MyAccountSection) => section.id !== sectionId),
  }));

/** Adds a component at the end of a tab. */
export const addSection = (tabs: MyAccountTab[], tabId: string, section: MyAccountSection): MyAccountTab[] =>
  updateTab(tabs, tabId, (tab: MyAccountTab) => ({...tab, sections: [...tab.sections, section]}));

/** The components a tab can show: the Home cards in Home, the other components elsewhere, and links anywhere. */
export const allowedSections = (tab: MyAccountTab): SectionCatalogEntry[] => {
  const home: boolean = tab.id === 'home' && !tab.custom;
  return SECTION_CATALOG.filter((entry: SectionCatalogEntry) => entry.home === 'any' || entry.home === home);
};

/** Every section and tab ID in the layout, which a new one must not reuse. */
export const usedIds = (tabs: MyAccountTab[]): Set<string> =>
  new Set(tabs.flatMap((tab: MyAccountTab) => [tab.id, ...tab.sections.map((section) => section.id)]));

/** An ID in the form the server accepts, made from a name and not yet used. */
export const uniqueId = (name: string, used: Set<string>): string => {
  const base: string =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^[^a-z]+|-+$/g, '')
      .slice(0, 28) || 'item';
  let id: string = base;
  for (let suffix = 2; used.has(id); suffix += 1) {
    id = `${base}-${suffix}`;
  }
  return id;
};

/** Sets one piece of text in one language. An empty value removes it, so My Account's own text shows. */
export const setText = (text: MyAccountText, language: string, key: string, value: string): MyAccountText => {
  const values: Record<string, string> = {...(text[language] ?? {})};
  if (value) {
    values[key] = value;
  } else {
    delete values[key];
  }
  const next: MyAccountText = {...text, [language]: values};
  if (Object.keys(values).length === 0) {
    delete next[language];
  }
  return next;
};

/**
 * Why a layout cannot be saved, as a translation key and its English fallback, or nothing when it can. The server
 * leaves out a layout that breaks these rules, and My Account then shows its default tabs, so the editor checks
 * them before a save.
 */
export const layoutProblem = (tabs: MyAccountTab[]): [string, string] | undefined => {
  if (!tabs.some((tab: MyAccountTab) => !tab.hidden)) {
    return ['validation.noVisibleTab', 'Show at least one tab.'];
  }
  if (tabs.length > MAX_TABS) {
    return ['validation.tooManyTabs', 'My Account can have at most 12 tabs.'];
  }
  if (tabs.some((tab: MyAccountTab) => tab.sections.length > MAX_SECTIONS_PER_TAB)) {
    return ['validation.tooManySections', 'A tab can have at most 20 components.'];
  }
  const invalidId: boolean = tabs.some(
    (tab: MyAccountTab) =>
      !ITEM_ID_PATTERN.test(tab.id) ||
      tab.sections.some((section: MyAccountSection) => !ITEM_ID_PATTERN.test(section.id)),
  );
  if (invalidId) {
    return ['validation.invalidId', 'A tab or component has an invalid ID.'];
  }
  const invalidLink: boolean = tabs.some((tab: MyAccountTab) =>
    tab.sections.some(
      (section: MyAccountSection) => section.type === 'link' && !(section.url ?? '').startsWith('https://'),
    ),
  );
  if (invalidLink) {
    return ['validation.invalidLink', 'Every link must start with https://.'];
  }
  return undefined;
};

/**
 * The layout an application's metadata holds, or My Account's default one when it holds none.
 */
export const layoutOf = (application: MyAccountApplication): Required<MyAccountLayout> => {
  const stored: unknown = application.metadata?.[MY_ACCOUNT_METADATA_KEY];
  if (typeof stored !== 'object' || stored === null || !Array.isArray((stored as MyAccountLayout).tabs)) {
    return {tabs: DEFAULT_TABS, text: {}};
  }
  const {tabs, text} = stored as MyAccountLayout;
  return {tabs, text: typeof text === 'object' && text !== null ? text : {}};
};
