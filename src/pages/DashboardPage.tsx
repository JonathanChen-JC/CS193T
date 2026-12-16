import React, { useState } from 'react';
import { CheckCircle2, Flame } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import { curatedLectures, isLectureSourceDrifted } from '../lib/courseData';

interface Props {
  onNavigate: (route: string) => void;
}

export const DashboardPage: React.FC<Props> = ({ onNavigate }) => {
  const { metrics } = useStudy();
  const [tierFilter, setTierFilter] = useState<'all' | 'deep_dive'>('all');

  const visibleLectures = curatedLectures.filter((l) =>
    tierFilter === 'all' ? true : l.tier === 'deep_dive'
  );

  return (
    <div className="space-y-5">
      {/* 3-Card Compact KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs dark:border-stone-800 dark:bg-stone-900">
          <div className="text-xs text-stone-500">课程学习进度</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold">{metrics.overallProgressPercent}%</span>
            <span className="text-xs text-stone-500">
              已完成 {metrics.completedLecturesCount} / {metrics.totalLecturesCount} 讲
            </span>
          </div>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-stone-100 dark:bg-stone-800">
            <div
              className="h-full rounded-full bg-stanford transition-all dark:bg-rose-500"
              style={{ width: `${metrics.overallProgressPercent}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs dark:border-stone-800 dark:bg-stone-900">
          <div className="text-xs text-stone-500">概念自测掌握</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-stanford dark:text-rose-400">
              {metrics.totalQuizCorrect}
              <span className="text-sm font-normal text-stone-400"> / {metrics.totalQuizQuestions}</span>
            </span>
            <span className="text-xs text-stone-500">正确率 {metrics.quizAccuracyPercent}%</span>
          </div>
          <div className="mt-2 text-xs text-stone-500">
            {metrics.wrongQuestionsCount > 0 ? (
              <span className="text-amber-600 dark:text-amber-400">
                当前有 {metrics.wrongQuestionsCount} 道错题待巩固
              </span>
            ) : (
              <span>点击任意讲次即可进行 5 题场景自测</span>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs dark:border-stone-800 dark:bg-stone-900">
          <div className="text-xs text-stone-500">实战作业进度</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold">
              {metrics.completedAssignmentsCount}
              <span className="text-sm font-normal text-stone-400"> / {metrics.totalAssignmentsCount}</span>
            </span>
            <span className="text-xs text-stone-500">份已完成</span>
          </div>
          <button
            onClick={() => onNavigate('/assignments')}
            className="mt-2 text-xs font-medium text-stanford hover:underline dark:text-rose-400"
          >
            前往作业清单 →
          </button>
        </div>
      </div>

      {/* 9 Lectures Grid */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-base font-bold">全部课程讲次（点击进入站内完整学习与自测）</h1>
          <div className="flex rounded-xl border border-stone-200 bg-white p-0.5 text-xs dark:border-stone-800 dark:bg-stone-900">
            <button
              onClick={() => setTierFilter('all')}
              className={`rounded-lg px-3 py-1 font-medium ${
                tierFilter === 'all'
                  ? 'bg-stanford text-white'
                  : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
              }`}
            >
              全部 9 讲
            </button>
            <button
              onClick={() => setTierFilter('deep_dive')}
              className={`rounded-lg px-3 py-1 font-medium ${
                tierFilter === 'deep_dive'
                  ? 'bg-stanford text-white'
                  : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
              }`}
            >
              ★ 核心重点 (4 讲)
            </button>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visibleLectures.map((lec) => {
            const lm = metrics.perLecture[lec.slug];
            const drifted = isLectureSourceDrifted(lec);
            return (
              <button
                key={lec.slug}
                onClick={() => onNavigate(`/lectures/${lec.slug}`)}
                className="group flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-4 text-left shadow-xs transition hover:border-stanford/60 hover:shadow-sm dark:border-stone-800 dark:bg-stone-900 dark:hover:border-rose-500/60"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-md bg-stone-900 px-2 py-0.5 font-mono text-xs font-bold text-white dark:bg-stone-100 dark:text-stone-900">
                        L{lec.lectureNumber}
                      </span>
                      {lec.tier === 'deep_dive' && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-stanford dark:bg-rose-950 dark:text-rose-300">
                          <Flame className="h-3 w-3" /> 核心重点
                        </span>
                      )}
                      {drifted && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          源已更新
                        </span>
                      )}
                    </div>
                    {lm?.completed && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-label="已完成" />
                    )}
                  </div>

                  <h2 className="mt-2.5 text-sm font-bold text-stone-900 group-hover:text-stanford dark:text-stone-100 dark:group-hover:text-rose-400">
                    {lec.titleZh}
                  </h2>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                    {lec.coreThesisZh}
                  </p>
                </div>

                <div className="mt-4 border-t border-stone-100 pt-2.5 dark:border-stone-800">
                  <div className="flex items-center justify-between text-[11px] text-stone-500">
                    <span>
                      讲义 {lm?.sectionsReadCount ?? 0}/{lm?.sectionsTotalCount ?? lec.sections.length}
                    </span>
                    <span>
                      自测 {lm?.quizCorrectCount ?? 0}/{lm?.quizTotalCount ?? lec.quiz.length}
                    </span>
                    <span className="font-mono font-semibold text-stone-800 dark:text-stone-200">
                      {lm?.progressPercent ?? 0}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-100 dark:bg-stone-800">
                    <div
                      className="h-full rounded-full bg-stanford transition-all dark:bg-rose-500"
                      style={{ width: `${lm?.progressPercent ?? 0}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
