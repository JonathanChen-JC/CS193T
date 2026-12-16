import type { StudyState } from '../types/study';

export const STUDY_STATE_STORAGE_KEY = 'cs193t_study_state_v1';
export const THEME_STORAGE_KEY = 'cs193t_theme';

export function createDefaultStudyState(): StudyState {
  return {
    schemaVersion: 1,
    profile: {
      displayName: '学习者',
      inviteVerified: false,
    },
    lectureProgress: {},
    quizAttempts: {},
    reflections: {},
    assignments: {},
  };
}

export function normalizeStudyState(raw: unknown): StudyState {
  const base = createDefaultStudyState();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  if (obj.profile && typeof obj.profile === 'object') {
    const p = obj.profile as Record<string, unknown>;
    base.profile = {
      displayName:
        typeof p.displayName === 'string' && p.displayName.trim()
          ? p.displayName
          : base.profile.displayName,
      inviteVerified: Boolean(p.inviteVerified),
    };
  }

  if (obj.lectureProgress && typeof obj.lectureProgress === 'object') {
    base.lectureProgress = obj.lectureProgress as StudyState['lectureProgress'];
  }
  if (obj.quizAttempts && typeof obj.quizAttempts === 'object') {
    base.quizAttempts = obj.quizAttempts as StudyState['quizAttempts'];
  }
  if (obj.reflections && typeof obj.reflections === 'object') {
    base.reflections = obj.reflections as StudyState['reflections'];
  }
  if (obj.assignments && typeof obj.assignments === 'object') {
    base.assignments = obj.assignments as StudyState['assignments'];
  }

  return base;
}

export function loadLocalStudyState(): StudyState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultStudyState();
  }
  try {
    const raw = window.localStorage.getItem(STUDY_STATE_STORAGE_KEY);
    if (!raw) return createDefaultStudyState();
    return normalizeStudyState(JSON.parse(raw));
  } catch {
    return createDefaultStudyState();
  }
}

export function saveLocalStudyState(state: StudyState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STUDY_STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function hasSubstantialLocalData(state: StudyState): boolean {
  return (
    Object.keys(state.lectureProgress).length > 0 ||
    Object.keys(state.quizAttempts).length > 0 ||
    Object.keys(state.reflections).length > 0 ||
    Object.keys(state.assignments).length > 0
  );
}

function isNewer(aIso?: string | null, bIso?: string | null): boolean {
  const aMs = aIso ? new Date(aIso).getTime() : 0;
  const bMs = bIso ? new Date(bIso).getTime() : 0;
  return (Number.isNaN(aMs) ? 0 : aMs) >= (Number.isNaN(bMs) ? 0 : bMs);
}

export function mergeStudyStates(local: StudyState, cloud: StudyState): StudyState {
  const merged = createDefaultStudyState();
  merged.profile = {
    displayName:
      cloud.profile.displayName !== '学习者' ? cloud.profile.displayName : local.profile.displayName,
    inviteVerified: cloud.profile.inviteVerified || local.profile.inviteVerified,
  };

  // Lecture Progress: union completed items + take latest timestamp
  const allLecSlugs = new Set([
    ...Object.keys(local.lectureProgress),
    ...Object.keys(cloud.lectureProgress),
  ]);
  for (const slug of allLecSlugs) {
    const l = local.lectureProgress[slug];
    const c = cloud.lectureProgress[slug];
    if (!l) merged.lectureProgress[slug] = c;
    else if (!c) merged.lectureProgress[slug] = l;
    else {
      merged.lectureProgress[slug] = {
        lectureSlug: slug,
        briefRead: l.briefRead || c.briefRead,
        sectionsRead: Array.from(new Set([...(l.sectionsRead || []), ...(c.sectionsRead || [])])),
        watchedChapters: Array.from(
          new Set([...(l.watchedChapters || []), ...(c.watchedChapters || [])])
        ),
        videoCompleted: l.videoCompleted || c.videoCompleted,
        lastReviewedAt: isNewer(l.lastReviewedAt, c.lastReviewedAt)
          ? l.lastReviewedAt
          : c.lastReviewedAt,
        updatedAt: isNewer(l.updatedAt, c.updatedAt) ? l.updatedAt : c.updatedAt,
      };
    }
  }

  // Quiz Attempts: keep newer attempt
  const allQuizKeys = new Set([
    ...Object.keys(local.quizAttempts),
    ...Object.keys(cloud.quizAttempts),
  ]);
  for (const key of allQuizKeys) {
    const l = local.quizAttempts[key];
    const c = cloud.quizAttempts[key];
    if (!l) merged.quizAttempts[key] = c;
    else if (!c) merged.quizAttempts[key] = l;
    else {
      merged.quizAttempts[key] = isNewer(l.updatedAt, c.updatedAt) ? l : c;
    }
  }

  // Reflections: keep newer
  const allReflSlugs = new Set([
    ...Object.keys(local.reflections),
    ...Object.keys(cloud.reflections),
  ]);
  for (const slug of allReflSlugs) {
    const l = local.reflections[slug];
    const c = cloud.reflections[slug];
    if (!l) merged.reflections[slug] = c;
    else if (!c) merged.reflections[slug] = l;
    else {
      merged.reflections[slug] = isNewer(l.updatedAt, c.updatedAt) ? l : c;
    }
  }

  // Assignments: keep newer
  const allAssignIds = new Set([
    ...Object.keys(local.assignments),
    ...Object.keys(cloud.assignments),
  ]);
  for (const id of allAssignIds) {
    const l = local.assignments[id];
    const c = cloud.assignments[id];
    if (!l) merged.assignments[id] = c;
    else if (!c) merged.assignments[id] = l;
    else {
      merged.assignments[id] = isNewer(l.updatedAt, c.updatedAt) ? l : c;
    }
  }

  return merged;
}
