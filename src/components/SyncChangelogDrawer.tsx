import React from 'react';
import { CheckCircle2, ExternalLink, RefreshCw, X } from 'lucide-react';
import { courseManifest, syncChangelog } from '../lib/courseData';

interface Props {
  open: boolean;
  onClose: () => void;
}

export const SyncChangelogDrawer: React.FC<Props> = ({ open, onClose }) => {
  if (!open) return null;

  const { quarterMonitor, course, lastSyncedAt, lectures, assignments, videos } = courseManifest;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs">
      <div
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl dark:bg-stone-900"
        role="dialog"
        aria-label="课程源同步状态"
      >
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4 dark:border-stone-800">
          <div className="flex items-center gap-2 font-semibold">
            <RefreshCw className="h-4 w-4 text-stanford dark:text-rose-400" />
            <span>课程源同步状态</span>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
            aria-label="关闭抽屉"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 dark:border-stone-800 dark:bg-stone-950/60">
            <div className="flex items-center justify-between">
              <span className="text-stone-500">最近同步</span>
              <span className="font-mono text-stone-700 dark:text-stone-300">
                {new Date(lastSyncedAt).toLocaleString('zh-CN')}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-white p-2 dark:bg-stone-900">
                <div className="text-base font-bold">{lectures.length}</div>
                <div className="text-stone-500">讲次</div>
              </div>
              <div className="rounded-lg bg-white p-2 dark:bg-stone-900">
                <div className="text-base font-bold">{assignments.length}</div>
                <div className="text-stone-500">作业</div>
              </div>
              <div className="rounded-lg bg-white p-2 dark:bg-stone-900">
                <div className="text-base font-bold">{videos.length}</div>
                <div className="text-stone-500">视频</div>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-stone-200 pt-2.5 dark:border-stone-800">
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {quarterMonitor.quarterRolloverDetected
                  ? `检测到新学期 ${quarterMonitor.detectedArchiveSlug}`
                  : `学期归档 ${quarterMonitor.detectedArchiveSlug}`}
              </span>
              <div className="flex gap-3">
                <a
                  href={course.archiveBaseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-stanford hover:underline dark:text-rose-400"
                >
                  官网 <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href={course.playlistUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-stanford hover:underline dark:text-rose-400"
                >
                  YouTube <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>

          <div>
            <h3 className="mb-2 font-semibold text-stone-700 dark:text-stone-300">变更日志</h3>
            <div className="space-y-2">
              {syncChangelog.entries.map((entry, idx) => (
                <div
                  key={`${entry.contentHash}-${idx}`}
                  className="rounded-xl border border-stone-200 p-3 dark:border-stone-800"
                >
                  <div className="flex justify-between text-stone-400">
                    <span>{new Date(entry.syncedAt).toLocaleString('zh-CN')}</span>
                    <span className="font-mono">#{entry.contentHash.slice(0, 8)}</span>
                  </div>
                  <ul className="mt-1.5 space-y-1">
                    {entry.changes.map((c, cIdx) => (
                      <li key={cIdx} className="text-stone-700 dark:text-stone-300">
                        <span className="mr-1.5 font-mono text-[10px] font-semibold text-stone-500">
                          [{c.type}]
                        </span>
                        {c.summary}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
