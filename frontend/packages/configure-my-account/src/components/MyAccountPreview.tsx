// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {GatePreview} from '@thunderid/configure-design';
import type {Theme} from '@thunderid/design';
import {useTheme} from '@wso2/oxygen-ui';
import {useCallback, useEffect, useMemo, useRef, useState, type JSX} from 'react';
import {useTranslation} from 'react-i18next';
import type {MyAccountTab, MyAccountText} from '../models/my-account';
import {
  buildPreviewState,
  PREVIEW_MESSAGE_SOURCE,
  type PreviewMessage,
  type PreviewSelection,
  type PreviewState,
} from '../utils/previewState';

interface MyAccountPreviewProps {
  application: {logoUrl?: string; name: string};
  language: string;
  onSelect: (selection: PreviewSelection) => void;
  /** The address of My Account's preview page, which the Console serves. */
  pageUrl: string;
  selection: PreviewSelection;
  tabs: MyAccountTab[];
  text: MyAccountText;
  /** The application's design theme: null while it loads, undefined when it has none. */
  theme: Theme | null | undefined;
  toolbarPortal: HTMLElement | null;
}

const isPreviewMessage = (event: MessageEvent, frame: Window | null): event is MessageEvent<PreviewMessage> =>
  frame !== null &&
  event.source === frame &&
  event.origin === window.location.origin &&
  (event.data as {source?: unknown} | null)?.source === PREVIEW_MESSAGE_SOURCE;

/**
 * My Account itself, in the design preview frame with its toolbar of device sizes, color schemes and zoom. The
 * frame runs My Account's own preview page, which renders the app's own shell, tabs and components with sample
 * data, so it looks exactly as My Account does. The draft is sent to it as it changes; hovering a tab or a
 * component there names it, and clicking one selects it here.
 */
export default function MyAccountPreview({
  application,
  language,
  onSelect,
  pageUrl,
  selection,
  tabs,
  text,
  theme,
  toolbarPortal,
}: MyAccountPreviewProps): JSX.Element {
  const {t} = useTranslation('myAccountConfig');
  const consoleTheme = useTheme();
  // The frame's window, set as soon as the page is written into it, before its scripts can announce they
  // are ready, so that announcement is never missed.
  const frame = useRef<Window | null>(null);
  const onSelectRef = useRef<typeof onSelect>(onSelect);
  const [ready, setReady] = useState<boolean>(false);
  const [colorScheme, setColorScheme] = useState<'light' | 'dark'>('light');

  const state: PreviewState = useMemo(
    () =>
      buildPreviewState({
        t,
        accent: consoleTheme.palette.primary.main,
        application,
        colorScheme,
        designTheme: theme ?? null,
        language,
        selection,
        tabs,
        text,
      }),
    [t, consoleTheme, application, colorScheme, theme, language, selection, tabs, text],
  );

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const onMessage = (event: MessageEvent): void => {
      if (!isPreviewMessage(event, frame.current)) return;
      if (event.data.type === 'ready') {
        setReady(true);
      } else {
        onSelectRef.current(event.data.selection);
      }
    };
    window.addEventListener('message', onMessage);
    return (): void => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    // Sent once the application's theme has loaded, so the preview never shows another design first.
    if (ready && theme !== null) {
      frame.current?.postMessage({source: PREVIEW_MESSAGE_SOURCE, type: 'state', state}, window.location.origin);
    }
  }, [ready, state, theme]);

  const onPageWindow = useCallback((window: Window): void => {
    frame.current = window;
  }, []);

  return (
    <GatePreview
      theme={undefined}
      pageUrl={pageUrl}
      displayName={application.name}
      toolbarPortal={toolbarPortal}
      onPageWindow={onPageWindow}
      onColorSchemeChange={setColorScheme}
    />
  );
}
