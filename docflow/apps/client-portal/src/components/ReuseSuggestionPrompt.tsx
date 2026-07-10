import { StalenessStatus } from '@docflow/shared-types';
import type { ClientDocument } from '@docflow/shared-types';

interface ReuseSuggestionPromptProps {
  documentTypeName: string;
  clientDocument: ClientDocument;
  onConfirmReuse: () => void;
  onUploadFresh: () => void;
  onDismiss: () => void;
}

/**
 * Section 5.2 "Already have this on file?" prompt. Copy branches on staleness_status
 * (Section 2.3) — current documents are a one-tap reuse; stale ones deliberately do NOT
 * default to reuse, matching the design rule that an expired document is never silently reused.
 */
export function ReuseSuggestionPrompt({
  documentTypeName,
  clientDocument,
  onConfirmReuse,
  onUploadFresh,
  onDismiss,
}: ReuseSuggestionPromptProps) {
  const dateLabel = clientDocument.asOfDate
    ? new Date(clientDocument.asOfDate).toLocaleDateString()
    : new Date(clientDocument.uploadedAt).toLocaleDateString();

  const isStale = clientDocument.stalenessStatus === StalenessStatus.STALE;
  const isNearingExpiry = clientDocument.stalenessStatus === StalenessStatus.NEARING_EXPIRY;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onDismiss}>
      <div className="w-full sm:max-w-sm bg-white rounded-t-2xl sm:rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
        {isStale ? (
          <>
            <h2 className="text-base font-semibold text-slate-900 mb-1">On file, but outdated</h2>
            <p className="text-sm text-slate-600 mb-4">
              Your {documentTypeName} on file is dated {dateLabel} and may be outdated — please upload a current
              version.
            </p>
            <button
              type="button"
              onClick={onUploadFresh}
              className="w-full rounded-lg bg-slate-900 text-white py-2.5 text-base font-medium mb-2"
            >
              Upload a current version
            </button>
          </>
        ) : (
          <>
            <h2 className="text-base font-semibold text-slate-900 mb-1">Already on file</h2>
            <p className="text-sm text-slate-600 mb-1">
              We have your {documentTypeName} on file, dated {dateLabel}.
            </p>
            {isNearingExpiry && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2 py-1 mb-3">
                This will need refreshing soon.
              </p>
            )}
            <button
              type="button"
              onClick={onConfirmReuse}
              className="w-full rounded-lg bg-slate-900 text-white py-2.5 text-base font-medium mb-2"
            >
              Use this document
            </button>
            <button
              type="button"
              onClick={onUploadFresh}
              className="w-full rounded-lg border border-slate-300 py-2.5 text-base font-medium"
            >
              Upload a different file
            </button>
          </>
        )}

        <button type="button" onClick={onDismiss} className="w-full mt-2 text-sm text-slate-500 py-2">
          Cancel
        </button>
      </div>
    </div>
  );
}
