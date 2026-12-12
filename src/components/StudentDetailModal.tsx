import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Hash,
  Maximize2,
  MinusCircle,
  Pencil,
  X,
  XCircle,
} from 'lucide-react';
import { db } from '../lib/firebase';
import {
  formatSeatNumber,
  getScoreTier,
  hasValidSeatNumber,
  type ExamSheetMimeType,
  type ExamSheetRecord,
  type StudentRecord,
} from '../types/student';
import { StudentAvatar } from './StudentAvatar';

interface StudentDetailModalProps {
  student: StudentRecord | null;
  totalParticipants: number;
  eliminatingScore: number | null;
  isAdmin: boolean;
  onClose: () => void;
  onEditStudent?: (student: StudentRecord) => void;
}

function dataUrlToBlob(dataUrl: string, fallbackMime: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header?.match(/data:([^;]+);base64/);
  const mime = mimeMatch?.[1] || fallbackMime;
  const binary = atob(base64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function downloadExamSheet(sheet: ExamSheetRecord): void {
  const blob = dataUrlToBlob(sheet.dataUrl, sheet.mimeType);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = sheet.fileName || `${sheet.title}.jpg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function openPdfInNewTab(sheet: ExamSheetRecord): void {
  const blob = dataUrlToBlob(sheet.dataUrl, sheet.mimeType);
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener,noreferrer');
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function StudentDetailModal({
  student,
  totalParticipants,
  eliminatingScore,
  isAdmin,
  onClose,
  onEditStudent,
}: StudentDetailModalProps) {
  const [sheets, setSheets] = useState<ExamSheetRecord[]>([]);
  const [loadingSheets, setLoadingSheets] = useState(false);
  const [sheetsError, setSheetsError] = useState<string | null>(null);
  const [lightboxSheet, setLightboxSheet] = useState<ExamSheetRecord | null>(null);

  const studentId = student?.id ?? null;

  useEffect(() => {
    if (!studentId) {
      setSheets([]);
      setLightboxSheet(null);
      setSheetsError(null);
      return;
    }

    setLoadingSheets(true);
    setSheetsError(null);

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
        setLoadingSheets(false);
      },
      (err) => {
        setLoadingSheets(false);
        setSheetsError(
          err instanceof Error
            ? `Unable to load examination sheets: ${err.message}`
            : 'Unable to load examination sheets.',
        );
      },
    );

    return () => unsubscribe();
  }, [studentId]);

  useEffect(() => {
    if (!student) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (lightboxSheet) {
        setLightboxSheet(null);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [student, lightboxSheet, onClose]);

  if (!student) return null;

  const tier = getScoreTier(student.score, eliminatingScore);
  const seatNumber = hasValidSeatNumber(student.seatNumber) ? student.seatNumber : null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-detail-title"
        onClick={onClose}
      >
        <div
          className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50/70">
            <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
              <StudentAvatar src={student.profileImageUrl} name={student.name} size="lg" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="student-detail-title"
                    className="text-lg sm:text-xl font-display font-bold uppercase text-slate-900 truncate"
                  >
                    {student.name.toUpperCase()}
                  </h2>
                  {seatNumber !== null && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-xs font-mono font-semibold text-blue-800 shrink-0">
                      <Hash className="w-3 h-3" />
                      Seat {formatSeatNumber(seatNumber, totalParticipants)}
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm uppercase text-slate-600 truncate mt-0.5">
                  {student.schoolName.toUpperCase()}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isAdmin && onEditStudent && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEditStudent(student);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Edit</span>
                </button>
              )}
              <button
                type="button"
                aria-label="Close student profile"
                onClick={onClose}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
            {/* Key Details Strip */}
            <div className="bg-slate-200 border border-slate-200 rounded-xl overflow-hidden grid grid-cols-3 gap-px">
              <div className="bg-white p-3.5 sm:p-4">
                <span className="text-[11px] sm:text-xs font-medium text-slate-500 block">
                  Assessment Score
                </span>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-xl sm:text-2xl font-mono font-bold tabular-nums text-slate-900">
                    {student.score}
                  </span>
                  <span className="text-xs font-mono text-slate-400">/ 100</span>
                </div>
              </div>
              <div className="bg-white p-3.5 sm:p-4">
                <span className="text-[11px] sm:text-xs font-medium text-slate-500 block">
                  Standing
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-sm sm:text-base font-semibold mt-1.5 ${tier.textClass}`}
                >
                  {tier.label === 'Pass' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                  {tier.label === 'Eliminated' && <XCircle className="w-4 h-4 shrink-0" />}
                  {tier.label === 'Neutral' && <MinusCircle className="w-4 h-4 shrink-0" />}
                  {tier.label}
                </span>
              </div>
              <div className="bg-white p-3.5 sm:p-4">
                <span className="text-[11px] sm:text-xs font-medium text-slate-500 block">
                  Seating Code
                </span>
                <span className="text-lg sm:text-xl font-mono font-bold tabular-nums text-slate-900 mt-1 block">
                  {seatNumber !== null
                    ? `#${formatSeatNumber(seatNumber, totalParticipants)}`
                    : '—'}
                </span>
              </div>
            </div>

            {/* Examination Sheets Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-display font-semibold text-slate-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-700" />
                  Examination Sheets
                  <span className="text-xs font-mono font-normal text-slate-500">
                    ({sheets.length})
                  </span>
                </h3>
              </div>

              {sheetsError && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-800"
                >
                  {sheetsError}
                </div>
              )}

              {loadingSheets ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" aria-busy="true">
                  {[1, 2].map((n) => (
                    <div
                      key={n}
                      className="rounded-xl border border-slate-200 overflow-hidden animate-pulse"
                    >
                      <div className="aspect-[4/3] bg-slate-200" />
                      <div className="p-3 space-y-2">
                        <div className="h-4 bg-slate-200 rounded w-2/3" />
                        <div className="h-3 bg-slate-100 rounded w-1/3" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : sheets.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center">
                  <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2.5" />
                  <p className="text-sm font-medium text-slate-700">
                    No examination sheets uploaded yet
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {isAdmin
                      ? 'Open the Edit screen to upload this competitor’s examination sheets.'
                      : 'Examination sheets uploaded by the organizers will appear here.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {sheets.map((sheet, index) => {
                    const isPdf = sheet.mimeType === 'application/pdf';
                    return (
                      <div
                        key={sheet.id}
                        className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col"
                      >
                        {isPdf ? (
                          <div className="aspect-[4/3] bg-slate-100 border-b border-slate-200 flex flex-col items-center justify-center p-5 text-center gap-2">
                            <div className="w-12 h-12 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center justify-center">
                              <FileText className="w-6 h-6" />
                            </div>
                            <p className="text-xs font-semibold text-slate-800 line-clamp-2">
                              {sheet.fileName}
                            </p>
                            <span className="text-[11px] font-mono text-slate-500">PDF Document</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setLightboxSheet(sheet)}
                            className="group relative aspect-[4/3] bg-slate-100 border-b border-slate-200 overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                          >
                            <img
                              src={sheet.dataUrl}
                              alt={`${student.name} — ${sheet.title}`}
                              className="w-full h-full object-contain bg-slate-50 group-hover:scale-[1.02] transition-transform"
                            />
                            <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900/75 text-white text-[11px] font-medium opacity-95 group-hover:bg-slate-900">
                              <Maximize2 className="w-3 h-3" />
                              Zoom
                            </span>
                          </button>
                        )}

                        <div className="p-3.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {sheet.title || `Sheet ${index + 1}`}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">{sheet.fileName}</p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isPdf ? (
                              <button
                                type="button"
                                onClick={() => openPdfInNewTab(sheet)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors cursor-pointer"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Open
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setLightboxSheet(sheet)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                              >
                                <Maximize2 className="w-3.5 h-3.5" />
                                View
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Download ${sheet.title}`}
                              onClick={() => downloadExamSheet(sheet)}
                              className="p-1.5 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Full-Screen Zoom Lightbox for Exam Sheet Images */}
      {lightboxSheet && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/90 backdrop-blur-xs flex flex-col p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Full size preview of ${lightboxSheet.title}`}
          onClick={() => setLightboxSheet(null)}
        >
          <div
            className="flex items-center justify-between gap-3 pb-3 text-white max-w-6xl w-full mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-semibold truncate">{lightboxSheet.title}</p>
              <p className="text-xs text-slate-300 truncate">
                {student.name.toUpperCase()} · {lightboxSheet.fileName}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => downloadExamSheet(lightboxSheet)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-white/15 hover:bg-white/25 rounded-lg transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
              <button
                type="button"
                aria-label="Close full size preview"
                onClick={() => setLightboxSheet(null)}
                className="p-1.5 text-white/80 hover:text-white hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 min-h-0 flex items-center justify-center overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxSheet.dataUrl}
              alt={`${student.name} — ${lightboxSheet.title}`}
              className="max-w-full max-h-full object-contain rounded-lg shadow-2xl bg-white"
            />
          </div>
        </div>
      )}
    </>
  );
}
