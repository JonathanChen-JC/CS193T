import React, { useState } from 'react';
import { CheckCircle2, ExternalLink, Wrench } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { curatedAssignments, manifestAssignmentById } from '../lib/courseData';
import { isAssignmentCompleted } from '../lib/scoring';
import type { AssignmentSubmissionState } from '../types/study';

export const AssignmentLabPage: React.FC = () => {
  const { state, updateAssignment } = useStudy();
  const [filter, setFilter] = useState<'all' | 'todo' | 'done'>('all');
  const [expandedId, setExpandedId] = useState<string>('6-coding-agents');
  const [savedId, setSavedId] = useState<string | null>(null);

  const filtered = curatedAssignments.filter((a) => {
    const done = isAssignmentCompleted(a, state.assignments[a.id]);
    if (filter === 'todo') return !done;
    if (filter === 'done') return done;
    return true;
  });

  const getSub = (id: string): AssignmentSubmissionState =>
    state.assignments[id] || {
      assignmentId: id,
      officialChecks: [],
      upgradeChecks: [],
      status: 'not_started',
      projectName: '',
      artifactUrl: '',
      artifactSnippet: '',
      measurableImpact: '',
      notes: '',
      updatedAt: '',
    };

  const toggleCheck = (assignmentId: string, kind: 'officialChecks' | 'upgradeChecks', stepId: string) => {
    const sub = getSub(assignmentId);
    const list = sub[kind];
    const next = list.includes(stepId) ? list.filter((x) => x !== stepId) : [...list, stepId];
    updateAssignment(assignmentId, { [kind]: next });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs dark:border-stone-800 dark:bg-stone-900">
        <h1 className="flex items-center gap-2 text-lg font-bold">
          <Wrench className="h-5 w-5 text-stanford dark:text-rose-400" />
          实战作业清单（{curatedAssignments.length} 份）
        </h1>

        <div className="flex rounded-xl border border-stone-200 bg-stone-50 p-0.5 text-xs dark:border-stone-800 dark:bg-stone-950">
          {[
            { id: 'all' as const, label: '全部' },
            { id: 'todo' as const, label: '未完成' },
            { id: 'done' as const, label: '已完成' },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`rounded-lg px-3 py-1 font-medium ${
                filter === f.id
                  ? 'bg-white text-stanford shadow-xs dark:bg-stone-800 dark:text-rose-400'
                  : 'text-stone-500'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2.5">
        {filtered.map((a) => {
          const manifestA = manifestAssignmentById.get(a.id);
          const sub = getSub(a.id);
          const done = isAssignmentCompleted(a, sub);
          const isOpen = expandedId === a.id;

          return (
            <div
              key={a.id}
              className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs dark:border-stone-800 dark:bg-stone-900"
            >
              <button
                onClick={() => setExpandedId(isOpen ? '' : a.id)}
                className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-stone-50/70 dark:hover:bg-stone-800/40"
              >
                <div className="flex items-center gap-3">
                  <span className="rounded-lg bg-stone-900 px-2 py-0.5 font-mono text-xs font-bold text-white dark:bg-stone-100 dark:text-stone-900">
                    {a.code}
                  </span>
                  <div>
                    <div className="text-sm font-bold">{a.titleZh}</div>
                    <div className="text-xs text-stone-500">关联 L{a.lectureNumber}</div>
                  </div>
                </div>

                {done ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" /> 已完成
                  </span>
                ) : (
                  <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs text-stone-500 dark:bg-stone-800">
                    待完成
                  </span>
                )}
              </button>

              {isOpen && (
                <div className="space-y-4 border-t border-stone-200 p-4 text-xs dark:border-stone-800">
                  <div className="flex flex-wrap items-start justify-between gap-2 rounded-xl bg-stone-50 p-3 dark:bg-stone-950">
                    <p className="max-w-2xl leading-relaxed text-stone-700 dark:text-stone-300">
                      <strong>目标：</strong>
                      {a.officialGoalZh}
                    </p>
                    {manifestA?.url && (
                      <a
                        href={manifestA.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 font-medium hover:text-stanford dark:border-stone-700 dark:bg-stone-900"
                      >
                        原作业页 <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2 rounded-xl border border-stone-200 p-3.5 dark:border-stone-800">
                      <div className="font-semibold text-stone-700 dark:text-stone-300">
                        核心练习步骤 ({sub.officialChecks.length}/{a.officialSteps.length})
                      </div>
                      {a.officialSteps.map((s) => {
                        const checked = sub.officialChecks.includes(s.id);
                        return (
                          <label key={s.id} className="flex cursor-pointer items-start gap-2 leading-relaxed">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleCheck(a.id, 'officialChecks', s.id)}
                              className="mt-0.5 accent-stanford"
                            />
                            <span className={checked ? 'text-stone-400 line-through' : ''}>
                              {s.textZh}
                            </span>
                          </label>
                        );
                      })}
                    </div>

                    <div className="space-y-2 rounded-xl border border-rose-200/70 bg-rose-50/40 p-3.5 dark:border-rose-900/50 dark:bg-rose-950/15">
                      <div className="font-semibold text-stanford dark:text-rose-300">
                        进阶实战：{a.powerUserUpgrade.titleZh}
                      </div>
                      {a.powerUserUpgrade.steps.map((s) => {
                        const checked = sub.upgradeChecks.includes(s.id);
                        return (
                          <label key={s.id} className="flex cursor-pointer items-start gap-2 leading-relaxed">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleCheck(a.id, 'upgradeChecks', s.id)}
                              className="mt-0.5 accent-stanford"
                            />
                            <span className={checked ? 'text-stone-400 line-through' : ''}>
                              {s.textZh}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Simple Practice Record */}
                  <div className="space-y-2.5 rounded-xl border border-stone-200 p-3.5 dark:border-stone-800">
                    <div className="font-semibold text-stone-700 dark:text-stone-300">
                      我的实操记录（可选）
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <input
                        type="text"
                        value={sub.projectName}
                        onChange={(e) => updateAssignment(a.id, { projectName: e.target.value })}
                        placeholder={a.transferTemplate.projectHintZh}
                        className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 dark:border-stone-700 dark:bg-stone-950"
                      />
                      <input
                        type="url"
                        value={sub.artifactUrl}
                        onChange={(e) => updateAssignment(a.id, { artifactUrl: e.target.value })}
                        placeholder="产出链接 (GitHub / Gist，可选)"
                        className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-mono dark:border-stone-700 dark:bg-stone-950"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={sub.notes}
                      onChange={(e) => updateAssignment(a.id, { notes: e.target.value })}
                      placeholder="实操心得或踩坑记录..."
                      className="w-full rounded-lg border border-stone-300 bg-white p-2 dark:border-stone-700 dark:bg-stone-950"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          updateAssignment(a.id, {});
                          setSavedId(a.id);
                          setTimeout(() => setSavedId(null), 2000);
                        }}
                        className="rounded-lg bg-stanford px-4 py-1.5 font-medium text-white hover:bg-stanford-dark"
                      >
                        {savedId === a.id ? '已保存 ✓' : '保存记录'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
