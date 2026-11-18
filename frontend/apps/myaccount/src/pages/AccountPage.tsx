// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {useThunderID} from '@thunderid/react';
import type {ReactElement} from 'react';
import {useSearchParams} from 'react-router';
import AccountHome, {type HomeTarget} from '../components/AccountHome';
import AccountSectionView from '../components/AccountSectionView';
import AccountView from '../components/AccountView';
import {resolveTabs, type AccountSection, type AccountTab} from '../layout/accountLayout';

/** The My Account configuration the flow metadata carries for the application, when it has one. */
interface MyAccountMeta {
  myAccount?: {tabs?: AccountTab[]};
}

// The tabs, their order and the components in each come from the application's My Account configuration.
export default function AccountPage(): ReactElement {
  const {meta} = useThunderID();
  const tabs: AccountTab[] = resolveTabs((meta as MyAccountMeta | null)?.myAccount?.tabs);
  const [searchParams, setSearchParams] = useSearchParams();
  // The URL is the source of truth, so browser back/forward also switch tabs. Without one, the first tab.
  const tab: AccountTab = tabs.find((item: AccountTab) => item.id === searchParams.get('tab')) ?? tabs[0];

  const selectTab = (id: string): void => {
    setSearchParams(id === tabs[0].id ? {} : {tab: id});
  };

  return (
    <AccountView
      tabs={tabs}
      tab={tab}
      onSelectTab={selectTab}
      renderHome={(home: AccountTab) => (
        <AccountHome
          sections={home.sections}
          canNavigate={(target: HomeTarget) => tabs.some((item: AccountTab) => item.id === target)}
          onNavigate={selectTab}
        />
      )}
      renderSection={(section: AccountSection) => <AccountSectionView section={section} />}
    />
  );
}
