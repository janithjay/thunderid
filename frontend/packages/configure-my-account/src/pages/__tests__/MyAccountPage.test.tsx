// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import userEvent from '@testing-library/user-event';
import {render, screen} from '@thunderid/test-utils';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {MyAccountApplication} from '../../models/my-account';
import MyAccountPage from '../MyAccountPage';

vi.mock('../../api/useGetProjectApplications', () => ({default: vi.fn()}));
vi.mock('../../api/useGetMyAccountApplication', () => ({default: vi.fn()}));
vi.mock('../../api/useSaveMyAccountLayout', () => ({default: vi.fn()}));
vi.mock('../../api/useGetApplicationTheme', () => ({default: () => undefined}));
vi.mock('../../components/MyAccountPreview', () => ({default: () => null}));

vi.mock('@thunderid/contexts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@thunderid/contexts')>()),
  useCapabilitiesContext: vi.fn(),
}));

const {default: useGetProjectApplications} = await import('../../api/useGetProjectApplications');
const {default: useGetMyAccountApplication} = await import('../../api/useGetMyAccountApplication');
const {default: useSaveMyAccountLayout} = await import('../../api/useSaveMyAccountLayout');
const {useCapabilitiesContext} = await import('@thunderid/contexts');

const APPLICATION: MyAccountApplication = {id: 'app-1', name: 'Acme Account', metadata: {}};

const query = (data: unknown): unknown => ({data, isLoading: false, isError: false});

describe('MyAccountPage', () => {
  let mutate: ReturnType<typeof vi.fn>;
  let can: boolean;

  beforeEach(() => {
    mutate = vi.fn();
    can = true;
    vi.mocked(useGetProjectApplications).mockReturnValue(
      query([
        {id: 'other', name: 'My Account'},
        {id: 'app-1', name: 'Acme Account', clientId: 'MY_ACCOUNT'},
      ]) as ReturnType<typeof useGetProjectApplications>,
    );
    vi.mocked(useGetMyAccountApplication).mockImplementation(
      (id: string | undefined) =>
        query(id === 'app-1' ? APPLICATION : undefined) as ReturnType<typeof useGetMyAccountApplication>,
    );
    vi.mocked(useSaveMyAccountLayout).mockReturnValue({
      mutate,
      reset: vi.fn(),
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useSaveMyAccountLayout>);
    vi.mocked(useCapabilitiesContext).mockReturnValue({
      can: () => can,
    } as unknown as ReturnType<typeof useCapabilitiesContext>);
  });

  it('edits the application My Account signs in with, found by its client ID', () => {
    render(<MyAccountPage previewUrl="/console/myaccount-preview.html" />);

    expect(useGetMyAccountApplication).toHaveBeenLastCalledWith('app-1');
    expect(screen.getByText('Acme Account')).toBeInTheDocument();
  });

  it('saves the draft into the application, and reverts it', async () => {
    const user = userEvent.setup();
    render(<MyAccountPage previewUrl="/console/myaccount-preview.html" />);
    const save: HTMLElement = screen.getByRole('button', {name: 'Save'});
    const revert: HTMLElement = screen.getByRole('button', {name: 'Revert'});
    expect(save).toBeDisabled();

    await user.click(screen.getByRole('checkbox', {name: 'Show Devices'}));
    expect(revert).toBeEnabled();
    await user.click(revert);
    expect(save).toBeDisabled();

    await user.click(screen.getByRole('checkbox', {name: 'Show Devices'}));
    await user.click(save);

    expect(mutate).toHaveBeenCalledTimes(1);
    const [{application, layout}] = mutate.mock.calls[0] as [
      {application: MyAccountApplication; layout: {tabs: {hidden?: boolean; id: string}[]}},
    ];
    expect(application).toBe(APPLICATION);
    expect(layout.tabs.find((tab) => tab.id === 'devices')?.hidden).toBe(true);
  });

  it('does not save a layout that shows no tab', async () => {
    const user = userEvent.setup();
    render(<MyAccountPage previewUrl="/console/myaccount-preview.html" />);

    for (const name of ['Home', 'Personal info', 'Security', 'Devices']) {
      await user.click(screen.getByRole('checkbox', {name: `Show ${name}`}));
    }

    expect(screen.getByText('Show at least one tab.')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Save'})).toBeDisabled();
  });

  it('does not save without permission to update applications', () => {
    can = false;
    render(<MyAccountPage previewUrl="/console/myaccount-preview.html" />);

    expect(screen.queryByRole('button', {name: 'Add tab'})).not.toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Save'})).toBeDisabled();
  });

  it('explains when the project has no My Account application', () => {
    vi.mocked(useGetProjectApplications).mockReturnValue(
      query([{id: 'web', name: 'Web'}]) as ReturnType<typeof useGetProjectApplications>,
    );

    render(<MyAccountPage previewUrl="/console/myaccount-preview.html" />);

    expect(screen.getByText(/This project has no My Account application/)).toBeInTheDocument();
  });
});
