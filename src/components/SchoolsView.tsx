import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import type { StudentRecord } from '../types/student';

interface SchoolsViewProps {
  students: StudentRecord[];
  isAdmin: boolean;
  onFilterBySchool: (schoolName: string) => void;
  onRegisterClick: () => void;
}

interface SchoolSummary {
  schoolName: string;
  count: number;
  meanScore: number;
  topScore: number;
}

export function SchoolsView({
  students,
  isAdmin,
  onFilterBySchool,
  onRegisterClick,
}: SchoolsViewProps) {
  const schools = useMemo<SchoolSummary[]>(() => {
    const map = new Map<string, StudentRecord[]>();
    for (const student of students) {
      const existing = map.get(student.schoolName) ?? [];
      existing.push(student);
      map.set(student.schoolName, existing);
    }

    return Array.from(map.entries())
      .map(([schoolName, members]) => {
        const total = members.reduce((sum, m) => sum + m.score, 0);
        const top = Math.max(...members.map((m) => m.score));
        return {
          schoolName,
          count: members.length,
          meanScore: total / members.length,
          topScore: top,
        };
      })
      .sort((a, b) => b.meanScore - a.meanScore || a.schoolName.localeCompare(b.schoolName));
  }, [students]);

  if (schools.length === 0) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-xl mx-auto">
        <h1 className="text-xl font-display font-semibold text-slate-900">
          No Schools Represented Yet
        </h1>
        <p className="text-sm text-slate-600 mt-2 mb-6">
          {isAdmin
            ? 'Register competitors to track participating schools and mean STEM challenge scores.'
            : 'School participation statistics for The Spark Scholarship Challenge will appear once competitors are registered.'}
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
    <section aria-labelledby="schools-heading" className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1
          id="schools-heading"
          className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-900"
        >
          Participating Schools
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Institutional breakdown for The Spark Scholarship Challenge · 12th &amp; 19th of Dec.
          2026 | 10:00AM Prompt · Cardoso Catholic School - St. Mary&apos;s, Orige.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Mobile School Cards */}
        <div className="sm:hidden divide-y divide-slate-200">
          {schools.map((school) => (
            <div key={school.schoolName} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold uppercase text-slate-900">
                  {school.schoolName.toUpperCase()}
                </p>
                <button
                  type="button"
                  onClick={() => onFilterBySchool(school.schoolName)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <span className="text-slate-500 block">Competitors</span>
                  <span className="font-mono font-semibold text-slate-800 tabular-nums">
                    {school.count}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Mean</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {school.meanScore.toFixed(1)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Top</span>
                  <span className="font-mono font-semibold text-slate-800 tabular-nums">
                    {school.topScore}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3.5 px-5">School Name</th>
                <th className="py-3.5 px-5 text-right">Competitors</th>
                <th className="py-3.5 px-5 text-right">Mean Score</th>
                <th className="py-3.5 px-5 text-right">Top Score</th>
                <th className="py-3.5 px-5 text-right">Directory</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {schools.map((school) => (
                <tr key={school.schoolName} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3.5 px-5 font-medium uppercase text-slate-900">
                    {school.schoolName.toUpperCase()}
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-700">
                    {school.count}
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-900 font-semibold">
                    {school.meanScore.toFixed(1)}
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-700">
                    {school.topScore}
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => onFilterBySchool(school.schoolName)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      View Competitors
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
