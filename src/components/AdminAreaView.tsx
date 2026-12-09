import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  MinusCircle,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { exportStudentsToExcel } from '../lib/excelImport';
import {
  getScoreTier,
  STUDENT_VALIDATION,
  type StudentRecord,
  type StudentVisibility,
} from '../types/student';
import { BulkScoreUpdatePanel } from './BulkScoreUpdatePanel';
import { StudentAvatar } from './StudentAvatar';

interface AdminAreaViewProps {
  students: StudentRecord[];
  adminEmail: string;
  eliminatingScore: number | null;
  onEliminatingScoreChange: (score: number | null) => void;
  canSeedSample: boolean;
  isSeedingSample: boolean;
  onSeedSample: () => Promise<void>;
  onRegisterClick: () => void;
  onImportExcelClick: () => void;
  onBulkScoreUpdate: (updates: Array<{ studentId: string; newScore: number }>) => Promise<void>;
  onEditStudent: (student: StudentRecord) => void;
  onToggleVisibility: (student: StudentRecord, nextVisibility: StudentVisibility) => Promise<void>;
  onDeleteStudent: (student: StudentRecord) => Promise<void>;
}

export function AdminAreaView({
  students,
  adminEmail,
  eliminatingScore,
  onEliminatingScoreChange,
  canSeedSample,
  isSeedingSample,
  onSeedSample,
  onRegisterClick,
  onImportExcelClick,
  onBulkScoreUpdate,
  onEditStudent,
  onToggleVisibility,
  onDeleteStudent,
}: AdminAreaViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showBulkScoreUpdate, setShowBulkScoreUpdate] = useState(false);
  const [scoreUpdateNotice, setScoreUpdateNotice] = useState<string | null>(null);
  const [draftEliminating, setDraftEliminating] = useState<string>(
    eliminatingScore === null ? '' : String(eliminatingScore),
  );

  const metrics = useMemo(() => {
    let shared = 0;
    let privateCount = 0;
    let pass = 0;
    let eliminated = 0;
    let neutral = 0;
    const schools = new Set<string>();

    for (const s of students) {
      if (s.visibility === 'private') privateCount += 1;
      else shared += 1;
      if (s.schoolName) schools.add(s.schoolName);

      const tier = getScoreTier(s.score, eliminatingScore).label;
      if (tier === 'Pass') pass += 1;
      else if (tier === 'Eliminated') eliminated += 1;
      else neutral += 1;
    }

    return {
      total: students.length,
      shared,
      privateCount,
      schools: schools.size,
      pass,
      eliminated,
      neutral,
    };
  }, [students, eliminatingScore]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students
      .filter((s) => {
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) || s.schoolName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  }, [students, searchQuery]);

  const handleEliminatingInput = (raw: string) => {
    setDraftEliminating(raw);
    const trimmed = raw.trim();
    if (trimmed === '') {
      onEliminatingScoreChange(null);
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.min(
        STUDENT_VALIDATION.SCORE_MAX,
        Math.max(STUDENT_VALIDATION.SCORE_MIN, Math.round(parsed * 10) / 10),
      );
      onEliminatingScoreChange(clamped);
    }
  };

  const handleVisibilitySwitch = async (student: StudentRecord) => {
    setBusyId(student.id);
    try {
      const next: StudentVisibility = student.visibility === 'directory' ? 'private' : 'directory';
      await onToggleVisibility(student, next);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async (student: StudentRecord) => {
    setBusyId(student.id);
    try {
      await onDeleteStudent(student);
      setConfirmDeleteId(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section aria-labelledby="admin-area-heading" className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 mb-1.5">
            <ShieldCheck className="w-4 h-4" />
            NEXT &amp; FutureLab · Administrator Console
          </div>
          <h1
            id="admin-area-heading"
            className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-900 text-balance"
          >
            The Spark Admin Area
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Manage competitors, Excel rosters, eliminating score cutoff, and visibility for The
            Spark Scholarship Challenge (12th &amp; 19th of Dec. 2026 | 10:00AM Prompt · Cardoso
            Catholic School - St. Mary&apos;s, Orige).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onRegisterClick}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Register Student
          </button>
          <button
            type="button"
            onClick={() => setShowBulkScoreUpdate((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showBulkScoreUpdate
                ? 'text-blue-800 bg-blue-50 border-blue-300'
                : 'text-slate-700 hover:text-slate-900 bg-white border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Upload className="w-3.5 h-3.5 text-blue-700" />
            Bulk Update Scores
          </button>
          <button
            type="button"
            onClick={onImportExcelClick}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Import Excel
          </button>
          <button
            type="button"
            onClick={() => exportStudentsToExcel(students, eliminatingScore)}
            disabled={students.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel
          </button>
          {canSeedSample && (
            <button
              type="button"
              onClick={() => void onSeedSample()}
              disabled={isSeedingSample}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isSeedingSample ? 'Loading Roster...' : 'Load Sample Roster'}
            </button>
          )}
        </div>
      </div>

      {scoreUpdateNotice && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 rounded-xl px-5 py-3 flex items-center justify-between gap-4 text-sm text-emerald-900"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{scoreUpdateNotice}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss notice"
            onClick={() => setScoreUpdateNotice(null)}
            className="p-1 text-emerald-700 hover:text-emerald-900 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {showBulkScoreUpdate && (
        <BulkScoreUpdatePanel
          students={students}
          eliminatingScore={eliminatingScore}
          onApplyUpdates={async (updates) => {
            await onBulkScoreUpdate(updates);
            setScoreUpdateNotice(
              `Updated ${updates.length} student ${updates.length === 1 ? 'score' : 'scores'} from Excel.`,
            );
          }}
          onClose={() => setShowBulkScoreUpdate(false)}
        />
      )}

      {/* Admin KPI Strip */}
      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 block">Total Records</span>
          <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1 block">
            {metrics.total}
          </span>
        </div>
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 block">Shared / Private</span>
          <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1 block">
            {metrics.shared} / {metrics.privateCount}
          </span>
        </div>
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 block">Pass / Eliminated</span>
          <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1 block">
            {metrics.pass} / {metrics.eliminated}
          </span>
        </div>
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 block">Schools Represented</span>
          <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1 block">
            {metrics.schools}
          </span>
        </div>
      </div>

      {/* Cutoff Control & Access Boundary Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="admin-eliminating-score"
              className="text-sm font-semibold text-slate-900"
            >
              Eliminating Score Control
            </label>
            <div className="flex items-center gap-3 text-xs font-medium tabular-nums">
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {metrics.pass} Pass
              </span>
              <span className="inline-flex items-center gap-1 text-red-700">
                <XCircle className="w-3.5 h-3.5" />
                {metrics.eliminated} Eliminated
              </span>
              <span className="inline-flex items-center gap-1 text-slate-600">
                <MinusCircle className="w-3.5 h-3.5" />
                {metrics.neutral} Neutral
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              id="admin-eliminating-score"
              type="number"
              min={STUDENT_VALIDATION.SCORE_MIN}
              max={STUDENT_VALIDATION.SCORE_MAX}
              step={0.5}
              value={draftEliminating}
              onChange={(e) => handleEliminatingInput(e.target.value)}
              placeholder="Not set (Neutral)"
              className="w-44 px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            />
            {eliminatingScore !== null && (
              <button
                type="button"
                onClick={() => {
                  setDraftEliminating('');
                  onEliminatingScoreChange(null);
                }}
                className="px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Reset to Neutral
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Scores below the cutoff show Eliminated, scores at or above the cutoff show Pass, and
            score 0 stays Neutral.
          </p>
        </div>

        <div className="lg:col-span-5 bg-slate-100/80 border border-slate-200 rounded-xl p-5 space-y-2 text-xs text-slate-600 leading-relaxed">
          <p className="text-sm font-semibold text-slate-900">Role Access Boundaries</p>
          <p>
            <span className="font-medium text-slate-800">Admin ({adminEmail}):</span> Full access to
            Admin Area, Student Registration, Excel Import/Export, Visibility Controls, and Record
            Deletion.
          </p>
          <p>
            <span className="font-medium text-slate-800">Standard Users:</span> Access to Directory,
            Score Summary, Schools, Editing Student Details, and Eliminating Score input.
          </p>
        </div>
      </div>

      {/* Roster Governance Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-display font-semibold text-slate-900">
            Roster Governance ({filteredStudents.length})
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Filter admin roster"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by student or school..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            />
          </div>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No student records match your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">School Name</th>
                  <th className="py-3 px-4">Standing</th>
                  <th className="py-3 px-4 text-right">Score</th>
                  <th className="py-3 px-4">Visibility</th>
                  <th className="py-3 px-4 text-right">Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredStudents.map((student) => {
                  const tier = getScoreTier(student.score, eliminatingScore);
                  const isBusy = busyId === student.id;
                  const isConfirming = confirmDeleteId === student.id;

                  return (
                    <tr key={student.id} className={`${tier.rowBgClass} transition-colors`}>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[180px]">
                          <StudentAvatar
                            src={student.profileImageUrl}
                            name={student.name}
                            size="sm"
                          />
                          <span className="font-medium uppercase text-slate-900 truncate">
                            {student.name.toUpperCase()}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 uppercase text-slate-600">
                        {student.schoolName.toUpperCase()}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`font-semibold ${tier.textClass}`}>{tier.label}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {student.score}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleVisibilitySwitch(student)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 px-2.5 py-1 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                          {student.visibility === 'directory' ? (
                            <>
                              <Eye className="w-3.5 h-3.5 text-blue-700" />
                              Shared
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                              Private
                            </>
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleConfirmDelete(student)}
                              className="px-2.5 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer disabled:opacity-50"
                            >
                              {isBusy ? 'Removing...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1 text-xs font-medium text-slate-600 bg-slate-100 rounded cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Edit ${student.name}`}
                              onClick={() => onEditStudent(student)}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-white rounded-md cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Remove ${student.name}`}
                              onClick={() => setConfirmDeleteId(student.id)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
