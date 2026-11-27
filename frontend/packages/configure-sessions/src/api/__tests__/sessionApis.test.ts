// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {renderHook, waitFor} from '@thunderid/test-utils';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import useGetSessions from '../useGetSessions';
import useRevokeSessions from '../useRevokeSessions';

const mockHttpRequest = vi.fn();

vi.mock('@thunderid/react', () => ({
  useThunderID: () => ({http: {request: mockHttpRequest}}),
}));

vi.mock('@thunderid/contexts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@thunderid/contexts')>();
  return {
    ...actual,
    useConfig: () => ({getServerUrl: () => 'https://api.test.com'}),
  };
});

describe('session APIs', () => {
  beforeEach(() => {
    mockHttpRequest.mockReset();
  });

  it('lists a user’s sessions with paging', async () => {
    const page = {totalResults: 0, startIndex: 1, count: 0, sessions: []};
    mockHttpRequest.mockResolvedValue({data: page});

    const {result} = renderHook(() => useGetSessions({userId: 'user 1'}, 10, 20));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(page);
    expect(mockHttpRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://api.test.com/sessions?userId=user+1&limit=10&offset=20',
        method: 'GET',
      }),
    );
  });

  it('lists an application’s sessions', async () => {
    mockHttpRequest.mockResolvedValue({data: {totalResults: 0, startIndex: 1, count: 0, sessions: []}});

    const {result} = renderHook(() => useGetSessions({appId: 'app-1'}, 10, 0));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockHttpRequest).toHaveBeenCalledWith(
      expect.objectContaining({url: 'https://api.test.com/sessions?appId=app-1&limit=10&offset=0'}),
    );
  });

  it('stops re-reading the list once listing is refused', async () => {
    vi.useFakeTimers({shouldAdvanceTime: true});
    try {
      mockHttpRequest.mockRejectedValue(Object.assign(new Error('forbidden'), {response: {status: 403}}));

      const {result} = renderHook(() => useGetSessions({userId: 'user-1'}, 10, 0));

      await waitFor(() => expect(result.current.isError).toBe(true));
      const calls = mockHttpRequest.mock.calls.length;
      await vi.advanceTimersByTimeAsync(60 * 1000);
      expect(mockHttpRequest).toHaveBeenCalledTimes(calls);
    } finally {
      vi.useRealTimers();
    }
  });

  it('revokes one session by its ID', async () => {
    mockHttpRequest.mockResolvedValue({});

    const {result, queryClient} = renderHook(() => useRevokeSessions());
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    result.current.mutate({sessionId: 'sess 1'});

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockHttpRequest).toHaveBeenCalledWith(
      expect.objectContaining({url: 'https://api.test.com/sessions/sess%201', method: 'DELETE'}),
    );
    expect(invalidate).toHaveBeenCalledWith({queryKey: ['sessions']});
  });

  it('revokes every session of a user', async () => {
    mockHttpRequest.mockResolvedValue({});

    const {result} = renderHook(() => useRevokeSessions());
    result.current.mutate({userId: 'user 1'});

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockHttpRequest).toHaveBeenCalledWith(
      expect.objectContaining({url: 'https://api.test.com/sessions?userId=user+1', method: 'DELETE'}),
    );
  });

  it('reports a failed revoke', async () => {
    mockHttpRequest.mockRejectedValue(new Error('revoke failed'));

    const {result} = renderHook(() => useRevokeSessions());
    result.current.mutate({sessionId: 'sess-1'});

    await waitFor(() => expect(result.current.error?.message).toBe('revoke failed'));
  });
});
