// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {UserIcon} from '@thunderid/react';
import type {ReactElement, ReactNode} from 'react';
import type {AccountTab} from '../../layout/accountLayout';

/** A 20px line icon. */
function Svg({children}: {children: ReactNode}): ReactElement {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

// The paths of each icon a tab can show, by the tab ID for a built-in tab and by the icon name for a custom one.
const PATHS: Record<string, ReactNode> = {
  home: (
    <>
      <path d="M3 12l9-9 9 9" />
      <path d="M5 10v10h14V10" />
    </>
  ),
  security: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
  devices: (
    <>
      <rect x="2" y="4" width="14" height="10" rx="1.5" />
      <path d="M1 17h16" />
      <rect x="17" y="8" width="6" height="12" rx="1.5" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8v.01" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 015 0c0 1.5-2.5 2-2.5 3.5M12 17v.01" />
    </>
  ),
  link: (
    <>
      <path d="M10 14a4 4 0 005.66 0l3-3a4 4 0 00-5.66-5.66l-1 1" />
      <path d="M14 10a4 4 0 00-5.66 0l-3 3a4 4 0 005.66 5.66l1-1" />
    </>
  ),
  star: <path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z" />,
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16V11a6 6 0 0112 0v5l2 2H4z" />
      <path d="M10 20a2 2 0 004 0" />
    </>
  ),
};

/** The icon of a tab: its built-in icon, or the icon a custom tab names. */
export default function TabIcon({tab}: {tab: AccountTab}): ReactElement {
  if (!tab.custom && tab.id === 'personal') {
    // SDK icon, sized to match the other 20px icons.
    return <UserIcon width={20} height={20} strokeWidth={1.75} aria-hidden="true" />;
  }
  return <Svg>{PATHS[tab.custom ? (tab.icon ?? 'info') : tab.id] ?? PATHS.info}</Svg>;
}
