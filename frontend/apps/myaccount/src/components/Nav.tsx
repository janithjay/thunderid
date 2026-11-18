// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {Loading, SignedIn, SignedOut, SignInButton, UserDropdown, useThunderID} from '@thunderid/react';
import type {ReactElement} from 'react';
import {useTranslation} from 'react-i18next';
import {Outlet, useNavigate} from 'react-router';
import AppShell from './AppShell';
import type {BrandDesignTheme} from '../hooks/useBrandTheme';
import useServerTranslations from '../i18n/useServerTranslations';

export default function Nav(): ReactElement {
  const navigate = useNavigate();
  const {t} = useTranslation();
  const {meta} = useThunderID();
  const appName: string = meta?.application?.name ?? t('app.title', 'My Account');

  useServerTranslations();

  return (
    <AppShell
      name={appName}
      logoUrl={meta?.application?.logoUrl}
      designTheme={meta?.design?.theme as BrandDesignTheme | undefined}
      actions={
        <>
          <SignedIn>
            <UserDropdown
              showTriggerLabel
              manageProfileLabel={t('nav.manageProfile', 'Account')}
              onManageProfile={() => void navigate('/account')}
            />
          </SignedIn>
          <SignedOut>
            <SignInButton />
          </SignedOut>
        </>
      }
    >
      <Loading>
        <div className="loading-screen">{t('app.loading', 'Loading')}</div>
      </Loading>

      <Outlet />
    </AppShell>
  );
}
