// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import userEvent from '@testing-library/user-event';
import {render, screen} from '@thunderid/test-utils';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import SessionRevokeDialog from '../SessionRevokeDialog';

const {mutateMock, resetMock} = vi.hoisted(() => ({
  mutateMock: vi.fn(),
  resetMock: vi.fn(),
}));
let isPending = false;
vi.mock('../../api/useRevokeSessions', () => ({
  default: () => ({mutate: mutateMock, reset: resetMock, isPending}),
}));

describe('SessionRevokeDialog', () => {
  const onClose = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    isPending = false;
  });

  it('asks to revoke one session', () => {
    render(<SessionRevokeDialog open target={{sessionId: 'sess-1'}} onClose={onClose} />);

    expect(screen.getByText('Revoke session')).toBeInTheDocument();
    expect(
      screen.getByText(
        'The user is signed out of every application in this session, and must sign in again to use them.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('This action cannot be undone.')).toBeInTheDocument();
  });

  it('asks to revoke every session of a user', () => {
    render(<SessionRevokeDialog open target={{userId: 'user-1'}} onClose={onClose} />);

    expect(screen.getByText('Revoke all sessions')).toBeInTheDocument();
    expect(
      screen.getByText(
        'The user is signed out of every application on every device, and must sign in again to use them.',
      ),
    ).toBeInTheDocument();
  });

  it('revokes and closes on success', async () => {
    mutateMock.mockImplementation((_target, {onSuccess}: {onSuccess: () => void}) => onSuccess());
    render(<SessionRevokeDialog open target={{sessionId: 'sess-1'}} onClose={onClose} />);

    await userEvent.click(screen.getByRole('button', {name: 'Revoke'}));

    expect(mutateMock).toHaveBeenCalledWith({sessionId: 'sess-1'}, expect.any(Object));
    expect(onClose).toHaveBeenCalled();
  });

  it('shows a failure in the dialog and stays open', async () => {
    mutateMock.mockImplementation((_target, {onError}: {onError: (err: Error) => void}) => onError(new Error('boom')));
    render(<SessionRevokeDialog open target={{sessionId: 'sess-1'}} onClose={onClose} />);

    await userEvent.click(screen.getByRole('button', {name: 'Revoke'}));

    expect(screen.getByText('Failed to revoke. Please try again.')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('resets and closes on cancel', async () => {
    render(<SessionRevokeDialog open target={{sessionId: 'sess-1'}} onClose={onClose} />);

    await userEvent.click(screen.getByRole('button', {name: 'Cancel'}));

    expect(resetMock).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('disables both buttons while revoking', () => {
    isPending = true;
    render(<SessionRevokeDialog open target={{sessionId: 'sess-1'}} onClose={onClose} />);

    expect(screen.getByRole('button', {name: 'Revoking...'})).toBeDisabled();
    expect(screen.getByRole('button', {name: 'Cancel'})).toBeDisabled();
  });
});
