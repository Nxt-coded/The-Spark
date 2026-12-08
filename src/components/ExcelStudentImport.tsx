import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Download, FileSpreadsheet, Trash2, Upload } from 'lucide-react';
import {
  downloadStudentExcelTemplate,
  parseStudentSpreadsheet,
  type ParsedImportRow,
} from '../lib/excelImport';
import { getScoreTier, type StudentRecord } from '../types/student';
import { StudentAvatar } from './StudentAvatar';

interface ExcelStudentImportProps {
  existingStudents: StudentRecord[];
  currentUserId: string;
  isAdmin: boolean;
  eliminatingScore: number | null;
  onImport: (rows: ParsedImportRow[]) => Promise<void>;
  onCancel: () => void;
}

export function ExcelStudentImport({
  existingStudents,
  currentUserId,
  isAdmin,
  eliminatingScore,
  onImport,
  onCancel,
}: ExcelStudentImportProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedImportRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  const summary = useMemo(() => {
    const adds = parsedRows.filter((r) => r.action === 'add').length;
    const updates = parsedRows.filter((r) => r.action === 'update').length;
    const invalid = parsedRows.filter((r) => r.action === 'invalid').length;
    return { total: parsedRows.length, adds, updates, invalid, valid: adds + updates };
  }, [parsedRows]);

  const handleFile = async (file: File) => {
    setParseError(null);
    setIsParsing(true);
    try {
      const rows = await parseStudentSpreadsheet(
        file,
        existingStudents,
        currentUserId,
        isAdmin,
      );
      setFileName(file.name);
      setParsedRows(rows);
    } catch (err) {
      setFileName(null);
      setParsedRows([]);
      setParseError(
        err instanceof Error
          ? err.message
          : 'Could not read that spreadsheet. Please check the file format.',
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

  const handleConfirmImport = async () => {
    const validRows = parsedRows.filter((r) => r.action !== 'invalid');
    if (validRows.length === 0) return;
    setParseError(null);
    setIsImporting(true);
    try {
      await onImport(validRows);
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Failed to import students. Please try again.',
      );
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload & Template Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-display font-semibold text-slate-900">
              Upload Student Spreadsheet
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Import an Excel (.xlsx, .xls) or CSV file with columns for Name, School Name, and
              Score. Matching students are updated automatically; new students are added.
            </p>
          </div>
          <button
            type="button"
            onClick={downloadStudentExcelTemplate}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download Template (.xlsx)
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleFileInput}
          className="sr-only"
          aria-label="Choose Excel or CSV file"
        />

        {!fileName ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-10 text-center transition-colors ${
              isDragging
                ? 'border-blue-700 bg-blue-50/40'
                : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
            }`}
          >
            <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center mx-auto mb-4 text-slate-600">
              <Upload className="w-5 h-5" />
            </div>
            <p className="text-sm font-medium text-slate-900">
              {isParsing ? 'Reading spreadsheet...' : 'Drop your Excel file here, or browse'}
            </p>
            <p className="text-xs text-slate-500 mt-1 mb-5">
              Supports .xlsx, .xls, and .csv · Required columns: Name, School Name, Score ·
              Optional: Avatar
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isParsing}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              Select Spreadsheet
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
                  {summary.adds} new · {summary.updates} updates · {summary.invalid} invalid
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
                aria-label="Clear uploaded file"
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
      </div>

      {/* Preview Table */}
      {parsedRows.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-display font-semibold text-slate-900">
                Import Preview ({summary.valid} ready)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {summary.invalid > 0
                  ? 'Invalid rows will be skipped automatically.'
                  : 'All rows passed validation and are ready to apply to the directory.'}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onCancel}
                disabled={isImporting}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={isImporting || summary.valid === 0}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {isImporting
                  ? 'Importing...'
                  : `Apply ${summary.valid} ${summary.valid === 1 ? 'Student' : 'Students'}`}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Row</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">School Name</th>
                  <th className="py-3 px-4 text-right">Score</th>
                  <th className="py-3 px-4">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {parsedRows.map((row) => {
                  const tier = Number.isNaN(row.input.score)
                    ? null
                    : getScoreTier(row.input.score, eliminatingScore);

                  return (
                    <tr key={row.rowNumber} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-400">
                        {row.rowNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[160px]">
                          <StudentAvatar
                            src={row.input.profileImageUrl}
                            name={row.input.name || 'Student'}
                            size="sm"
                          />
                          <span className="font-medium text-slate-900 truncate">
                            {row.input.name || 'Missing name'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {row.input.schoolName || 'Missing school'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {Number.isNaN(row.input.score) ? (
                          <span className="text-red-700">—</span>
                        ) : (
                          <span className="font-semibold text-slate-900">
                            {row.input.score}
                            {tier && (
                              <span className={`ml-2 text-xs font-sans font-normal ${tier.textClass}`}>
                                {tier.label}
                              </span>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {row.action === 'add' && (
                          <span className="font-medium text-emerald-700">New Entry</span>
                        )}
                        {row.action === 'update' && (
                          <span className="font-medium text-blue-700">Update Existing</span>
                        )}
                        {row.action === 'invalid' && (
                          <span className="text-red-700">
                            Invalid: {row.errors[0]}
                          </span>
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
  );
}
