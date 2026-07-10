import { FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { listMockUsers } from '../lib/api';

/**
 * Section 3.1: staff login is email+password with mandatory 2FA (TOTP) in the real build.
 * The mock auth stand-in (Part A not built yet) skips 2FA entirely — swap point noted in
 * MockAuthGuard; this screen's shape doesn't need to change when the real TOTP step lands.
 */
export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [devUsers, setDevUsers] = useState<{ email: string; displayName: string; userType: string }[]>([]);

  useEffect(() => {
    listMockUsers()
      .then((users) => setDevUsers(users.filter((u) => u.userType === 'staff')))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login(email);
      navigate('/');
    } catch {
      setError('Could not sign in — check your credentials and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm">
        <h1 className="text-xl font-semibold text-slate-900 mb-1">docflow — Staff</h1>
        <p className="text-sm text-slate-500 mb-6">Sign in to your dashboard.</p>

        <form onSubmit={handleSubmit} className="space-y-4 bg-white p-5 rounded-xl shadow-sm border border-slate-200">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
              autoComplete="username"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
              autoComplete="current-password"
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-slate-900 text-white py-2.5 text-base font-medium disabled:opacity-50"
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        {devUsers.length > 0 && (
          <div className="mt-4 text-xs text-slate-400">
            <p className="mb-1">Dev seed accounts (Part A 2FA not integrated yet):</p>
            <ul className="space-y-0.5">
              {devUsers.map((u) => (
                <li key={u.email}>
                  <button type="button" className="underline" onClick={() => setEmail(u.email)}>
                    {u.email}
                  </button>{' '}
                  — {u.displayName}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
