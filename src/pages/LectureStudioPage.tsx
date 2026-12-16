import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Flame,
  HelpCircle,
  Layers,
  MessageSquare,
  Play,
  Presentation,
  X,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import {
  curatedAssignmentById,
  curatedLectureBySlug,
  curatedLectures,
  formatSeconds,
  isLectureSourceDrifted,
  manifestLectureBySlug,
} from '../lib/courseData';

interface Props {
  slug: string;
  onNavigate: (route: string) => void;
}

function renderRichText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-stone-900 dark:text-stone-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={i}
          className="rounded bg-stone-100 px-1 py-0.5 font-mono text-[0.9em] text-stanford dark:bg-stone-800 dark:text-rose-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export const LectureStudioPage: React.FC<Props> = ({ slug, onNavigate }) => {
  const {
    state,
    metrics,
    toggleSectionRead,
    markBriefRead,
    markChapterWatched,
    toggleVideoCompleted,
    recordQuizAttempt,
    saveReflection,
  } = useStudy();

  const lecture = curatedLectureBySlug.get(slug) || curatedLectures[0];
  const manifestLec = manifestLectureBySlug.get(lecture.slug);
  const lecMetrics = metrics.perLecture[lecture.slug];
  const lp = state.lectureProgress[lecture.slug];
  const refl = state.reflections[lecture.slug] || {
    lectureSlug: lecture.slug,
    oldHabit: '',
    newFramework: '',
    noDelegationBoundary: '',
    updatedAt: '',
  };

  const [activeTab, setActiveTab] = useState<'notes' | 'quiz'>('notes');
  const [slidesDrawerOpen, setSlidesDrawerOpen] = useState(false);
  const [slidesDrawerTab, setSlidesDrawerTab] = useState<'outline' | 'embed'>('outline');
  const [targetSlideIndex, setTargetSlideIndex] = useState<number | null>(null);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>(() =>
    lecture.sections[0] ? { [lecture.sections[0].id]: true } : {}
  );
  const [seekState, setSeekState] = useState<{ sec: number; autoplay: boolean }>({
    sec: 0,
    autoplay: false,
  });
  const [qaOpenIdx, setQaOpenIdx] = useState<number | null>(0);
  const [wrongOnly, setWrongOnly] = useState(false);
  const [selectedQuizOptions, setSelectedQuizOptions] = useState<Record<string, number>>({});
  const [noteDraft, setNoteDraft] = useState(refl.newFramework);
  const [saveToast, setSaveToast] = useState(false);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  const handleCopySnippet = (secId: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedCodeId(secId);
    setTimeout(() => setCopiedCodeId((cur) => (cur === secId ? null : cur)), 2000);
  };

  useEffect(() => {
    setExpandedSections(lecture.sections[0] ? { [lecture.sections[0].id]: true } : {});
    setTargetSlideIndex(null);
    setSlidesDrawerOpen(false);
    setSeekState({ sec: 0, autoplay: false });
    setSaveToast(false);
    setWrongOnly(false);
    setQaOpenIdx(0);
  }, [lecture.slug]);

  useEffect(() => {
    const r = state.reflections[lecture.slug];
    setNoteDraft(r?.newFramework || r?.oldHabit || r?.noDelegationBoundary || '');
  }, [lecture.slug, state.reflections]);

  const openSlideAt = (slideIndex: number, tab: 'embed' | 'outline' = 'embed') => {
    setTargetSlideIndex(slideIndex);
    setSlidesDrawerTab(tab);
    setSlidesDrawerOpen(true);
  };

  const toggleSectionExpanded = (secId: string) => {
    const isCurrentlyOpen = Boolean(expandedSections[secId]);
    if (isCurrentlyOpen) {
      setExpandedSections((prev) => ({ ...prev, [secId]: false }));
      return;
    }
    setExpandedSections({ [secId]: true });
    requestAnimationFrame(() => {
      const el = document.getElementById(`lecture-section-${secId}`);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.top < 72 || rect.top > window.innerHeight - 120) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    });
  };

  const allExpanded =
    lecture.sections.length > 0 && lecture.sections.every((s) => Boolean(expandedSections[s.id]));

  const toggleAllSections = () => {
    const nextState = !allExpanded;
    const map: Record<string, boolean> = {};
    for (const s of lecture.sections) {
      map[s.id] = nextState;
    }
    setExpandedSections(map);
  };

  const video = manifestLec?.video;
  const videoId = video?.videoId || '';
  const isEmbeddable = video?.embeddable === true;
  const primarySlide = manifestLec?.slides?.[0];
  const drifted = isLectureSourceDrifted(lecture);

  const watchUrl = (sec?: number | null) =>
    sec && sec > 0
      ? `https://www.youtube.com/watch?v=${videoId}&t=${sec}s`
      : `https://www.youtube.com/watch?v=${videoId}`;

  const handleChapterClick = (sec: number | null) => {
    if (sec === null || sec === undefined) return;
    markChapterWatched(lecture.slug, sec);
    if (isEmbeddable) {
      setSeekState({ sec, autoplay: true });
    } else if (videoId) {
      window.open(watchUrl(sec), 'cs193t_yt_player', 'noopener');
    }
  };

  const handleSubmitQuizOption = (questionId: string, correctIndex: number) => {
    const chosen = selectedQuizOptions[questionId];
    if (chosen === undefined) return;
    recordQuizAttempt(lecture.slug, questionId, chosen, chosen === correctIndex);
  };

  const handleSaveNote = () => {
    saveReflection(lecture.slug, { newFramework: noteDraft });
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 2500);
  };

  const visibleQuiz = lecture.quiz.filter((q) => {
    if (!wrongOnly) return true;
    const attempt = state.quizAttempts[`${lecture.slug}::${q.id}`];
    return attempt && !attempt.isCorrect;
  });

  return (
    <div className="min-w-0 space-y-4">
      {/* L1-L9 Switcher */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-stone-200 bg-white p-2 shadow-xs dark:border-stone-800 dark:bg-stone-900">
        {curatedLectures.map((l) => {
          const active = l.slug === lecture.slug;
          const m = metrics.perLecture[l.slug];
          return (
            <button
              key={l.slug}
              onClick={() => onNavigate(`/lectures/${l.slug}`)}
              className={`flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? 'bg-stanford text-white'
                  : 'text-stone-600 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800'
              }`}
            >
              <span className="font-mono font-bold">L{l.lectureNumber}</span>
              <span className={`font-mono text-[10px] ${active ? 'text-rose-100' : 'text-stone-400'}`}>
                {m?.progressPercent ?? 0}%
              </span>
            </button>
          );
        })}
      </div>

      {/* Lecture Header */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-800 dark:bg-stone-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-md bg-stone-900 px-2 py-0.5 font-mono font-bold text-white dark:bg-stone-100 dark:text-stone-900">
                Lecture {lecture.lectureNumber}
              </span>
              {lecture.tier === 'deep_dive' && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-100 px-2 py-0.5 font-semibold text-stanford dark:bg-rose-950 dark:text-rose-300">
                  <Flame className="h-3 w-3" /> 核心重点
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-stone-500">
                <Clock className="h-3.5 w-3.5" /> ~{lecture.estimatedMinutes} 分钟
              </span>
              {drifted && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                  源内容已更新
                </span>
              )}
            </div>
            <h1 className="mt-2 text-xl font-bold sm:text-2xl">{lecture.titleZh}</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-stone-600 dark:text-stone-300">
              {lecture.coreThesisZh}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {primarySlide && (
              <button
                onClick={() => openSlideAt(1, 'outline')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 font-medium text-white hover:bg-stone-700 dark:bg-stone-100 dark:text-stone-900"
              >
                <Presentation className="h-3.5 w-3.5" />
                原课件 ({primarySlide.slideCount} 页)
              </button>
            )}
            {manifestLec?.url && (
              <a
                href={manifestLec.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 hover:border-stanford hover:text-stanford dark:border-stone-700"
              >
                Stanford 原页 <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Smart Video Section (Never shows broken YouTube embed error!) */}
      {videoId && (
        <div className="grid gap-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs dark:border-stone-800 dark:bg-stone-900 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-6">
            {isEmbeddable ? (
              <div className="aspect-video overflow-hidden rounded-xl bg-stone-950">
                <iframe
                  key={`${videoId}-${seekState.sec}-${seekState.autoplay ? '1' : '0'}`}
                  src={`https://www.youtube.com/embed/${videoId}?start=${seekState.sec}&autoplay=${
                    seekState.autoplay ? 1 : 0
                  }&rel=0`}
                  title={video?.title || lecture.titleEn}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : (
              <div className="relative aspect-video overflow-hidden rounded-xl bg-stone-900">
                <img
                  src={video?.thumbnailUrl}
                  alt={video?.title || lecture.titleEn}
                  className="h-full w-full object-cover opacity-85"
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-t from-black/80 via-black/35 to-black/20 p-4 text-center text-white">
                  <a
                    href={watchUrl()}
                    target="cs193t_yt_player"
                    rel="noopener"
                    onClick={() => markChapterWatched(lecture.slug, 0)}
                    className="inline-flex items-center gap-2 rounded-full bg-stanford px-5 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:scale-105 hover:bg-stanford-dark"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    在 YouTube 播放本讲视频
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <p className="mt-2.5 max-w-sm text-[11px] text-stone-200">
                    Stanford Online 已禁止在第三方网页内嵌播放；点击上方按钮或右侧章节，将在同一个 YouTube 窗口直接跳至对应秒数。
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex min-w-0 flex-col justify-between lg:col-span-6">
            <div className="min-w-0">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-700 dark:text-stone-300">
                  视频章节直达（{video?.chapters?.length || 0} 节）
                </span>
                <button
                  onClick={() => toggleVideoCompleted(lecture.slug)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition ${
                    lp?.videoCompleted
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'border border-stone-300 text-stone-600 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-400'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {lp?.videoCompleted ? '已看完视频' : '标记已看'}
                </button>
              </div>

              {video?.chapters && video.chapters.length > 0 ? (
                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                  {video.chapters.map((ch) => {
                    const watched = lp?.watchedChapters?.includes(ch.startSeconds);
                    return (
                      <button
                        key={`${ch.startSeconds}-${ch.title}`}
                        onClick={() => handleChapterClick(ch.startSeconds)}
                        className="flex w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-stone-200 px-2.5 py-1.5 text-left text-xs transition hover:border-stanford hover:bg-stone-50 dark:border-stone-800 dark:hover:bg-stone-800/60"
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-2 pr-1">
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-300">
                            <Play className="h-2.5 w-2.5" /> {ch.timestamp}
                          </span>
                          <span className="min-w-0 truncate">{ch.title}</span>
                        </span>
                        {watched && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-stone-300 p-4 text-xs text-stone-500 dark:border-stone-700">
                  本讲暂无分段章节标签，可直接点击左侧按钮观看完整视频，或直接阅读下方中文精编讲义。
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Two Clean Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800">
        <div className="flex gap-1">
          <button
            onClick={() => setActiveTab('notes')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium ${
              activeTab === 'notes'
                ? 'border-stanford text-stanford dark:border-rose-400 dark:text-rose-400'
                : 'border-transparent text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            讲义 & 官方 Q&A
          </button>
          <button
            onClick={() => setActiveTab('quiz')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium ${
              activeTab === 'quiz'
                ? 'border-stanford text-stanford dark:border-rose-400 dark:text-rose-400'
                : 'border-transparent text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
            }`}
          >
            <HelpCircle className="h-4 w-4" />
            成效自测 & 笔记 ({lecMetrics?.quizCorrectCount ?? 0}/{lecture.quiz.length})
          </button>
        </div>

        {activeTab === 'notes' && (
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <button
              onClick={toggleAllSections}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800/60"
            >
              {allExpanded ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" /> 全部折叠
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" /> 全部展开
                </>
              )}
            </button>
            <button
              onClick={() => markBriefRead(lecture.slug, !lp?.briefRead)}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium ${
                lp?.briefRead
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'border border-stone-300 text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {lp?.briefRead ? '本讲讲义已读' : '标记整讲已读'}
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: Curated Textbook & Official Q&A */}
      {activeTab === 'notes' && (
        <div className="space-y-4">
          {lecture.sections.map((sec, idx) => {
            const isRead = lp?.sectionsRead?.includes(sec.id) || lp?.briefRead;
            const isExpanded = Boolean(expandedSections[sec.id]);
            const slideStart = sec.slideStart ?? 1;
            const slideEnd = sec.slideEnd ?? slideStart;
            const targetSlideObj = primarySlide?.outline?.find((o) => o.index === slideStart);
            const slideRangeLabel =
              slideEnd > slideStart ? `PPT 第 ${slideStart}–${slideEnd} 页` : `PPT 第 ${slideStart} 页`;

            return (
              <section
                id={`lecture-section-${sec.id}`}
                key={sec.id}
                className="scroll-mt-20 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs transition dark:border-stone-800 dark:bg-stone-900"
              >
                {/* Collapsible Section Header */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleSectionExpanded(sec.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleSectionExpanded(sec.id);
                    }
                  }}
                  aria-expanded={isExpanded}
                  className="cursor-pointer select-none p-5 transition hover:bg-stone-50/70 dark:hover:bg-stone-800/30"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-stone-400">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        {sec.timestampSec !== null && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleChapterClick(sec.timestampSec);
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 font-mono font-semibold text-stanford hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300"
                            title="跳转 YouTube 对应时间点"
                          >
                            <Play className="h-3 w-3" /> {formatSeconds(sec.timestampSec)}
                          </button>
                        )}
                        {primarySlide && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openSlideAt(slideStart, 'embed');
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-medium text-stone-700 transition hover:border-stanford hover:bg-rose-50 hover:text-stanford dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300 dark:hover:border-rose-400 dark:hover:text-rose-300"
                            title="点击跳转至原课件对应起始页"
                          >
                            <Presentation className="h-3 w-3" />
                            {slideRangeLabel}
                          </button>
                        )}
                        {sec.walkthrough && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                            <Layers className="h-3 w-3" /> 实操案例
                          </span>
                        )}
                        {sec.liveQAs && sec.liveQAs.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                            <MessageSquare className="h-3 w-3" /> 现场追问
                          </span>
                        )}
                        {isRead && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            <Check className="h-3 w-3" /> 已读
                          </span>
                        )}
                      </div>
                      <h2 className="mt-2 text-base font-bold sm:text-lg">
                        {renderRichText(sec.titleZh)}
                      </h2>
                    </div>

                    <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-600 dark:border-stone-700 dark:text-stone-300">
                      {isExpanded ? (
                        <>
                          收起 <ChevronUp className="h-3.5 w-3.5" />
                        </>
                      ) : (
                        <>
                          展开精讲 <ChevronDown className="h-3.5 w-3.5" />
                        </>
                      )}
                    </span>
                  </div>

                  {/* Always-visible 1-line TL;DR */}
                  <p className="mt-2.5 text-xs leading-relaxed text-stone-600 dark:text-stone-400 sm:text-sm">
                    <span className="mr-1.5 rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-300">
                      核心一句
                    </span>
                    {renderRichText(sec.tldrZh)}
                  </p>
                </div>

                {/* Expanded High-Density Content */}
                {isExpanded && (
                  <div className="space-y-4 border-t border-stone-100 px-5 pb-5 pt-4 dark:border-stone-800">
                    {/* Key Terms */}
                    <div className="grid gap-2 sm:grid-cols-2">
                      {sec.keyTerms.map((kt) => (
                        <div
                          key={kt.en}
                          className="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2 text-xs dark:border-stone-800 dark:bg-stone-950/60"
                        >
                          <div className="font-semibold text-stone-900 dark:text-stone-100">
                            <span className="font-mono text-stanford dark:text-rose-300">{kt.en}</span>
                            <span className="mx-1.5 text-stone-400">·</span>
                            <span>{kt.zh}</span>
                          </div>
                          {kt.defZh && (
                            <p className="mt-0.5 text-[11px] leading-relaxed text-stone-600 dark:text-stone-400">
                              {kt.defZh}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Course Source Overview */}
                    <p className="text-sm leading-relaxed text-stone-800 dark:text-stone-200">
                      {renderRichText(sec.courseSourceSummaryZh)}
                    </p>

                    {/* Numbered Detailed Knowledge Points */}
                    <div className="space-y-2.5">
                      {sec.detailedPoints.map((pt, pIdx) => (
                        <div
                          key={pt.headingZh}
                          className="flex gap-3 rounded-xl border border-stone-200/80 bg-stone-50/50 p-3.5 dark:border-stone-800 dark:bg-stone-950/40"
                        >
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-stone-900 font-mono text-[11px] font-bold text-white dark:bg-stone-200 dark:text-stone-900">
                            {pIdx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                              {renderRichText(pt.headingZh)}
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-stone-700 dark:text-stone-300 sm:text-[13px]">
                              {renderRichText(pt.detailZh)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Structured Comparison Table */}
                    {sec.comparisonTable && sec.comparisonTable.rows.length > 0 && (
                      <div className="overflow-x-auto rounded-xl border border-stone-200 dark:border-stone-800">
                        <table className="min-w-full divide-y divide-stone-200 text-left text-xs dark:divide-stone-800">
                          <thead className="bg-stone-100/90 text-stone-800 dark:bg-stone-800/80 dark:text-stone-200">
                            <tr>
                              {sec.comparisonTable.headers.map((h) => (
                                <th key={h} className="px-3 py-2 font-semibold">
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-200 bg-white dark:divide-stone-800 dark:bg-stone-900">
                            {sec.comparisonTable.rows.map((row, rIdx) => (
                              <tr
                                key={rIdx}
                                className={
                                  rIdx % 2 === 1 ? 'bg-stone-50/60 dark:bg-stone-950/40' : undefined
                                }
                              >
                                {row.map((cell, cIdx) => (
                                  <td
                                    key={cIdx}
                                    className={`px-3 py-2 leading-relaxed ${
                                      cIdx === 0
                                        ? 'font-medium text-stone-900 dark:text-stone-100'
                                        : 'text-stone-700 dark:text-stone-300'
                                    }`}
                                  >
                                    {renderRichText(cell)}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Counter-Intuitive Myth vs Reality Checks */}
                    {sec.myths && sec.myths.length > 0 && (
                      <div className="space-y-2 rounded-2xl border border-amber-200/80 bg-amber-50/35 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/15">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>反直觉避坑对照</span>
                        </div>
                        <div className="space-y-2">
                          {sec.myths.map((m, mIdx) => (
                            <div
                              key={mIdx}
                              className="space-y-1 rounded-xl border border-amber-100 bg-white/90 p-2.5 text-xs leading-relaxed dark:border-amber-900/40 dark:bg-stone-900/80"
                            >
                              <div className="text-stone-700 dark:text-stone-300">
                                <span className="mr-1.5 inline-block rounded bg-rose-100 px-1.5 py-0.5 font-semibold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                                  误区
                                </span>
                                {renderRichText(m.mythZh)}
                              </div>
                              <div className="text-stone-800 dark:text-stone-200">
                                <span className="mr-1.5 inline-block rounded bg-emerald-100 px-1.5 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                                  真相
                                </span>
                                {renderRichText(m.realityZh)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Authentic Transcript Quote */}
                    {sec.transcriptQuoteEn && (
                      <blockquote className="rounded-r-xl border-l-4 border-stone-300 bg-stone-50 px-3.5 py-2.5 text-xs italic leading-relaxed text-stone-600 dark:border-stone-700 dark:bg-stone-950/60 dark:text-stone-400">
                        <span className="mr-1.5 not-italic font-semibold text-stone-700 dark:text-stone-300">
                          课堂原声：
                        </span>
                        “{sec.transcriptQuoteEn}”
                      </blockquote>
                    )}

                    {/* Step-by-Step Hands-On Walkthrough (or concise Real World Case fallback) */}
                    {sec.walkthrough ? (
                      <div className="min-w-0 space-y-3 rounded-2xl border border-indigo-200/80 bg-indigo-50/35 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/20">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2 py-0.5 text-[11px] font-semibold text-white dark:bg-indigo-500">
                              <Layers className="h-3 w-3" /> 课堂实操拆解
                            </span>
                            <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                              {renderRichText(sec.walkthrough.titleZh)}
                            </h3>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                            {renderRichText(sec.walkthrough.contextZh)}
                          </p>
                        </div>

                        <div className="space-y-2">
                          {sec.walkthrough.steps.map((st) => (
                            <div
                              key={st.labelZh}
                              className="rounded-xl border border-indigo-100 bg-white/90 p-3 dark:border-indigo-900/40 dark:bg-stone-900/80"
                            >
                              <div className="text-xs font-semibold text-indigo-800 dark:text-indigo-300">
                                {renderRichText(st.labelZh)}
                              </div>
                              <p className="mt-1 text-xs leading-relaxed text-stone-700 dark:text-stone-300 sm:text-[13px]">
                                {renderRichText(st.detailZh)}
                              </p>
                            </div>
                          ))}
                        </div>

                        {sec.walkthrough.codeOrPrompt && (
                          <div className="min-w-0 overflow-hidden rounded-xl border border-stone-200 bg-stone-900 text-stone-100 dark:border-stone-700 dark:bg-stone-950">
                            <div className="flex items-center justify-between gap-2 border-b border-stone-800 px-3 py-2 text-[11px] text-stone-300">
                              <span className="truncate font-medium">
                                {sec.walkthrough.codeOrPrompt.labelZh}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopySnippet(sec.id, sec.walkthrough!.codeOrPrompt!.content)
                                }
                                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-stone-700 bg-stone-800 px-2 py-0.5 text-[11px] font-medium text-stone-200 hover:border-stone-500 hover:bg-stone-700"
                              >
                                {copiedCodeId === sec.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-400" /> 已复制
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" /> 复制
                                  </>
                                )}
                              </button>
                            </div>
                            <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-words p-3 font-mono text-[11px] leading-relaxed text-stone-100 sm:text-xs">
                              {sec.walkthrough.codeOrPrompt.content}
                            </pre>
                          </div>
                        )}

                        <div className="rounded-xl bg-indigo-100/70 px-3 py-2 text-xs leading-relaxed text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-200">
                          <strong>实操要点：</strong>
                          {renderRichText(sec.walkthrough.takeawayZh)}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl bg-stone-50 p-3 text-xs leading-relaxed text-stone-700 dark:bg-stone-950 dark:text-stone-300">
                        <strong className="text-stone-900 dark:text-stone-100">课堂案例：</strong>
                        {renderRichText(sec.realWorldCaseZh)}
                      </div>
                    )}

                    {/* Live Classroom Student Q&As */}
                    {sec.liveQAs && sec.liveQAs.length > 0 && (
                      <div className="space-y-2.5 rounded-2xl border border-teal-200/80 bg-teal-50/30 p-3.5 dark:border-teal-900/50 dark:bg-teal-950/15">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-teal-900 dark:text-teal-300">
                          <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                          <span>课堂现场追问与讲师直答</span>
                        </div>
                        <div className="space-y-2">
                          {sec.liveQAs.map((lqa, qIdx) => (
                            <div
                              key={qIdx}
                              className="space-y-1.5 rounded-xl border border-teal-100 bg-white/90 p-3 text-xs leading-relaxed dark:border-teal-900/40 dark:bg-stone-900/80"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0 flex-1 font-semibold text-stone-900 dark:text-stone-100">
                                  {renderRichText(lqa.questionZh)}
                                </div>
                                {lqa.timestampSec !== null && lqa.timestampSec !== undefined && (
                                  <button
                                    type="button"
                                    onClick={() => handleChapterClick(lqa.timestampSec ?? null)}
                                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-teal-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-teal-800 hover:bg-teal-200 dark:bg-teal-950 dark:text-teal-300"
                                    title="跳转 YouTube 现场问答时间点"
                                  >
                                    <Play className="h-2.5 w-2.5" /> {formatSeconds(lqa.timestampSec)}
                                  </button>
                                )}
                              </div>
                              <p className="text-stone-700 dark:text-stone-300 sm:text-[13px]">
                                <strong className="text-teal-800 dark:text-teal-300">直答：</strong>
                                {renderRichText(lqa.answerZh)}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="rounded-xl border border-rose-200/70 bg-rose-50/40 p-3 text-xs leading-relaxed text-stone-700 dark:border-rose-900/50 dark:bg-rose-950/20 dark:text-stone-300">
                      <strong className="text-stanford dark:text-rose-300">Agent 实战提示：</strong>
                      {renderRichText(sec.agentLensCalloutZh)}
                    </div>

                    {/* Section Footer Quick Links & Mark Read */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3 text-xs dark:border-stone-800">
                      <div className="flex flex-wrap items-center gap-2">
                        {sec.timestampSec !== null && (
                          <button
                            type="button"
                            onClick={() => handleChapterClick(sec.timestampSec)}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 font-medium text-stone-700 hover:border-stanford hover:text-stanford dark:border-stone-700 dark:text-stone-300"
                          >
                            <Play className="h-3 w-3" /> 看这段视频 ({formatSeconds(sec.timestampSec)})
                          </button>
                        )}
                        {primarySlide && (
                          <>
                            <button
                              type="button"
                              onClick={() => openSlideAt(slideStart, 'embed')}
                              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 font-medium text-stone-700 hover:border-stanford hover:text-stanford dark:border-stone-700 dark:text-stone-300"
                            >
                              <Presentation className="h-3 w-3" /> 站内看 PPT 第 {slideStart} 页
                            </button>
                            <a
                              href={targetSlideObj?.viewUrl || primarySlide.viewUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 font-medium text-stone-700 hover:border-stanford hover:text-stanford dark:border-stone-700 dark:text-stone-300"
                            >
                              Google Slides 第 {slideStart} 页 <ExternalLink className="h-3 w-3" />
                            </a>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleSectionRead(lecture.slug, sec.id)}
                        className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 font-medium ${
                          isRead
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'border border-stone-300 text-stone-600 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                        {isRead ? '已读' : '标记已读'}
                      </button>
                    </div>
                  </div>
                )}
              </section>
            );
          })}

          {/* Official Q&A */}
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-800 dark:bg-stone-900">
            <h3 className="mb-3 text-base font-bold">官方 Q&A（中英对照）</h3>
            <div className="space-y-2">
              {lecture.qaBilingual.map((qa, idx) => {
                const open = qaOpenIdx === idx;
                return (
                  <div
                    key={qa.questionEn}
                    className="rounded-xl border border-stone-200 dark:border-stone-800"
                  >
                    <button
                      onClick={() => setQaOpenIdx(open ? null : idx)}
                      className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium hover:bg-stone-50 dark:hover:bg-stone-800/50"
                    >
                      <span>{qa.questionZh}</span>
                      {open ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-stone-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-stone-400" />
                      )}
                    </button>
                    {open && (
                      <div className="border-t border-stone-100 bg-stone-50/70 px-4 py-3 text-xs leading-relaxed text-stone-700 dark:border-stone-800 dark:bg-stone-950/50 dark:text-stone-300">
                        <p>{qa.answerZh}</p>
                        <p className="mt-1.5 font-medium text-stanford dark:text-rose-400">
                          要点：{qa.practicalTakeawayZh}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              onClick={() => {
                markBriefRead(lecture.slug, true);
                setActiveTab('quiz');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="rounded-xl bg-stanford px-5 py-2.5 text-xs font-semibold text-white hover:bg-stanford-dark"
            >
              读完讲义，去做自测题 ({lecture.quiz.length} 题) →
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: Quiz & Simple Notes */}
      {activeTab === 'quiz' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-4 py-3 text-xs dark:border-stone-800 dark:bg-stone-900">
            <span>
              本讲已答对{' '}
              <strong className="font-mono text-stanford dark:text-rose-400">
                {lecMetrics?.quizCorrectCount ?? 0} / {lecture.quiz.length}
              </strong>{' '}
              题
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={wrongOnly}
                onChange={(e) => setWrongOnly(e.target.checked)}
                className="accent-stanford"
              />
              <span>只看错题</span>
            </label>
          </div>

          {visibleQuiz.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 p-6 text-center text-xs text-stone-500 dark:border-stone-700">
              当前没有错题！取消勾选「只看错题」可查看全部题目。
            </div>
          ) : (
            visibleQuiz.map((q, idx) => {
              const attempt = state.quizAttempts[`${lecture.slug}::${q.id}`];
              const draftSel = selectedQuizOptions[q.id] ?? attempt?.selectedIndex;

              return (
                <div
                  key={q.id}
                  className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-800 dark:bg-stone-900"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-semibold leading-relaxed">
                      <span className="mr-2 font-mono text-stanford dark:text-rose-400">
                        Q{idx + 1}.
                      </span>
                      {q.scenarioZh}
                    </div>
                    {attempt && (
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          attempt.isCorrect
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                        }`}
                      >
                        {attempt.isCorrect ? '正确' : '待复习'}
                      </span>
                    )}
                  </div>

                  <div className="mt-3 space-y-2">
                    {q.options.map((opt, optIdx) => {
                      const isPicked = draftSel === optIdx;
                      const showOutcome = Boolean(attempt);
                      const isRightOption = optIdx === q.correctIndex;
                      let cls =
                        'border-stone-200 hover:border-stone-400 dark:border-stone-700 dark:hover:border-stone-500';
                      if (showOutcome && isRightOption) {
                        cls =
                          'border-emerald-500 bg-emerald-50/70 dark:border-emerald-600 dark:bg-emerald-950/30';
                      } else if (showOutcome && isPicked && !isRightOption) {
                        cls = 'border-rose-500 bg-rose-50/70 dark:border-rose-600 dark:bg-rose-950/30';
                      } else if (isPicked) {
                        cls = 'border-stanford bg-rose-50/40 dark:border-rose-400 dark:bg-rose-950/20';
                      }

                      return (
                        <label
                          key={optIdx}
                          className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs ${cls}`}
                        >
                          <input
                            type="radio"
                            name={q.id}
                            checked={isPicked}
                            onChange={() =>
                              setSelectedQuizOptions((prev) => ({ ...prev, [q.id]: optIdx }))
                            }
                            className="mt-0.5 accent-stanford"
                          />
                          <span className="leading-relaxed">{opt}</span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    <button
                      onClick={() => handleSubmitQuizOption(q.id, q.correctIndex)}
                      disabled={draftSel === undefined}
                      className="rounded-lg bg-stanford px-4 py-1.5 text-xs font-medium text-white hover:bg-stanford-dark disabled:opacity-40"
                    >
                      {attempt ? '重选提交' : '提交答案'}
                    </button>
                    <span className="font-mono text-[11px] text-stone-400">{q.sourceRef}</span>
                  </div>

                  {attempt && (
                    <div className="mt-3 rounded-xl bg-stone-50 p-3 text-xs leading-relaxed text-stone-700 dark:bg-stone-950 dark:text-stone-300">
                      <strong>解析：</strong>
                      {q.explanationZh}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {/* Simple Study Note */}
          <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-800 dark:bg-stone-900">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">本讲学习笔记</h3>
              {saveToast && (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  已保存 ✓
                </span>
              )}
            </div>
            <textarea
              rows={4}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder={`记录本讲收获或准备调整的习惯（提示：${lecture.reflectionPrompt.noDelegationPromptZh}）`}
              className="w-full rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs leading-relaxed outline-none focus:border-stanford dark:border-stone-700 dark:bg-stone-950"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                onClick={handleSaveNote}
                className="rounded-xl bg-stanford px-4 py-2 text-xs font-semibold text-white hover:bg-stanford-dark"
              >
                保存笔记
              </button>
            </div>
          </div>

          {/* Linked Assignments Shortcut */}
          {lecture.linkedAssignmentIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-stone-200 bg-white p-4 text-xs dark:border-stone-800 dark:bg-stone-900">
              <span className="font-semibold text-stone-600 dark:text-stone-400">关联作业：</span>
              {lecture.linkedAssignmentIds.map((aid) => {
                const a = curatedAssignmentById.get(aid);
                if (!a) return null;
                return (
                  <button
                    key={aid}
                    onClick={() => onNavigate('/assignments')}
                    className="rounded-lg border border-stone-200 px-3 py-1 font-medium hover:border-stanford hover:text-stanford dark:border-stone-700"
                  >
                    {a.code} · {a.titleZh} →
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Slides Preview Drawer */}
      {slidesDrawerOpen && primarySlide && (() => {
        const activeSlideIdx = targetSlideIndex ?? 1;
        const activeSlide =
          primarySlide.outline.find((o) => o.index === activeSlideIdx) || primarySlide.outline[0];

        return (
          <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs">
            <div
              className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl dark:bg-stone-900"
              role="dialog"
              aria-label="原课件预览"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-5 py-4 dark:border-stone-800">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">
                    L{lecture.lectureNumber} 原课件（{primarySlide.slideCount} 页）
                  </span>
                  {targetSlideIndex !== null && (
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-stanford dark:bg-rose-950 dark:text-rose-300">
                      当前定位：第 {activeSlideIdx} 页
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={activeSlide?.viewUrl || primarySlide.viewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium hover:border-stanford hover:text-stanford dark:border-stone-700"
                  >
                    打开 Google Slides 第 {activeSlideIdx} 页 <ExternalLink className="h-3 w-3" />
                  </a>
                  <button
                    onClick={() => setSlidesDrawerOpen(false)}
                    className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                    aria-label="关闭原课件抽屉"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="flex border-b border-stone-200 px-5 text-xs dark:border-stone-800">
                <button
                  onClick={() => setSlidesDrawerTab('outline')}
                  className={`border-b-2 px-3 py-2.5 font-medium ${
                    slidesDrawerTab === 'outline'
                      ? 'border-stanford text-stanford dark:border-rose-400 dark:text-rose-400'
                      : 'border-transparent text-stone-500'
                  }`}
                >
                  <FileText className="mr-1 inline h-3.5 w-3.5" /> 逐页文本大纲
                </button>
                <button
                  onClick={() => setSlidesDrawerTab('embed')}
                  className={`border-b-2 px-3 py-2.5 font-medium ${
                    slidesDrawerTab === 'embed'
                      ? 'border-stanford text-stanford dark:border-rose-400 dark:text-rose-400'
                      : 'border-transparent text-stone-500'
                  }`}
                >
                  <Presentation className="mr-1 inline h-3.5 w-3.5" /> Slides 嵌入预览
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5">
                {slidesDrawerTab === 'outline' ? (
                  <div className="space-y-2">
                    {primarySlide.outline.map((sl) => {
                      const isTarget = sl.index === activeSlideIdx;
                      return (
                        <div
                          key={sl.index}
                          className={`rounded-xl border p-3 transition ${
                            isTarget
                              ? 'border-stanford bg-rose-50/40 dark:border-rose-400 dark:bg-rose-950/20'
                              : 'border-stone-200 dark:border-stone-800'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0 flex-1 text-xs font-semibold">
                              <span className="mr-2 font-mono text-stone-400">#{sl.index}</span>
                              {sl.title}
                              {isTarget && (
                                <span className="ml-2 rounded bg-stanford px-1.5 py-0.5 text-[10px] font-medium text-white">
                                  当前定位
                                </span>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5 text-[11px]">
                              <button
                                type="button"
                                onClick={() => {
                                  setTargetSlideIndex(sl.index);
                                  setSlidesDrawerTab('embed');
                                }}
                                className="rounded border border-stone-300 px-2 py-0.5 font-medium text-stone-700 hover:border-stanford hover:text-stanford dark:border-stone-700 dark:text-stone-300"
                              >
                                嵌入预览此页
                              </button>
                              {sl.viewUrl && (
                                <a
                                  href={sl.viewUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-0.5 rounded border border-stone-200 px-2 py-0.5 text-stone-600 hover:border-stanford hover:text-stanford dark:border-stone-700 dark:text-stone-400"
                                >
                                  原件 <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                            </div>
                          </div>
                          {sl.excerpt && (
                            <p className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                              {sl.excerpt}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="aspect-[16/10] w-full overflow-hidden rounded-xl border border-stone-200 bg-stone-100 dark:border-stone-800 dark:bg-stone-950">
                      <iframe
                        key={`${lecture.slug}-${activeSlideIdx}-${activeSlide?.pageId || 'base'}`}
                        src={activeSlide?.embedUrl || primarySlide.embedUrl}
                        title={`Slides L${lecture.lectureNumber} Slide ${activeSlideIdx}`}
                        className="h-full w-full"
                        allowFullScreen
                      />
                    </div>

                    <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs dark:border-stone-800 dark:bg-stone-950">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-stone-700 dark:text-stone-200">
                          第 {activeSlideIdx} / {primarySlide.slideCount} 页
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={activeSlideIdx <= 1}
                            onClick={() => setTargetSlideIndex(Math.max(1, activeSlideIdx - 1))}
                            className="inline-flex items-center gap-0.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1 font-medium text-stone-700 disabled:opacity-40 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" /> 上一页
                          </button>
                          <button
                            type="button"
                            disabled={activeSlideIdx >= primarySlide.slideCount}
                            onClick={() =>
                              setTargetSlideIndex(Math.min(primarySlide.slideCount, activeSlideIdx + 1))
                            }
                            className="inline-flex items-center gap-0.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1 font-medium text-stone-700 disabled:opacity-40 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300"
                          >
                            下一页 <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {activeSlide && (
                        <div className="mt-2.5 border-t border-stone-200 pt-2.5 dark:border-stone-800">
                          <div className="font-semibold text-stone-900 dark:text-stone-100">
                            {activeSlide.title}
                          </div>
                          {activeSlide.excerpt && (
                            <p className="mt-1 leading-relaxed text-stone-600 dark:text-stone-400">
                              {activeSlide.excerpt}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
