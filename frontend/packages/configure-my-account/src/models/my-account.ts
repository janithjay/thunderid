// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

/**
 * The type of a component My Account can show in a tab.
 *
 * @public
 */
export type MyAccountSectionType =
  | 'home.personalInfo'
  | 'home.securityCheckup'
  | 'home.devices'
  | 'home.apps'
  | 'profile'
  | 'credential'
  | 'passkeys'
  | 'sessions'
  | 'link';

/**
 * An icon a custom tab can show.
 *
 * @public
 */
export type MyAccountTabIcon = 'info' | 'help' | 'link' | 'star' | 'settings' | 'bell';

/**
 * One component in a tab, used as it is.
 *
 * @public
 */
export interface MyAccountSection {
  attribute?: string;
  id: string;
  type: MyAccountSectionType;
  url?: string;
}

/**
 * One tab of My Account.
 *
 * @public
 */
export interface MyAccountTab {
  custom?: boolean;
  hidden?: boolean;
  icon?: MyAccountTabIcon;
  id: string;
  sections: MyAccountSection[];
}

/**
 * Text that replaces My Account's own, by language and then by key.
 *
 * @public
 */
export type MyAccountText = Record<string, Record<string, string>>;

/**
 * How My Account is laid out: its tabs, and its text by language. An application holds it in its metadata, under
 * {@link MY_ACCOUNT_METADATA_KEY}, and My Account reads it from there.
 *
 * @public
 */
export interface MyAccountLayout {
  tabs: MyAccountTab[];
  text?: MyAccountText;
}

/**
 * The metadata key that holds the My Account layout of an application.
 *
 * @public
 */
export const MY_ACCOUNT_METADATA_KEY = 'myAccount';

/**
 * An application as the application API returns it, with the fields this package reads. The rest is kept as it
 * is, so that saving the layout leaves the application's other settings unchanged.
 *
 * @public
 */
export interface MyAccountApplication {
  [field: string]: unknown;
  id: string;
  isReadOnly?: boolean;
  metadata?: Record<string, unknown>;
  name: string;
  themeId?: string;
}
