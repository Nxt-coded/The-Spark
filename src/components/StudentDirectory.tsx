import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  LayoutGrid,
  List,
  MinusCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import {
  getScoreTier,
  type StandingStatus,
  type StudentRecord,
} from '../types/student';
import { StudentAvatar } from './StudentAvatar';

export type DirectorySort =
  | 'score-desc'
  | 'score-asc'
  | 'standing-pass'
  | 'standing-eliminated'
  | 'name-asc'
  | 'recent';
export type StandingFilter = 'all' | StandingStatus;
export type DirectoryScope = 'directory' | 'mine';

interface StudentDirectoryProps {
  students: StudentRecord[];
  loading: boolean;
  error: string | null;
  currentUserId: string;
  isAuthenticated: boolean;
  isAdmin: boolean;
  scope: DirectoryScope;
  onScopeChange: (scope: DirectoryScope) => void;
  selectedSchool: string;
  onSelectSchool: (school: string) => void;
  canSeedSample: boolean;
  isSeedingSample: boolean;
  onSeedSample: () => Promise<void>;
  onRegisterClick: () => void;
  onImportExcelClick: () => void;
  onEditStudent: (student: StudentRecord) => void;
  onDeleteStudent: (student: StudentRecord) => Promise<void>;
  onRetry: () => void;
  eliminatingScore: number | null;
}

