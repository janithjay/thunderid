// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {sectionTag, tabLabel, type Translate} from './labels';
import type {MyAccountSection, MyAccountTab, MyAccountText} from '../models/my-account';

/**
 * The messages this editor and My Account's preview exchange. The preview is written into a frame of the
 * Console's page, so both run on the Console's origin, and each side accepts messages only from the other
 * window on that origin. My Account's `src/preview/protocol.ts` defines the same messages.
 */
export const PREVIEW_MESSAGE_SOURCE = 'thunderid-myaccount-preview';

/** What is selected: a tab, or a component in it. */
export interface PreviewSelection {
  sectionId?: string;
  tabId: string;
}

/** How the preview should look: the layout and text being edited, and the application's brand. */
export interface PreviewState {
  accent: string;
  application: {logoUrl?: string; name: string};
  colorScheme: 'light' | 'dark';
  designTheme: unknown;
  labels: Record<string, string>;
  language: string;
  selection: PreviewSelection;
  tabs: MyAccountTab[];
  text: Record<string, string>;
}

/** A message from the preview. */
export type PreviewMessage =
  | {source: typeof PREVIEW_MESSAGE_SOURCE; type: 'ready'}
  | {selection: PreviewSelection; source: typeof PREVIEW_MESSAGE_SOURCE; type: 'select'};

interface PreviewStateInput extends Omit<PreviewState, 'labels' | 'text'> {
  t: Translate;
  text: MyAccountText;
}

/**
 * The state the preview renders: the draft's tabs and its text for the language, with the name the preview shows
 * on each tab and component while it is hovered or selected. A component is named as code, by the component that
 * renders it, such as `<Passkeys />`.
 */
export const buildPreviewState = ({t, text, ...state}: PreviewStateInput): PreviewState => {
  const labels: Record<string, string> = {};
  state.tabs.forEach((tab: MyAccountTab) => {
    labels[`tab:${tab.id}`] = t('preview.tabLabel', 'Tab: {{name}}').replace(
      '{{name}}',
      tabLabel(t, tab, text, state.language),
    );
    tab.sections.forEach((section: MyAccountSection) => {
      labels[`section:${section.id}`] = sectionTag(section);
    });
  });
  return {...state, labels, text: text[state.language] ?? {}};
};
