import { useMemo } from 'react';
import { Hash } from 'lucide-react';
import {
  formatSeatNumber,
  getScoreTier,
  hasValidSeatNumber,
  type StudentRecord,
} from '../types/student';
import { StudentAvatar } from './StudentAvatar';

interface ScoreSummaryViewProps {
  students: StudentRecord[];
  eliminatingScore: number | null;
  isAdmin: boolean;
  onViewStudent: (student: StudentRecord) => void;
  onRegisterClick: () => void;
}

export function ScoreSummaryView({
  students,
  eliminatingScore,
  isAdmin,
  onViewStudent,
  onRegisterClick,
}: ScoreSummaryViewProps) {
  const distribution = useMemo(() => {
    const total = students.length || 1;
    const passCount = students.filter(
      (s) => getScoreTier(s.score, eliminatingScore).label === 'Pass',
    ).length;
    const eliminatedCount = students.filter(
      (s) => getScoreTier(s.score, eliminatingScore).label === 'Eliminated',
    ).length;
    const neutralCount = students.filter(
      (s) => getScoreTier(s.score, eliminatingScore).label === 'Neutral',
    ).length;

    return [
      {
        label:
          eliminatingScore === null
            ? 'Pass (Set eliminating score)'
            : `Pass (${eliminatingScore} and above)`,
        count: passCount,
        percent: Math.round((passCount / total) * 100),
        barClass: 'bg-emerald-600',
        textClass: 'text-emerald-700',
      },
      {
        label:
          eliminatingScore === null
            ? 'Eliminated (Set eliminating score)'
            : `Eliminated (Below ${eliminatingScore})`,
        count: eliminatedCount,
        percent: Math.round((eliminatedCount / total) * 100),
        barClass: 'bg-red-600',
        textClass: 'text-red-700',
      },
      {
        label:
          eliminatingScore === null
            ? 'Neutral (No cutoff set)'
            : 'Neutral (Score 0)',
        count: neutralCount,
        percent: Math.round((neutralCount / total) * 100),
        barClass: 'bg-slate-500',
        textClass: 'text-slate-600',
      },
    ];
  }, [students, eliminatingScore]);

  const topStudents = useMemo(() => {
    return [...students].sort((a, b) => b.score - a.score).slice(0, 8);
  }, [students]);

  if (students.length === 0) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-xl mx-auto">
        <h1 className="text-xl font-display font-semibold text-slate-900">
          No Challenge Score Data Yet
        </h1>
        <p className="text-sm text-slate-600 mt-2 mb-6">
          {isAdmin
            ? 'Register competitors to view standings and top STEM performers competing for the Over ₦200K Spark Scholarship.'
            : 'Competitors registered for The Spark Scholarship Challenge will appear here.'}
        </p>
        {isAdmin && (
          <button
            type="button"
            onClick={onRegisterClick}
            className="px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
          >
            Register Competitor
          </button>
        )}
      </section>
    );
  }

  return (
    <section aria-labelledby="summary-heading" className="space-y-8">
      <div className="border-b border-slate-200 pb-5">
        <h1
          id="summary-heading"
          className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-900"
        >
          Challenge Score Summary
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          {eliminatingScore === null
            ? 'No eliminating score set yet. All competitors currently stand at Neutral.'
            : `Evaluating Spark Scholarship Challenge standings against eliminating score ${eliminatingScore}.`}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Bracket Breakdown */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <h2 className="text-base font-display font-semibold text-slate-900">
            Competition Standings
          </h2>
          <div className="space-y-5">
            {distribution.map((item) => (
              <div key={item.label} className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className={`font-medium ${item.textClass}`}>{item.label}</span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {item.count} ({item.percent}%)
                  </span>
                </div>
                <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${item.barClass} rounded-full transition-all duration-300`}
                    style={{ width: `${item.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top Performers */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-display font-semibold text-slate-900">
              Top Ranked Competitors
            </h2>
          </div>
          <div className="divide-y divide-slate-200">
            {topStudents.map((student, index) => {
              const tier = getScoreTier(student.score, eliminatingScore);
              const seatNumber = hasValidSeatNumber(student.seatNumber) ? student.seatNumber : null;
              return (
                <button
                  key={student.id}
                  type="button"
                  onClick={() => onViewStudent(student)}
                  className={`w-full text-left px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 sm:gap-4 transition-colors cursor-pointer ${tier.rowBgClass}`}
                >
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <span className="w-5 sm:w-6 text-xs font-mono tabular-nums text-slate-400 shrink-0">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <StudentAvatar src={student.profileImageUrl} name={student.name} size="sm" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <p className="text-sm font-medium uppercase text-slate-900 truncate max-w-full">
                          {student.name.toUpperCase()}
                        </p>
                        {seatNumber !== null && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-[11px] font-mono font-semibold text-blue-800 shrink-0">
                            <Hash className="w-2.5 h-2.5" />
                            Seat {formatSeatNumber(seatNumber, students.length)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs uppercase text-slate-500 truncate">
                        {student.schoolName.toUpperCase()}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-base font-mono font-semibold tabular-nums text-slate-900 block">
                      {student.score}
                    </span>
                    <span className={`text-xs font-semibold ${tier.textClass}`}>{tier.label}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
