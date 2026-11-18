// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {
  Bell,
  CircleHelp,
  Home,
  Info,
  Link,
  MonitorSmartphone,
  Settings,
  ShieldCheck,
  Star,
  UserRound,
} from '@wso2/oxygen-ui-icons-react';
import type {JSX} from 'react';
import type {MyAccountTab} from '../models/my-account';

// Each icon by the ID of a built-in tab, or the icon name of a custom one.
const ICONS: Record<string, typeof Info> = {
  home: Home,
  personal: UserRound,
  security: ShieldCheck,
  devices: MonitorSmartphone,
  info: Info,
  help: CircleHelp,
  link: Link,
  star: Star,
  settings: Settings,
  bell: Bell,
};

/**
 * The icon My Account shows for a tab.
 */
export default function TabIcon({tab}: {tab: MyAccountTab}): JSX.Element {
  const Icon: typeof Info = ICONS[tab.custom ? (tab.icon ?? 'info') : tab.id] ?? Info;
  return <Icon size={16} aria-hidden />;
}
