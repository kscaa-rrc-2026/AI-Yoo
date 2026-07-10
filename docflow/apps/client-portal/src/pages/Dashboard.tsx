import { useCallback, useEffect, useMemo, useState } from 'react';
import { DocumentRequestStatus } from '@docflow/shared-types';
import type { ClientDocument, DocumentRequest, Engagement, Notification } from '@docflow/shared-types';
import { BellIcon } from '@docflow/notification-ui';
import { useAuth } from '../lib/auth';
import { buildNotificationClient, documentsApi, engagementsApi } from '../lib/api';
import { DeadlineBanner } from '../components/DeadlineBanner';
import { ChecklistCard } from '../components/ChecklistCard';
import { UploadSheet } from '../components/UploadSheet';
import { ReuseSuggestionPrompt } from '../components/ReuseSuggestionPrompt';

export default function Dashboard() {
  const { token, user, logout } = useAuth();
  const [engagements, setEngagements] = useState<Engagement[]>([]);
  const [requests, setRequests] = useState<DocumentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeRequest, setActiveRequest] = useState<DocumentRequest | null>(null);
  const [reuseSuggestion, setReuseSuggestion] = useState<ClientDocument | null | 'checking'>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    const [engagementsRes, requestsRes] = await Promise.all([
      engagementsApi.list(token),
      documentsApi.listMine(token),
    ]);
    setEngagements(engagementsRes.data);
    setRequests(requestsRes.data);
    setLoading(false);
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const notificationClient = useMemo(() => (token ? buildNotificationClient(token) : null), [token]);

  const banner = useMemo(() => {
    const now = new Date();
    const withDue = engagements
      .map((e) => {
        const pending = requests.filter(
          (r) => r.engagementId === e.id && r.status !== DocumentRequestStatus.VERIFIED && r.status !== DocumentRequestStatus.WAIVED,
        );
        return { engagement: e, pendingCount: pending.length, daysUntilDue: Math.ceil((new Date(e.dueDate).getTime() - now.getTime()) / 86_400_000) };
      })
      .filter((x) => x.pendingCount > 0)
      .sort((a, b) => a.daysUntilDue - b.daysUntilDue);
    return withDue[0] ?? null;
  }, [engagements, requests]);

  const handleTapRequest = async (request: DocumentRequest) => {
    setActiveRequest(request);
    if (!token) return;
    setReuseSuggestion('checking');
    const suggestion = await documentsApi.reuseSuggestion(token, request.documentTypeId);
    setReuseSuggestion(suggestion);
  };

  const closeActionSheets = () => {
    setActiveRequest(null);
    setReuseSuggestion(null);
  };

  const submitUpload = async () => {
    if (!token || !activeRequest) return;
    setUploading(true);
    try {
      await documentsApi.clientUpload(token, activeRequest.id);
      await load();
    } finally {
      setUploading(false);
      closeActionSheets();
    }
  };

  const handleOpenNotification = (notification: Notification) => {
    if (!notification.relatedEngagementId) return;
    document.getElementById(`engagement-${notification.relatedEngagementId}`)?.scrollIntoView({ behavior: 'smooth' });
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center text-slate-400">Loading…</div>;

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <header className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
        <div>
          <div className="text-sm text-slate-500">Hello,</div>
          <div className="text-base font-semibold text-slate-900">{user?.displayName}</div>
        </div>
        <div className="flex items-center gap-1">
          {notificationClient && <BellIcon client={notificationClient} onOpenNotification={handleOpenNotification} />}
          <button type="button" onClick={logout} className="text-xs text-slate-400 px-2">
            Sign out
          </button>
        </div>
      </header>

      <main className="px-4 py-4 space-y-5">
        {banner && (
          <DeadlineBanner
            pendingCount={banner.pendingCount}
            daysUntilDue={banner.daysUntilDue}
            engagementLabel={banner.engagement.engagementTypeName}
          />
        )}

        {engagements.length === 0 && (
          <p className="text-sm text-slate-500">No active engagements yet — your firm will notify you here once one starts.</p>
        )}

        {engagements.map((engagement) => {
          const engagementRequests = requests.filter((r) => r.engagementId === engagement.id);
          const overdue = new Date(engagement.dueDate) < new Date();
          return (
            <section key={engagement.id} id={`engagement-${engagement.id}`}>
              <div className="mb-2">
                <h2 className="text-sm font-semibold text-slate-900">{engagement.title}</h2>
                <p className="text-xs text-slate-500">Due {new Date(engagement.dueDate).toLocaleDateString()}</p>
              </div>
              <div className="space-y-2">
                {engagementRequests.map((request) => (
                  <ChecklistCard
                    key={request.id}
                    request={request}
                    overdue={overdue}
                    onTap={() => handleTapRequest(request)}
                  />
                ))}
              </div>
            </section>
          );
        })}
      </main>

      {activeRequest && reuseSuggestion === 'checking' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl px-4 py-3 text-sm text-slate-500">Checking what's already on file…</div>
        </div>
      )}

      {activeRequest && reuseSuggestion && reuseSuggestion !== 'checking' && (
        <ReuseSuggestionPrompt
          documentTypeName={activeRequest.documentTypeName}
          clientDocument={reuseSuggestion}
          onConfirmReuse={submitUpload}
          onUploadFresh={() => setReuseSuggestion(null)}
          onDismiss={closeActionSheets}
        />
      )}

      {activeRequest && (reuseSuggestion === null) && (
        <UploadSheet
          documentTypeName={activeRequest.documentTypeName}
          uploading={uploading}
          onClose={closeActionSheets}
          onFileSelected={() => submitUpload()}
        />
      )}
    </div>
  );
}
