// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import type {AccountTab} from '../layout/accountLayout';

/**
 * The messages the Console's My Account editor and this preview exchange. The Console writes the preview into
 * a frame of its own page, so both run on the Console's origin, and each side accepts messages only from the
 * other window on that origin.
 */
export const PREVIEW_MESSAGE_SOURCE = 'thunderid-myaccount-preview';

/** What is selected in the editor: a tab, or a component in it. */
export interface PreviewSelection {
  sectionId?: string;
  tabId: string;
}

/** How the preview should look: the layout and text being edited, and the application's brand. */
export interface PreviewState {
  /** The color the preview outlines and names a hovered or selected region in. */
  accent: string;
  application: {logoUrl?: string; name: string};
  colorScheme: 'light' | 'dark';
  /** The application's design theme, as the flow metadata carries it, or null when it has none. */
  designTheme: unknown;
  /** The names to show for each tab and component, by `tab:<id>` and `section:<id>`. */
  labels: Record<string, string>;
  language: string;
  selection: PreviewSelection;
  tabs: AccountTab[];
  /** The text being edited for `language`, by key, over My Account's own. */
  text: Record<string, string>;
}

export type PreviewMessage =
  | {source: typeof PREVIEW_MESSAGE_SOURCE; type: 'ready'}
  | {source: typeof PREVIEW_MESSAGE_SOURCE; type: 'select'; selection: PreviewSelection}
  | {source: typeof PREVIEW_MESSAGE_SOURCE; type: 'state'; state: PreviewState};
