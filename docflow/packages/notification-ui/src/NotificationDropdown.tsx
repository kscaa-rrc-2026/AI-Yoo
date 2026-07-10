import type { Notification } from '@docflow/shared-types';

export interface NotificationDropdownProps {
  notifications: Notification[];
  onClose: () => void;
  onOpenNotification: (notification: Notification) => void;
  onMarkAllRead: () => void;
}

export function NotificationDropdown({
  notifications,
  onClose,
  onOpenNotification,
  onMarkAllRead,
}: NotificationDropdownProps) {
  return (
    <div
      role="menu"
      style={{
        position: 'absolute',
        right: 0,
        top: '100%',
        marginTop: 8,
        width: 320,
        maxHeight: 420,
        overflowY: 'auto',
        background: 'white',
        color: '#111827',
        border: '1px solid #e5e7eb',
        borderRadius: 8,
        boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
        zIndex: 50,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '10px 12px',
          borderBottom: '1px solid #f3f4f6',
        }}
      >
        <strong style={{ fontSize: 14 }}>Notifications</strong>
        <div>
          <button
            type="button"
            onClick={onMarkAllRead}
            style={{ fontSize: 12, background: 'none', border: 'none', color: '#2563eb', cursor: 'pointer' }}
          >
            Mark all read
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{ fontSize: 12, background: 'none', border: 'none', marginLeft: 8, cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>
      </div>
      {notifications.length === 0 && (
        <div style={{ padding: 16, fontSize: 13, color: '#6b7280' }}>Nothing new.</div>
      )}
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {notifications.map((n) => (
          <li key={n.id}>
            <button
              type="button"
              onClick={() => onOpenNotification(n)}
              style={{
                width: '100%',
                textAlign: 'left',
                padding: '10px 12px',
                border: 'none',
                borderBottom: '1px solid #f3f4f6',
                background: n.isRead ? 'white' : '#eff6ff',
                cursor: 'pointer',
              }}
            >
              <div style={{ fontSize: 13, fontWeight: n.isRead ? 400 : 600 }}>{n.title}</div>
              <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>{n.body}</div>
              <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 4 }}>
                {new Date(n.createdAt).toLocaleString()}
              </div>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
