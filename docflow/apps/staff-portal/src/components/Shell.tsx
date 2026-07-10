import { ReactNode, useMemo } from 'react';
import { NavLink } from 'react-router-dom';
import { BellIcon } from '@docflow/notification-ui';
import { useAuth } from '../lib/auth';
import { buildNotificationClient } from '../lib/api';

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `px-3 py-2 text-sm font-medium rounded-md ${isActive ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`;

/**
 * Top-nav shell — bell icon + Reports are Part D's slice (Section 5.1). "My Engagements" is
 * owned by Engineers B/C and rendered as a placeholder here until their modules land.
 */
export function Shell({ children }: { children: ReactNode }) {
  const { token, user, logout } = useAuth();
  const notificationClient = useMemo(() => (token ? buildNotificationClient(token) : null), [token]);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <span className="font-semibold text-slate-900">docflow</span>
          <nav className="flex items-center gap-1">
            <NavLink to="/" end className={navLinkClass}>
              My Engagements
            </NavLink>
            <NavLink to="/reports" className={navLinkClass}>
              Reports
            </NavLink>
          </nav>
        </div>
        <div className="flex items-center gap-3">
          {notificationClient && <BellIcon client={notificationClient} onOpenNotification={() => {}} />}
          <div className="text-sm text-slate-600">{user?.displayName}</div>
          <button type="button" onClick={logout} className="text-xs text-slate-400">
            Sign out
          </button>
        </div>
      </header>
      <main className="p-4">{children}</main>
    </div>
  );
}
