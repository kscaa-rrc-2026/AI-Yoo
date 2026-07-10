import { ChangeEvent } from 'react';

interface UploadSheetProps {
  documentTypeName: string;
  onClose: () => void;
  onFileSelected: (file: File) => void;
  uploading: boolean;
}

/**
 * Section 5.2: "tap a pending item → camera or file picker → upload — optimised for a phone
 * browser." `capture="environment"` opens the rear camera directly on mobile browsers that
 * support it; desktop browsers fall back to a normal file picker.
 * Note: actual byte upload / malware scan / GCS storage is owned by Part C (Section 4.1) —
 * this sheet hands the selected File to the caller, which currently only marks the request
 * submitted via the mock; swap in a real signed-URL PUT once Part C exists.
 */
export function UploadSheet({ documentTypeName, onClose, onFileSelected, uploading }: UploadSheetProps) {
  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onFileSelected(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div
        className="w-full sm:max-w-sm bg-white rounded-t-2xl sm:rounded-2xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-base font-semibold text-slate-900 mb-1">Upload {documentTypeName}</h2>
        <p className="text-sm text-slate-500 mb-4">PDF, JPG, PNG, XLSX or DOCX, up to 15 MB.</p>

        <label className="block w-full text-center rounded-lg bg-slate-900 text-white py-3 text-base font-medium mb-2 cursor-pointer">
          {uploading ? 'Uploading…' : '📷 Take photo'}
          <input
            type="file"
            accept="image/*,application/pdf"
            capture="environment"
            className="hidden"
            disabled={uploading}
            onChange={handleChange}
          />
        </label>

        <label className="block w-full text-center rounded-lg border border-slate-300 py-3 text-base font-medium cursor-pointer">
          {uploading ? 'Uploading…' : '📁 Choose file'}
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.xlsx,.xls,.docx"
            className="hidden"
            disabled={uploading}
            onChange={handleChange}
          />
        </label>

        <button type="button" onClick={onClose} className="w-full mt-3 text-sm text-slate-500 py-2">
          Cancel
        </button>
      </div>
    </div>
  );
}
