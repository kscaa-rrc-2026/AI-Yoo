import { useCallback, useEffect, useState } from 'react';
import type { Notification } from '@docflow/shared-types';

export interface NotificationApiClient {
  list: (params: { page: number; pageSize: number }) => Promise<{ data: Notification[]; total: number }>;
  unreadCount: () => Promise<number>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
}

const POLL_INTERVAL_MS = 30_000;

/**
 * Shared bell-icon data hook, used by both the staff portal and the client portal
 * (Section 5.1 / 5.2 both specify a bell icon with badge-counted unread notifications).
 * Polling, not a websocket, on purpose — v1 has no push channel (Section 4.4).
 */
export function useNotifications(client: NotificationApiClient) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data }, count] = await Promise.all([
        client.list({ page: 1, pageSize: 20 }),
        client.unreadCount(),
      ]);
      setNotifications(data);
      setUnreadCount(count);
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [refresh]);

  const markRead = useCallback(
    async (id: string) => {
      await client.markRead(id);
      await refresh();
    },
    [client, refresh],
  );

  const markAllRead = useCallback(async () => {
    await client.markAllRead();
    await refresh();
  }, [client, refresh]);

  return { notifications, unreadCount, loading, refresh, markRead, markAllRead };
}
