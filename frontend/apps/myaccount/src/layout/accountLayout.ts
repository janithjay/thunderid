// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

/**
 * The layout My Account renders: its tabs, in order, and the components in each. It comes from the My
 * Account configuration of the application, set in the Control Plane console and served with the
 * application's flow metadata. Without one, My Account renders DEFAULT_TABS.
 */

export type BuiltInTabId = 'home' | 'personal' | 'security' | 'devices';

export type SectionType =
  | 'home.personalInfo'
  | 'home.securityCheckup'
  | 'home.devices'
  | 'home.apps'
  | 'profile'
  | 'credential'
  | 'passkeys'
  | 'sessions'
  | 'link';

export type TabIcon = 'info' | 'help' | 'link' | 'star' | 'settings' | 'bell';

export interface AccountSection {
  attribute?: string;
  id: string;
  type: SectionType;
  url?: string;
}

export interface AccountTab {
  custom?: boolean;
  hidden?: boolean;
  icon?: TabIcon;
  id: string;
  sections: AccountSection[];
}

export const BUILT_IN_TABS: BuiltInTabId[] = ['home', 'personal', 'security', 'devices'];

export const DEFAULT_TABS: AccountTab[] = [
  {
    id: 'home',
    sections: [
      {id: 'personal-summary', type: 'home.personalInfo'},
      {id: 'security-checkup', type: 'home.securityCheckup'},
      {id: 'devices-summary', type: 'home.devices'},
      {id: 'apps-summary', type: 'home.apps'},
    ],
  },
  {id: 'personal', sections: [{id: 'profile', type: 'profile'}]},
  {
    id: 'security',
    sections: [
      {id: 'password', type: 'credential', attribute: 'password'},
      {id: 'passkeys', type: 'passkeys'},
    ],
  },
  {id: 'devices', sections: [{id: 'sessions', type: 'sessions'}]},
];

const SECTION_TYPES: ReadonlySet<string> = new Set<SectionType>([
  'home.personalInfo',
  'home.securityCheckup',
  'home.devices',
  'home.apps',
  'profile',
  'credential',
  'passkeys',
  'sessions',
  'link',
]);

/** Whether a value read from the server is a section this version of My Account can render. */
const isRenderable = (section: AccountSection): boolean =>
  SECTION_TYPES.has(section.type) && (section.type !== 'link' || (section.url ?? '').startsWith('https://'));

/**
 * The tabs to show, in order: the configured ones that are not hidden, without sections this version
 * cannot render. Without a configuration, or with one that shows nothing, the default tabs.
 */
export function resolveTabs(configured: AccountTab[] | undefined): AccountTab[] {
  const tabs: AccountTab[] = (configured ?? [])
    .filter((tab: AccountTab) => !tab.hidden)
    .map((tab: AccountTab) => ({...tab, sections: (tab.sections ?? []).filter(isRenderable)}));

  return tabs.length > 0 ? tabs : DEFAULT_TABS;
}

/** Whether a tab is one My Account has without a configuration. */
export const isBuiltInTab = (id: string): id is BuiltInTabId => (BUILT_IN_TABS as string[]).includes(id);
