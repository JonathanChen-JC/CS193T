import type { CuratedAssignment, CuratedLecture } from '../types/course';
import type {
  AssignmentSubmissionState,
  LectureMetrics,
  OverallMetrics,
  StudyState,
} from '../types/study';

export function countMeaningfulChars(text: string): number {
  return String(text || '').replace(/\s+/g, '').length;
}

export function isAssignmentCompleted(
  assignment: CuratedAssignment,
  sub: AssignmentSubmissionState | undefined
): boolean {
  if (!sub) return false;
  if (sub.status === 'checked_only' || sub.status === 'verified_transfer') return true;
  const allOfficialDone =
    assignment.officialSteps.length > 0 &&
    sub.officialChecks.length >= assignment.officialSteps.length;
  const hasPracticeRecord =
    countMeaningfulChars(sub.projectName) >= 2 ||
    countMeaningfulChars(sub.artifactUrl) >= 5 ||
    countMeaningfulChars(sub.notes) >= 6;
  return allOfficialDone || hasPracticeRecord;
}

export function computeLectureMetrics(
  lecture: CuratedLecture,
  state: StudyState
): LectureMetrics {
  const lp = state.lectureProgress[lecture.slug];
  const refl = state.reflections[lecture.slug];

  const sectionsTotalCount = lecture.sections.length;
  const sectionsReadCount = lp?.briefRead
    ? sectionsTotalCount
    : Math.min(sectionsTotalCount, lp?.sectionsRead?.length || 0);
  const readingRatio =
    sectionsTotalCount > 0 ? sectionsReadCount / sectionsTotalCount : 0;

  const quizTotalCount = lecture.quiz.length;
  let quizCorrectCount = 0;
  const quizWrongIds: string[] = [];

  for (const q of lecture.quiz) {
    const attempt = state.quizAttempts[`${lecture.slug}::${q.id}`];
    if (attempt?.isCorrect) {
      quizCorrectCount += 1;
    } else if (attempt && !attempt.isCorrect) {
      quizWrongIds.push(q.id);
    }
  }
  const quizRatio = quizTotalCount > 0 ? quizCorrectCount / quizTotalCount : 0;

  const hasNote =
    countMeaningfulChars(refl?.newFramework || '') > 0 ||
    countMeaningfulChars(refl?.oldHabit || '') > 0 ||
    countMeaningfulChars(refl?.noDelegationBoundary || '') > 0;

  const videoWatched = Boolean(lp?.videoCompleted || (lp?.watchedChapters?.length || 0) > 0);
  const videoOrNoteRatio = videoWatched && hasNote ? 1 : videoWatched || hasNote ? 0.6 : 0;

  // Transparent progress: Reading 40% + Quiz 40% + Video/Notes 20%
  const progressPercent = Math.round(
    (readingRatio * 0.4 + quizRatio * 0.4 + videoOrNoteRatio * 0.2) * 100
  );

  const completed =
    progressPercent >= 80 || (readingRatio >= 1 && quizRatio >= 0.6);

  return {
    lectureSlug: lecture.slug,
    lectureNumber: lecture.lectureNumber,
    sectionsReadCount,
    sectionsTotalCount,
    quizCorrectCount,
    quizTotalCount,
    quizWrongIds,
    hasNote,
    videoWatched,
    progressPercent,
    completed,
  };
}

export function computeOverallMetrics(
  state: StudyState,
  lectures: CuratedLecture[],
  assignments: CuratedAssignment[]
): OverallMetrics {
  const perLecture: Record<string, LectureMetrics> = {};
  let progressSum = 0;
  let completedLecturesCount = 0;
  let totalQuizCorrect = 0;
  let totalQuizQuestions = 0;
  let wrongQuestionsCount = 0;

  for (const lec of lectures) {
    const m = computeLectureMetrics(lec, state);
    perLecture[lec.slug] = m;
    progressSum += m.progressPercent;
    if (m.completed) completedLecturesCount += 1;
    totalQuizCorrect += m.quizCorrectCount;
    totalQuizQuestions += m.quizTotalCount;
    wrongQuestionsCount += m.quizWrongIds.length;
  }

  const totalLecturesCount = lectures.length;
  const overallProgressPercent =
    totalLecturesCount > 0 ? Math.round(progressSum / totalLecturesCount) : 0;
  const quizAccuracyPercent =
    totalQuizQuestions > 0 ? Math.round((totalQuizCorrect / totalQuizQuestions) * 100) : 0;

  let completedAssignmentsCount = 0;
  for (const a of assignments) {
    if (isAssignmentCompleted(a, state.assignments[a.id])) {
      completedAssignmentsCount += 1;
    }
  }

  return {
    completedLecturesCount,
    totalLecturesCount,
    overallProgressPercent,
    totalQuizCorrect,
    totalQuizQuestions,
    quizAccuracyPercent,
    wrongQuestionsCount,
    completedAssignmentsCount,
    totalAssignmentsCount: assignments.length,
    perLecture,
  };
}
