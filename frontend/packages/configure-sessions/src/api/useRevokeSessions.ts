// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {useMutation, useQueryClient, type UseMutationResult} from '@tanstack/react-query';
import {useConfig, useToast} from '@thunderid/contexts';
import {useThunderID} from '@thunderid/react';
import {useTranslation} from 'react-i18next';
import SessionQueryKeys from '../constants/session-query-keys';
import type {RevokeTarget} from '../models/session';

/**
 * Custom hook to revoke one session, through `DELETE /sessions/{sessionId}`, or every session of a user,
 * through `DELETE /sessions?userId=`. Revoking signs the session out of its applications.
 *
 * @returns TanStack Query mutation object for revoking sessions
 */
export default function useRevokeSessions(): UseMutationResult<void, Error, RevokeTarget> {
  const {http} = useThunderID();
  const {getServerUrl} = useConfig();
  const queryClient = useQueryClient();
  const {t} = useTranslation('sessions');
  const {showToast} = useToast();

  return useMutation<void, Error, RevokeTarget>({
    mutationFn: async (target: RevokeTarget): Promise<void> => {
      const path =
        'sessionId' in target
          ? `/sessions/${encodeURIComponent(target.sessionId)}`
          : `/sessions?${new URLSearchParams({userId: target.userId}).toString()}`;

      await http.request({
        url: `${getServerUrl()}${path}`,
        method: 'DELETE',
      } as unknown as Parameters<typeof http.request>[0]);
    },
    onSuccess: (_data, target) => {
      queryClient.invalidateQueries({queryKey: [SessionQueryKeys.SESSIONS]}).catch(() => {
        // Ignore invalidation errors
      });
      showToast(
        'sessionId' in target ? t('revoke.success', 'Session revoked') : t('revoke.allSuccess', 'Sessions revoked'),
        'success',
      );
    },
  });
}
