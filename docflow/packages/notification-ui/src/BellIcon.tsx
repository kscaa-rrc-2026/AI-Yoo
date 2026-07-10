import { useState } from 'react';
import type { Notification } from '@docflow/shared-types';
import { NotificationDropdown } from './NotificationDropdown';
import type { NotificationApiClient } from './useNotifications';
import { useNotifications } from './useNotifications';

export interface BellIconProps {
  client: NotificationApiClient;
  onOpenNotification: (notification: Notification) => void;
}

/** Top-nav bell, badge-counted. Used identically in staff-portal and client-portal (Section 5.1/5.2). */
export function BellIcon({ client, onOpenNotification }: BellIconProps) {
  const [open, setOpen] = useState(false);
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications(client);

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
        onClick={() => setOpen((v) => !v)}
        style={{
          position: 'relative',
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          padding: 8,
          fontSize: 20,
          lineHeight: 1,
        }}
      >
        🔔
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              background: '#dc2626',
              color: 'white',
              borderRadius: 999,
              fontSize: 10,
              minWidth: 16,
              height: 16,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 3px',
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <NotificationDropdown
          notifications={notifications}
          onClose={() => setOpen(false)}
          onOpenNotification={(n) => {
            markRead(n.id);
            onOpenNotification(n);
            setOpen(false);
          }}
          onMarkAllRead={markAllRead}
        />
      )}
    </div>
  );
}
