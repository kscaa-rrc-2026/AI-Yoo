import { DocumentRequest, DocumentRequestStatus } from '@docflow/shared-types';

interface ChecklistCardProps {
  request: DocumentRequest;
  overdue: boolean;
  onTap: () => void;
}

/**
 * Section 5.2: "green tick (verified), amber clock (submitted, awaiting review), red flag
 * (pending/overdue) — no jargon, no internal statuses like 'waived' exposed."
 */
export function ChecklistCard({ request, overdue, onTap }: ChecklistCardProps) {
  const isActionable =
    request.status === DocumentRequestStatus.PENDING || request.status === DocumentRequestStatus.REJECTED;

  const icon = (() => {
    switch (request.status) {
      case DocumentRequestStatus.VERIFIED:
        return { glyph: '✅', label: 'Verified' };
      case DocumentRequestStatus.SUBMITTED:
        return { glyph: '🕒', label: 'Submitted — awaiting review' };
      case DocumentRequestStatus.REJECTED:
        return { glyph: '🚩', label: 'Needs re-upload' };
      case DocumentRequestStatus.WAIVED:
        return { glyph: '✅', label: 'Not required' };
      default:
        return overdue ? { glyph: '🚩', label: 'Overdue' } : { glyph: '🚩', label: 'Pending' };
    }
  })();

  return (
    <button
      type="button"
      onClick={isActionable ? onTap : undefined}
      disabled={!isActionable}
      className={`w-full flex items-center gap-3 rounded-xl border px-4 py-3 text-left ${
        isActionable ? 'border-slate-200 bg-white active:bg-slate-50' : 'border-slate-100 bg-slate-50'
      }`}
    >
      <span className="text-xl leading-none">{icon.glyph}</span>
      <span className="flex-1">
        <span className="block text-sm font-medium text-slate-900">{request.documentTypeName}</span>
        <span className="block text-xs text-slate-500">{icon.label}</span>
        {request.status === DocumentRequestStatus.REJECTED && request.rejectionReason && (
          <span className="block text-xs text-red-600 mt-0.5">{request.rejectionReason}</span>
        )}
      </span>
      {isActionable && <span className="text-slate-400 text-sm">Upload ›</span>}
    </button>
  );
}
