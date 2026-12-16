import { describe, expect, it } from 'vitest';
import curatedLectures from '../src/data/curated/lectures.json';
import curatedAssignments from '../src/data/curated/assignments.json';
import {
  computeLectureMetrics,
  computeOverallMetrics,
  isAssignmentCompleted,
} from '../src/lib/scoring';
import {
  createDefaultStudyState,
  mergeStudyStates,
} from '../src/lib/storage';
import type { CuratedAssignment, CuratedLecture } from '../src/types/course';

const lectures = curatedLectures as CuratedLecture[];
const assignments = curatedAssignments as CuratedAssignment[];

describe('Simplified Progress & Verification Scoring', () => {
  it('computes lecture progress cleanly from reading (40%), quiz (40%), and video/notes (20%)', () => {
    const state = createDefaultStudyState();
    const lec6 = lectures.find((l) => l.slug === '06-control-ai')!;

    state.lectureProgress['06-control-ai'] = {
      lectureSlug: '06-control-ai',
      briefRead: true,
      sectionsRead: [],
      watchedChapters: [429],
      videoCompleted: false,
      lastReviewedAt: '2026-12-11T00:00:00Z',
      updatedAt: '2026-12-11T00:00:00Z',
    };

    // 3/5 quiz correct -> 0.4 + (3/5)*0.4 + 0.6*0.2 = 0.4 + 0.24 + 0.12 = 76%
    for (const q of lec6.quiz.slice(0, 3)) {
      state.quizAttempts[`06-control-ai::${q.id}`] = {
        lectureSlug: '06-control-ai',
        questionId: q.id,
        selectedIndex: q.correctIndex,
        isCorrect: true,
        attemptsCount: 1,
        nextReviewAt: null,
        updatedAt: '2026-12-11T00:00:00Z',
      };
    }

    const m = computeLectureMetrics(lec6, state);
    expect(m.sectionsReadCount).toBe(lec6.sections.length);
    expect(m.quizCorrectCount).toBe(3);
    expect(m.progressPercent).toBe(76);
    expect(m.completed).toBe(true); // reading 100% + quiz >= 60%
  });

  it('tracks wrong questions and assignment completion cleanly', () => {
    const state = createDefaultStudyState();
    const a7 = assignments.find((a) => a.id === '7-evals')!;

    state.quizAttempts['03-context::l3_q1'] = {
      lectureSlug: '03-context',
      questionId: 'l3_q1',
      selectedIndex: 0,
      isCorrect: false,
      attemptsCount: 1,
      nextReviewAt: null,
      updatedAt: '2026-12-11T00:00:00Z',
    };

    state.assignments['7-evals'] = {
      assignmentId: '7-evals',
      officialChecks: a7.officialSteps.map((s) => s.id),
      upgradeChecks: [],
      status: 'checked_only',
      projectName: '',
      artifactUrl: '',
      artifactSnippet: '',
      measurableImpact: '',
      notes: '',
      updatedAt: '2026-12-11T00:00:00Z',
    };

    expect(isAssignmentCompleted(a7, state.assignments['7-evals'])).toBe(true);

    const overall = computeOverallMetrics(state, lectures, assignments);
    expect(overall.wrongQuestionsCount).toBe(1);
    expect(overall.completedAssignmentsCount).toBe(1);
    expect(overall.totalQuizQuestions).toBe(45);
  });

  it('merges local and cloud study states non-destructively', () => {
    const local = createDefaultStudyState();
    local.lectureProgress['01-welcome'] = {
      lectureSlug: '01-welcome',
      briefRead: true,
      sectionsRead: ['l1_s1'],
      watchedChapters: [539],
      videoCompleted: false,
      lastReviewedAt: '2026-12-10T00:00:00Z',
      updatedAt: '2026-12-10T00:00:00Z',
    };

    const cloud = createDefaultStudyState();
    cloud.profile.inviteVerified = true;
    cloud.lectureProgress['01-welcome'] = {
      lectureSlug: '01-welcome',
      briefRead: false,
      sectionsRead: ['l1_s2'],
      watchedChapters: [3298],
      videoCompleted: true,
      lastReviewedAt: '2026-12-11T00:00:00Z',
      updatedAt: '2026-12-11T00:00:00Z',
    };

    const merged = mergeStudyStates(local, cloud);
    expect(merged.profile.inviteVerified).toBe(true);
    expect(merged.lectureProgress['01-welcome'].briefRead).toBe(true);
    expect(merged.lectureProgress['01-welcome'].videoCompleted).toBe(true);
    expect(merged.lectureProgress['01-welcome'].sectionsRead).toEqual(['l1_s1', 'l1_s2']);
  });
});
