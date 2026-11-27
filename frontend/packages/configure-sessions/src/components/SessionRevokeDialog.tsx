// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {getErrorMessage} from '@thunderid/utils';
import {Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle} from '@wso2/oxygen-ui';
import {useState, type JSX} from 'react';
import {useTranslation} from 'react-i18next';
import useRevokeSessions from '../api/useRevokeSessions';
import type {RevokeTarget} from '../models/session';

export interface SessionRevokeDialogProps {
  open: boolean;
  /** The session, or the user whose sessions, to revoke. */
  target: RevokeTarget | null;
  onClose: () => void;
}

/**
 * Dialog for confirming that a session, or every session of a user, is revoked.
 */
export default function SessionRevokeDialog({open, target, onClose}: SessionRevokeDialogProps): JSX.Element {
  const {t} = useTranslation('sessions');
  const revokeSessions = useRevokeSessions();
  const [error, setError] = useState<string | null>(null);
  const all = target !== null && 'userId' in target;

  const handleCancel = (): void => {
    if (revokeSessions.isPending) return;
    setError(null);
    revokeSessions.reset();
    onClose();
  };

  const handleConfirm = (): void => {
    if (!target) return;

    setError(null);
    revokeSessions.mutate(target, {
      onSuccess: (): void => {
        onClose();
      },
      onError: (err: Error) => {
        setError(getErrorMessage(err, t, 'revoke.error', 'Failed to revoke. Please try again.'));
      },
    });
  };

  return (
    <Dialog open={open} onClose={handleCancel} maxWidth="sm" fullWidth>
      <DialogTitle>
        {all ? t('revoke.allTitle', 'Revoke all sessions') : t('revoke.title', 'Revoke session')}
      </DialogTitle>
      <DialogContent>
        <DialogContentText sx={{mb: 2}}>
          {all
            ? t(
                'revoke.allMessage',
                'The user is signed out of every application on every device, and must sign in again to use them.',
              )
            : t(
                'revoke.message',
                'The user is signed out of every application in this session, and must sign in again to use them.',
              )}
        </DialogContentText>
        <Alert severity="warning" sx={{mb: 2}}>
          {t('revoke.disclaimer', 'This action cannot be undone.')}
        </Alert>
        {error && (
          <Alert severity="error" sx={{mt: 2}}>
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={handleCancel} disabled={revokeSessions.isPending}>
          {t('common:actions.cancel')}
        </Button>
        <Button
          onClick={handleConfirm}
          color="error"
          variant="contained"
          disabled={revokeSessions.isPending || !target}
        >
          {revokeSessions.isPending ? t('revoke.pending', 'Revoking...') : t('revoke.confirm', 'Revoke')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
