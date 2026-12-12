import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Maximize2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { processUploadedExamSheet } from '../lib/imageUpload';
import type {
  ExamSheetMimeType,
  ExamSheetRecord,
  ExamSheetUploadInput,
} from '../types/student';

interface ExamSheetsUploaderProps {
  studentId: string;
  studentName: string;
  onUploadExamSheets: (studentId: string, sheets: ExamSheetUploadInput[]) => Promise<void>;
  onDeleteExamSheet: (studentId: string, sheetId: string) => Promise<void>;
}

function openPdfDataUrl(dataUrl: string): void {
  const [, base64] = dataUrl.split(',');
  const binary = atob(base64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener,noreferrer');
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function ExamSheetsUploader({
  studentId,
  studentName,
  onUploadExamSheets,
  onDeleteExamSheet,
}: ExamSheetsUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [sheets, setSheets] = useState<ExamSheetRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [sheetLabel, setSheetLabel] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [previewSheet, setPreviewSheet] = useState<ExamSheetRecord | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    setConfirmDeleteId(null);

    const sheetsRef = collection(db, 'students', studentId, 'examSheets');
    const unsubscribe = onSnapshot(
      sheetsRef,
      (snapshot) => {
        const list: ExamSheetRecord[] = snapshot.docs
          .map((snap) => {
            const data = snap.data();
            return {
              id: snap.id,
              title: String(data.title ?? 'Examination Sheet'),
              fileName: String(data.fileName ?? 'exam-sheet.jpg'),
              mimeType: (data.mimeType as ExamSheetMimeType) || 'image/jpeg',
              dataUrl: String(data.dataUrl ?? ''),
              uploadedBy: String(data.uploadedBy ?? ''),
              createdAt: data.createdAt ?? null,
            };
          })
          .sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0));
        setSheets(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        setError(
          err instanceof Error
            ? `Unable to load examination sheets: ${err.message}`
            : 'Unable to load examination sheets.',
        );
      },
    );

    return () => unsubscribe();
  }, [studentId]);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    setError(null);
    setUploadStatus(null);
    setIsUploading(true);

    try {
      const processed: ExamSheetUploadInput[] = [];
      const customBase = sheetLabel.trim();

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const titleForFile = customBase
          ? files.length > 1
            ? `${customBase} (Page ${i + 1})`
            : customBase
          : undefined;
        const item = await processUploadedExamSheet(file, titleForFile);
        processed.push(item);
      }

      await onUploadExamSheets(studentId, processed);
      setSheetLabel('');
      setUploadStatus(
        `Uploaded ${processed.length} examination ${processed.length === 1 ? 'sheet' : 'sheets'} to Cloud Firestore.`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to upload examination sheet. Please try again.',
      );
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    void handleFiles(e.target.files);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    void handleFiles(e.dataTransfer.files);
  };

  const handleConfirmDelete = async (sheetId: string) => {
    setDeletingId(sheetId);
    setError(null);
    try {
      await onDeleteExamSheet(studentId, sheetId);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to remove examination sheet.',
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-display font-semibold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-700" />
            Examination Sheets
            <span className="text-xs font-mono font-normal text-slate-500">({sheets.length})</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Upload photos (JPG, PNG, WebP) or PDFs of {studentName || 'this student'}&apos;s
            examination scripts. Visitors can click the student in the directory to view them.
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 text-xs text-red-800 flex items-center justify-between gap-2"
        >
          <span>{error}</span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setError(null)}
            className="p-0.5 text-red-700 hover:text-red-900 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {uploadStatus && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5 text-xs text-emerald-900 flex items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            {uploadStatus}
          </span>
          <button
            type="button"
            aria-label="Dismiss notice"
            onClick={() => setUploadStatus(null)}
            className="p-0.5 text-emerald-700 hover:text-emerald-900 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Upload Dropzone & Optional Label */}
      <div className="space-y-3">
        <div>
          <label htmlFor="exam-sheet-label" className="block text-xs font-medium text-slate-700 mb-1">
            Sheet Title (Optional)
          </label>
          <input
            id="exam-sheet-label"
            type="text"
            maxLength={100}
            value={sheetLabel}
            onChange={(e) => setSheetLabel(e.target.value)}
            placeholder="e.g. Round 1 Answer Sheet (defaults to file name)"
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
          />
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-xl border border-dashed p-4 sm:p-5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isDragging ? 'border-blue-600 bg-blue-50/70' : 'border-slate-300 bg-slate-50/60'
          }`}
        >
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900">
              {isUploading
                ? 'Optimizing & uploading examination sheet...'
                : 'Upload examination sheet photos or PDF'}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Drag and drop one or multiple pages (JPG, PNG, WebP — auto-optimized; or PDF up to
              650 KB).
            </p>
          </div>

          <div className="shrink-0">
            <input
              ref={fileInputRef}
              id="exam-sheet-upload"
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={handleFileChange}
              className="sr-only"
            />
            <label
              htmlFor="exam-sheet-upload"
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                isUploading ? 'opacity-60 pointer-events-none' : ''
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              {isUploading ? 'Uploading...' : 'Upload Exam Sheet'}
            </label>
          </div>
        </div>
      </div>

      {/* Uploaded Sheets List */}
      {loading ? (
        <p className="text-xs text-slate-500">Loading uploaded examination sheets...</p>
      ) : sheets.length === 0 ? (
        <p className="text-xs text-slate-500">
          No examination sheets uploaded for this student yet.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {sheets.map((sheet) => {
            const isPdf = sheet.mimeType === 'application/pdf';
            const isConfirming = confirmDeleteId === sheet.id;
            const isDeleting = deletingId === sheet.id;

            return (
              <div
                key={sheet.id}
                className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col"
              >
                {isPdf ? (
                  <div className="aspect-[4/3] bg-slate-100 border-b border-slate-200 flex flex-col items-center justify-center p-4 text-center gap-1.5">
                    <FileText className="w-7 h-7 text-red-600" />
                    <span className="text-xs font-medium text-slate-700 line-clamp-2">
                      {sheet.fileName}
                    </span>
                    <button
                      type="button"
                      onClick={() => openPdfDataUrl(sheet.dataUrl)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 mt-1 cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open PDF
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPreviewSheet(sheet)}
                    className="group relative aspect-[4/3] bg-slate-100 border-b border-slate-200 overflow-hidden cursor-pointer"
                  >
                    <img
                      src={sheet.dataUrl}
                      alt={sheet.title}
                      className="w-full h-full object-contain bg-slate-50"
                    />
                    <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-900/75 text-white text-[11px] font-medium">
                      <Maximize2 className="w-3 h-3" />
                      View
                    </span>
                  </button>
                )}

                <div className="p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{sheet.title}</p>
                    <p className="text-[11px] text-slate-500 truncate">{sheet.fileName}</p>
                  </div>

                  {isConfirming ? (
                    <div className="inline-flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => void handleConfirmDelete(sheet.id)}
                        className="px-2 py-1 text-[11px] font-medium text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer disabled:opacity-50"
                      >
                        {isDeleting ? '...' : 'Remove'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 rounded cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Remove ${sheet.title}`}
                      onClick={() => setConfirmDeleteId(sheet.id)}
                      className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Lightbox Preview */}
      {previewSheet && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/90 backdrop-blur-xs flex flex-col p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewSheet(null)}
        >
          <div
            className="flex items-center justify-between gap-3 pb-3 text-white max-w-5xl w-full mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm font-semibold truncate">{previewSheet.title}</p>
            <button
              type="button"
              aria-label="Close preview"
              onClick={() => setPreviewSheet(null)}
              className="p-1.5 text-white/80 hover:text-white hover:bg-white/15 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div
            className="flex-1 min-h-0 flex items-center justify-center overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={previewSheet.dataUrl}
              alt={previewSheet.title}
              className="max-w-full max-h-full object-contain rounded-lg bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
}
