import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { ArrowRight, CheckCircle2, Download, FileSpreadsheet, Trash2, Upload, X } from 'lucide-react';
import {
  downloadScoreUpdateSheet,
  parseScoreUpdateSpreadsheet,
  type ParsedScoreUpdateRow,
} from '../lib/excelImport';
import { getScoreTier, type StudentRecord } from '../types/student';
import { StudentAvatar } from './StudentAvatar';

interface BulkScoreUpdatePanelProps {
  students: StudentRecord[];
  eliminatingScore: number | null;
  onApplyUpdates: (updates: Array<{ studentId: string; newScore: number }>) => Promise<void>;
  onClose: () => void;
}

export function BulkScoreUpdatePanel({
  students,
  eliminatingScore,
  onApplyUpdates,
  onClose,
}: BulkScoreUpdatePanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedScoreUpdateRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isApplying, setIsApplying] = useState(false);

  const summary = useMemo(() => {
    let updates = 0;
    let unchanged = 0;
    let skipped = 0;
    for (const row of parsedRows) {
      if (row.action === 'update') updates += 1;
      else if (row.action === 'unchanged') unchanged += 1;
      else skipped += 1;
    }
    return { total: parsedRows.length, updates, unchanged, skipped };
  }, [parsedRows]);

  const handleFile = async (file: File) => {
    setParseError(null);
    setIsParsing(true);
    try {
      const rows = await parseScoreUpdateSpreadsheet(file, students);
      setFileName(file.name);
      setParsedRows(rows);
    } catch (err) {
      setFileName(null);
      setParsedRows([]);
      setParseError(
        err instanceof Error
          ? err.message
          : 'Could not read that spreadsheet. Please verify the file format.',
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const handleReset = () => {
    setFileName(null);
    setParsedRows([]);
    setParseError(null);
  };

  const handleConfirmApply = async () => {
    const updates = parsedRows
      .filter((r): r is ParsedScoreUpdateRow & { studentId: string } => {
        return r.action === 'update' && typeof r.studentId === 'string';
      })
      .map((r) => ({ studentId: r.studentId, newScore: r.newScore }));

    if (updates.length === 0) return;

    setParseError(null);
    setIsApplying(true);
    try {
      await onApplyUpdates(updates);
      handleReset();
      onClose();
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Unable to apply score updates. Please try again.',
      );
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="bg-white border border-blue-200 rounded-xl overflow-hidden shadow-xs">
      <div className="px-6 py-4 bg-blue-50/60 border-b border-blue-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-display font-semibold text-slate-900">
            Bulk Update Scores via Excel
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Download the pre-filled score sheet, edit the Score column for any competitors you want
            to update (or upload any Excel/CSV with Name, School Name, and Score), then preview and
            apply.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => downloadScoreUpdateSheet(students)}
            disabled={students.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Download Score Sheet (.xlsx)
          </button>
          <button
            type="button"
            aria-label="Close bulk score update"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-white rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-6 space-y-5">
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleFileInput}
          className="sr-only"
          aria-label="Choose score update spreadsheet"
        />

        {!fileName ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
              isDragging
                ? 'border-blue-700 bg-blue-50/40'
                : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
            }`}
          >
            <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center mx-auto mb-3 text-slate-600">
              <Upload className="w-5 h-5" />
            </div>
            <p className="text-sm font-medium text-slate-900">
              {isParsing ? 'Reading score sheet...' : 'Drop your updated Excel score sheet here'}
            </p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Supports .xlsx, .xls, and .csv · Updates existing competitor scores only (0–100)
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isParsing || students.length === 0}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              Select Score Sheet
            </button>
          </div>
        ) : (
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-emerald-700 shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">{fileName}</p>
                <p className="text-xs text-slate-600 font-mono tabular-nums mt-0.5">
                  {summary.updates} to update · {summary.unchanged} unchanged · {summary.skipped}{' '}
                  unmatched or invalid
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
              >
                Replace File
              </button>
              <button
                type="button"
                aria-label="Clear score sheet"
                onClick={handleReset}
                className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {parseError && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-800"
          >
            {parseError}
          </div>
        )}

        {parsedRows.length > 0 && (
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50/70 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Score Update Preview ({summary.updates} ready to apply)
                </h3>
                <p className="text-xs text-slate-500">
                  Only rows marked Update Score will be written to the database.
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={isApplying}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmApply()}
                  disabled={isApplying || summary.updates === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {isApplying
                    ? 'Updating Scores...'
                    : `Apply ${summary.updates} Score ${summary.updates === 1 ? 'Update' : 'Updates'}`}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-slate-50 z-10">
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Row</th>
                    <th className="py-2.5 px-4">Competitor</th>
                    <th className="py-2.5 px-4">School Name</th>
                    <th className="py-2.5 px-4 text-right">Current</th>
                    <th className="py-2.5 px-4 text-center"></th>
                    <th className="py-2.5 px-4 text-right">New Score</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {parsedRows.map((row) => {
                    const prevTier =
                      row.previousScore !== null
                        ? getScoreTier(row.previousScore, eliminatingScore)
                        : null;
                    const nextTier = !Number.isNaN(row.newScore)
                      ? getScoreTier(row.newScore, eliminatingScore)
                      : null;
                    const delta =
                      row.previousScore !== null && !Number.isNaN(row.newScore)
                        ? Math.round((row.newScore - row.previousScore) * 10) / 10
                        : null;

                    return (
                      <tr key={row.rowNumber} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-slate-400">
                          {row.rowNumber}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2.5 min-w-[160px]">
                            {row.profileImageUrl && (
                              <StudentAvatar
                                src={row.profileImageUrl}
                                name={row.name}
                                size="sm"
                              />
                            )}
                            <span className="font-medium uppercase text-slate-900 truncate">
                              {row.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 uppercase text-xs text-slate-600">
                          {row.schoolName}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                          {row.previousScore !== null ? (
                            <span>
                              {row.previousScore}
                              {prevTier && (
                                <span className={`ml-1.5 text-xs font-sans ${prevTier.textClass}`}>
                                  {prevTier.label}
                                </span>
                              )}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-center text-slate-400">
                          <ArrowRight className="w-3.5 h-3.5 inline" />
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {!Number.isNaN(row.newScore) ? (
                            <span className="font-semibold text-slate-900">
                              {row.newScore}
                              {nextTier && (
                                <span className={`ml-1.5 text-xs font-sans font-normal ${nextTier.textClass}`}>
                                  {nextTier.label}
                                </span>
                              )}
                              {delta !== null && delta !== 0 && (
                                <span
                                  className={`ml-1.5 text-xs ${
                                    delta > 0 ? 'text-emerald-700' : 'text-red-700'
                                  }`}
                                >
                                  ({delta > 0 ? `+${delta}` : delta})
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="text-red-700">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-xs">
                          {row.action === 'update' && (
                            <span className="font-medium text-blue-700">Update Score</span>
                          )}
                          {row.action === 'unchanged' && (
                            <span className="text-slate-500">{row.reason || 'Unchanged'}</span>
                          )}
                          {(row.action === 'not-found' || row.action === 'invalid') && (
                            <span className="text-red-700">{row.reason || 'Skipped'}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