export function StudentDirectory({
  students,
  loading,
  error,
  currentUserId,
  isAuthenticated,
  isAdmin,
  scope,
  onScopeChange,
  selectedSchool,
  onSelectSchool,
  canSeedSample,
  isSeedingSample,
  onSeedSample,
  onRegisterClick,
  onImportExcelClick,
  onEditStudent,
  onDeleteStudent,
  onRetry,
  eliminatingScore,
}: StudentDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<DirectorySort>('score-desc');
  const [standingFilter, setStandingFilter] = useState<StandingFilter>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const schools = useMemo(() => {
    const unique = new Set(students.map((s) => s.schoolName).filter(Boolean));
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = students.filter((student) => {
      if (selectedSchool !== 'all' && student.schoolName !== selectedSchool) {
        return false;
      }
      if (standingFilter !== 'all') {
        const label = getScoreTier(student.score, eliminatingScore).label;
        if (label !== standingFilter) return false;
      }
      if (!q) return true;
      return (
        student.name.toLowerCase().includes(q) ||
        student.schoolName.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'standing-pass') {
        const order: Record<StandingStatus, number> = { Pass: 0, Neutral: 1, Eliminated: 2 };
        const aRank = order[getScoreTier(a.score, eliminatingScore).label];
        const bRank = order[getScoreTier(b.score, eliminatingScore).label];
        return aRank - bRank || b.score - a.score || a.name.localeCompare(b.name);
      }
      if (sortBy === 'standing-eliminated') {
        const order: Record<StandingStatus, number> = { Eliminated: 0, Neutral: 1, Pass: 2 };
        const aRank = order[getScoreTier(a.score, eliminatingScore).label];
        const bRank = order[getScoreTier(b.score, eliminatingScore).label];
        return aRank - bRank || a.score - b.score || a.name.localeCompare(b.name);
      }
      if (sortBy === 'score-desc') return b.score - a.score || a.name.localeCompare(b.name);
      if (sortBy === 'score-asc') return a.score - b.score || a.name.localeCompare(b.name);
      if (sortBy === 'name-asc') return a.name.localeCompare(b.name);
      const aTime = a.createdAt?.toMillis() ?? 0;
      const bTime = b.createdAt?.toMillis() ?? 0;
      return bTime - aTime;
    });
  }, [students, searchQuery, selectedSchool, standingFilter, sortBy, eliminatingScore]);

  const stats = useMemo(() => {
    if (filteredStudents.length === 0) {
      return { total: 0, mean: '0.0', top: '0', schoolsCount: 0 };
    }
    const sum = filteredStudents.reduce((acc, s) => acc + s.score, 0);
    const max = Math.max(...filteredStudents.map((s) => s.score));
    const uniqueSchools = new Set(filteredStudents.map((s) => s.schoolName));
    return {
      total: filteredStudents.length,
      mean: (sum / filteredStudents.length).toFixed(1),
      top: String(max),
      schoolsCount: uniqueSchools.size,
    };
  }, [filteredStudents]);

  const standingCounts = useMemo(() => {
    let pass = 0;
    let eliminated = 0;
    let neutral = 0;
    const q = searchQuery.trim().toLowerCase();
    for (const s of students) {
      if (selectedSchool !== 'all' && s.schoolName !== selectedSchool) continue;
      if (q && !s.name.toLowerCase().includes(q) && !s.schoolName.toLowerCase().includes(q)) {
        continue;
      }
      const label = getScoreTier(s.score, eliminatingScore).label;
      if (label === 'Pass') pass += 1;
      else if (label === 'Eliminated') eliminated += 1;
      else neutral += 1;
    }
    return { pass, eliminated, neutral };
  }, [students, searchQuery, selectedSchool, eliminatingScore]);

  const handleConfirmDelete = async (student: StudentRecord) => {
    setDeletingId(student.id);
    try {
      await onDeleteStudent(student);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section aria-labelledby="directory-heading" className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-blue-700 tracking-wide uppercase">
            A STEM Competition Powered by NEXT &amp; FutureLab
          </p>
          <h1
            id="directory-heading"
            className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-900 text-balance mt-1"
          >
            The Spark Scholarship Challenge
          </h1>
          <p className="text-sm text-slate-600 mt-1.5">
            12th &amp; 19th of Dec. 2026 | 10:00AM Prompt · Cardoso Catholic School - St. Mary&apos;s,
            Orige
          </p>
          
          <p className="text-xs italic text-slate-500 mt-1">
            &ldquo;Today&apos;s competitor is tomorrow&apos;s innovator. Take your seat at the
            table.&rdquo;
          </p>
        </div>

        {isAuthenticated && isAdmin && (
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => onScopeChange('directory')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scope === 'directory'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Directory
              </button>
              <button
                type="button"
                onClick={() => onScopeChange('mine')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scope === 'mine'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                My Entries
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4-Column KPI Strip */}
      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 block">Registered Competitors</span>
          <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1 block">
            {stats.total}
          </span>
        </div>
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 block">Mean Score</span>
          <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1 block">
            {stats.mean}
          </span>
        </div>
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 block">Top Score</span>
          <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1 block">
            {stats.top}
          </span>
        </div>
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 block">Participating Schools</span>
          <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1 block">
            {stats.schoolsCount}
          </span>
        </div>
      </div>

      {/* Standing Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <span className="text-xs text-slate-600">
          {eliminatingScore === null
            ? 'All students currently stand at Neutral (no eliminating score set).'
            : `Eliminating Score: ${eliminatingScore} · Below ${eliminatingScore} is Eliminated · ${eliminatingScore} and above is Pass · Score 0 is Neutral`}
        </span>

        <div className="flex items-center gap-4 text-xs font-medium tabular-nums shrink-0">
          <span className="inline-flex items-center gap-1.5 text-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {standingCounts.pass} Pass
          </span>
          <span className="inline-flex items-center gap-1.5 text-red-700">
            <XCircle className="w-3.5 h-3.5" />
            {standingCounts.eliminated} Eliminated
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <MinusCircle className="w-3.5 h-3.5" />
            {standingCounts.neutral} Neutral
          </span>
        </div>
      </div>

      {/* Filter & View Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Search competitors or schools"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search competitor or school..."
              className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            />
          </div>

          <select
            aria-label="Filter by school"
            value={selectedSchool}
            onChange={(e) => onSelectSchool(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 cursor-pointer"
          >
            <option value="all">All Schools</option>
            {schools.map((school) => (
              <option key={school} value={school}>
                {school}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by standing"
            value={standingFilter}
            onChange={(e) => setStandingFilter(e.target.value as StandingFilter)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 cursor-pointer"
          >
            <option value="all">All Standings</option>
            <option value="Pass">Pass</option>
            <option value="Eliminated">Eliminated</option>
            <option value="Neutral">Neutral</option>
          </select>

          <select
            aria-label="Sort students"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as DirectorySort)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 cursor-pointer"
          >
            <option value="score-desc">Highest Score</option>
            <option value="score-asc">Lowest Score</option>
            <option value="standing-pass">Pass First</option>
            <option value="standing-eliminated">Eliminated First</option>
            <option value="name-asc">Name (A–Z)</option>
            <option value="recent">Recently Added</option>
          </select>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          {isAdmin && (
            <button
              type="button"
              onClick={onImportExcelClick}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              Import Excel
            </button>
          )}

          {isAuthenticated && isAdmin && canSeedSample && students.length > 0 && (
            <button
              type="button"
              onClick={onSeedSample}
              disabled={isSeedingSample}
              className="px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isSeedingSample ? 'Loading...' : 'Load Sample Roster'}
            </button>
          )}

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              aria-label="Grid view"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Grid
            </button>
            <button
              type="button"
              aria-label="Table view"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Table
            </button>
          </div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <p className="text-sm text-red-800">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="px-4 py-2 text-xs font-medium text-red-800 bg-white border border-red-200 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" aria-busy="true">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse"
            >
              <div className="aspect-[4/3] bg-slate-200" />
              <div className="p-5 space-y-3">
                <div className="h-5 bg-slate-200 rounded w-2/3" />
                <div className="h-4 bg-slate-100 rounded w-1/2" />
                <div className="pt-3 border-t border-slate-100 flex justify-between">
                  <div className="h-6 bg-slate-200 rounded w-20" />
                  <div className="h-4 bg-slate-100 rounded w-16" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && filteredStudents.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-xl mx-auto">
          <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto mb-4 text-slate-500">
            <Users className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-display font-semibold text-slate-900">
            {students.length === 0 ? 'No competitors registered yet' : 'No matching competitors found'}
          </h2>
          <p className="text-sm text-slate-600 mt-1.5 mb-6">
            {students.length === 0
              ? isAdmin
                ? 'Register your first STEM competitor or load the sample roster for The Spark Scholarship Challenge.'
                : 'Competitors entered for The Spark Scholarship Challenge will appear here once registered.'
              : 'Try adjusting your search query or clearing the selected filters.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {students.length === 0 ? (
              isAdmin ? (
                <>
                  <button
                    type="button"
                    onClick={onRegisterClick}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Register First Competitor
                  </button>
                  {isAuthenticated && canSeedSample && (
                    <button
                      type="button"
                      onClick={onSeedSample}
                      disabled={isSeedingSample}
                      className="px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {isSeedingSample ? 'Loading Roster...' : 'Load Sample Roster'}
                    </button>
                  )}
                </>
              ) : null
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStandingFilter('all');
                  onSelectSchool('all');
                }}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>
      )}

      {/* Grid View: Profile Cards Holding Image, Name, School, and Score */}
      {!loading && filteredStudents.length > 0 && viewMode === 'grid' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredStudents.map((student) => {
            const tier = getScoreTier(student.score, eliminatingScore);
            const canEdit =
              isAdmin || student.visibility === 'directory' || student.registeredBy === currentUserId;
            const canDelete = isAdmin;
            const isConfirming = confirmDeleteId === student.id;

            return (
              <article
                key={student.id}
                className={`relative bg-white border ${tier.cardBorderClass} rounded-xl overflow-hidden flex flex-col justify-between transition-colors`}
              >
                {tier.overlayClass && (
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 z-10 ${tier.overlayClass}`}
                  />
                )}

                <div>
                  <StudentAvatar src={student.profileImageUrl} name={student.name} size="card" />

                  <div className="p-5 relative z-20">
                    <h2 className="text-lg font-display font-semibold uppercase text-slate-900 truncate">
                      {student.name.toUpperCase()}
                    </h2>
                    <p className="text-sm uppercase text-slate-600 truncate mt-0.5">
                      {student.schoolName.toUpperCase()}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-1.5">
                      <span className={`inline-flex items-center gap-1 font-semibold ${tier.textClass}`}>
                        {tier.label === 'Pass' && <CheckCircle2 className="w-3.5 h-3.5" />}
                        {tier.label === 'Eliminated' && <XCircle className="w-3.5 h-3.5" />}
                        {tier.label === 'Neutral' && <MinusCircle className="w-3.5 h-3.5" />}
                        {tier.label}
                      </span>
                      {student.visibility === 'private' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Private</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="relative z-20 px-5 py-4 border-t border-slate-200/70 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-xs text-slate-600 block">Score</span>
                    <div className="flex items-baseline gap-1">
                      <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
                        {student.score}
                      </span>
                      <span className="text-xs font-mono text-slate-500">/ 100</span>
                    </div>
                  </div>

                  {(canEdit || canDelete) && (
                    <div className="flex items-center gap-1.5">
                      {canDelete && isConfirming ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleConfirmDelete(student)}
                            disabled={deletingId === student.id}
                            className="px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {deletingId === student.id ? 'Removing...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded-md transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          {canEdit && (
                            <button
                              type="button"
                              aria-label={`Edit ${student.name}`}
                              onClick={() => onEditStudent(student)}
                              className="p-2 text-slate-600 hover:text-slate-900 hover:bg-white/80 rounded-lg transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              aria-label={`Remove ${student.name}`}
                              onClick={() => setConfirmDeleteId(student.id)}
                              className="p-2 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Table View */}
      {!loading && filteredStudents.length > 0 && viewMode === 'table' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">School Name</th>
                  <th className="py-3 px-4">Standing</th>
                  <th className="py-3 px-4 text-right">Score</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredStudents.map((student) => {
                  const tier = getScoreTier(student.score, eliminatingScore);
                  const canEdit =
                    isAdmin ||
                    student.visibility === 'directory' ||
                    student.registeredBy === currentUserId;
                  const canDelete = isAdmin;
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
                      <td className="py-3 px-4 text-right">
                        {canEdit || canDelete ? (
                          canDelete && isConfirming ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleConfirmDelete(student)}
                                disabled={deletingId === student.id}
                                className="px-2.5 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                              >
                                Confirm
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
                              {canEdit && (
                                <button
                                  type="button"
                                  aria-label={`Edit ${student.name}`}
                                  onClick={() => onEditStudent(student)}
                                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  aria-label={`Remove ${student.name}`}
                                  onClick={() => setConfirmDeleteId(student.id)}
                                  className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          )
                        ) : (
                          <span className="text-xs text-slate-400">Read-only</span>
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
    </section>
  );
}
