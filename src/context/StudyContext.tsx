import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  curatedAssignmentById,
  curatedAssignments,
  curatedLectures,
} from '../lib/courseData';
import { computeOverallMetrics, countMeaningfulChars } from '../lib/scoring';
import {
  hasSubstantialLocalData,
  loadLocalStudyState,
  mergeStudyStates,
  saveLocalStudyState,
  THEME_STORAGE_KEY,
} from '../lib/storage';
import {
  fetchCloudStudyState,
  isSupabaseConfigured,
  pushFullStateToCloud,
  redeemInviteCode,
  signOutCloud,
  supabase,
  syncAssignmentCloud,
  syncLectureProgressCloud,
  syncProfileCloud,
  syncQuizAttemptCloud,
  syncReflectionCloud,
} from '../lib/supabase';
import type {
  AssignmentSubmissionState,
  LectureProgressState,
  OverallMetrics,
  ReflectionState,
  StudyState,
  UserProfileState,
} from '../types/study';

export type AuthMode = 'guest' | 'awaiting_invite' | 'cloud_verified';
export type ThemeMode = 'light' | 'dark';

interface StudyContextValue {
  state: StudyState;
  metrics: OverallMetrics;
  theme: ThemeMode;
  toggleTheme: () => void;
  authMode: AuthMode;
  cloudUser: User | null;
  cloudLoading: boolean;
  pendingLocalMerge: StudyState | null;
  confirmMergeLocalToCloud: () => Promise<void>;
  dismissPendingMerge: () => void;
  submitInviteCode: (code: string) => Promise<{ ok: boolean; error?: string }>;
  handleSignOut: () => Promise<void>;
  updateProfile: (patch: Partial<UserProfileState>) => void;
  toggleSectionRead: (lectureSlug: string, sectionId: string) => void;
  markBriefRead: (lectureSlug: string, read: boolean) => void;
  markChapterWatched: (lectureSlug: string, startSeconds: number) => void;
  toggleVideoCompleted: (lectureSlug: string) => void;
  recordQuizAttempt: (lectureSlug: string, questionId: string, selectedIndex: number, isCorrect: boolean) => void;
  saveReflection: (lectureSlug: string, patch: Partial<ReflectionState>) => void;
  updateAssignment: (assignmentId: string, patch: Partial<AssignmentSubmissionState>) => void;
}

const StudyContext = createContext<StudyContextValue | null>(null);

function createEmptyLectureProgress(lectureSlug: string, now: string): LectureProgressState {
  return {
    lectureSlug,
    briefRead: false,
    sectionsRead: [],
    watchedChapters: [],
    videoCompleted: false,
    lastReviewedAt: now,
    updatedAt: now,
  };
}

export const StudyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<StudyState>(() => loadLocalStudyState());
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
      return 'dark';
    }
    return 'light';
  });
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudLoading, setCloudLoading] = useState<boolean>(isSupabaseConfigured);
  const [pendingLocalMerge, setPendingLocalMerge] = useState<StudyState | null>(null);
  const lastCloudPullRef = useRef<number>(0);

  const authMode: AuthMode = useMemo(() => {
    if (!cloudUser) return 'guest';
    return state.profile.inviteVerified ? 'cloud_verified' : 'awaiting_invite';
  }, [cloudUser, state.profile.inviteVerified]);

  const loadUserCloudState = useCallback(async (user: User) => {
    setCloudLoading(true);
    try {
      const localSnapshot = loadLocalStudyState();
      const { state: cloudState, inviteVerified } = await fetchCloudStudyState(user);
      lastCloudPullRef.current = Date.now();
      if (inviteVerified && hasSubstantialLocalData(localSnapshot)) {
        setPendingLocalMerge(localSnapshot);
      }
      setState(cloudState);
    } finally {
      setCloudLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!supabase || !cloudUser || !state.profile.inviteVerified) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastCloudPullRef.current < 15_000) return;
      lastCloudPullRef.current = now;
      fetchCloudStudyState(cloudUser)
        .then(({ state: cloudState, error }) => {
          if (!error) {
            setState(cloudState);
          }
        })
        .catch(() => {});
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [cloudUser, state.profile.inviteVerified]);

  useEffect(() => {
    if (!supabase) {
      setCloudLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const user = data.session?.user ?? null;
      setCloudUser(user);
      if (user) {
        loadUserCloudState(user);
      } else {
        setCloudLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user ?? null;
      setCloudUser(user);
      if (user) {
        loadUserCloudState(user);
      } else {
        setPendingLocalMerge(null);
        setState(loadLocalStudyState());
        setCloudLoading(false);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadUserCloudState]);

  const persistState = useCallback(
    (updater: (prev: StudyState) => StudyState) => {
      setState((prev) => {
        const next = updater(prev);
        if (!cloudUser) {
          saveLocalStudyState(next);
        }
        return next;
      });
    },
    [cloudUser]
  );

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next === 'dark');
      }
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      }
      return next;
    });
  }, []);

  const submitInviteCode = useCallback(
    async (code: string) => {
      if (!cloudUser) return { ok: false, error: '请先登录后再输入好友邀请码。' };
      const res = await redeemInviteCode(code);
      if (res.ok) {
        await loadUserCloudState(cloudUser);
      }
      return { ok: res.ok, error: res.error };
    },
    [cloudUser, loadUserCloudState]
  );

  const confirmMergeLocalToCloud = useCallback(async () => {
    if (!cloudUser || !pendingLocalMerge || !state.profile.inviteVerified) return;
    const merged = mergeStudyStates(pendingLocalMerge, state);
    merged.profile.inviteVerified = true;
    setState(merged);
    await pushFullStateToCloud(cloudUser.id, merged);
    setPendingLocalMerge(null);
  }, [cloudUser, pendingLocalMerge, state]);

  const dismissPendingMerge = useCallback(() => {
    setPendingLocalMerge(null);
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutCloud();
    setCloudUser(null);
    setPendingLocalMerge(null);
    setState(loadLocalStudyState());
  }, []);

  const updateProfile = useCallback(
    (patch: Partial<UserProfileState>) => {
      persistState((prev) => {
        const nextProfile = { ...prev.profile, ...patch };
        if (cloudUser && prev.profile.inviteVerified) {
          syncProfileCloud(cloudUser.id, nextProfile).catch(console.error);
        }
        return { ...prev, profile: nextProfile };
      });
    },
    [cloudUser, persistState]
  );

  const updateLectureProgress = useCallback(
    (lectureSlug: string, mutator: (cur: LectureProgressState, now: string) => LectureProgressState) => {
      const now = new Date().toISOString();
      persistState((prev) => {
        const cur = prev.lectureProgress[lectureSlug] || createEmptyLectureProgress(lectureSlug, now);
        const nextLp = mutator(cur, now);
        if (cloudUser && prev.profile.inviteVerified) {
          syncLectureProgressCloud(cloudUser.id, nextLp).catch(console.error);
        }
        return {
          ...prev,
          lectureProgress: { ...prev.lectureProgress, [lectureSlug]: nextLp },
        };
      });
    },
    [cloudUser, persistState]
  );

  const toggleSectionRead = useCallback(
    (lectureSlug: string, sectionId: string) => {
      updateLectureProgress(lectureSlug, (cur, now) => {
        const exists = cur.sectionsRead.includes(sectionId);
        return {
          ...cur,
          sectionsRead: exists
            ? cur.sectionsRead.filter((id) => id !== sectionId)
            : [...cur.sectionsRead, sectionId],
          lastReviewedAt: now,
          updatedAt: now,
        };
      });
    },
    [updateLectureProgress]
  );

  const markBriefRead = useCallback(
    (lectureSlug: string, read: boolean) => {
      updateLectureProgress(lectureSlug, (cur, now) => ({
        ...cur,
        briefRead: read,
        lastReviewedAt: now,
        updatedAt: now,
      }));
    },
    [updateLectureProgress]
  );

  const markChapterWatched = useCallback(
    (lectureSlug: string, startSeconds: number) => {
      updateLectureProgress(lectureSlug, (cur, now) => ({
        ...cur,
        watchedChapters: cur.watchedChapters.includes(startSeconds)
          ? cur.watchedChapters
          : [...cur.watchedChapters, startSeconds],
        lastReviewedAt: now,
        updatedAt: now,
      }));
    },
    [updateLectureProgress]
  );

  const toggleVideoCompleted = useCallback(
    (lectureSlug: string) => {
      updateLectureProgress(lectureSlug, (cur, now) => ({
        ...cur,
        videoCompleted: !cur.videoCompleted,
        lastReviewedAt: now,
        updatedAt: now,
      }));
    },
    [updateLectureProgress]
  );

  const recordQuizAttempt = useCallback(
    (lectureSlug: string, questionId: string, selectedIndex: number, isCorrect: boolean) => {
      const nowMs = Date.now();
      const now = new Date(nowMs).toISOString();
      const threeDaysLater = new Date(nowMs + 3 * 86_400_000).toISOString();
      const key = `${lectureSlug}::${questionId}`;

      persistState((prev) => {
        const prevAttempt = prev.quizAttempts[key];
        const nextAttempt = {
          lectureSlug,
          questionId,
          selectedIndex,
          isCorrect,
          attemptsCount: (prevAttempt?.attemptsCount || 0) + 1,
          nextReviewAt: isCorrect ? null : threeDaysLater,
          updatedAt: now,
        };

        const curLp = prev.lectureProgress[lectureSlug] || createEmptyLectureProgress(lectureSlug, now);
        const nextLp = { ...curLp, lastReviewedAt: now, updatedAt: now };

        if (cloudUser && prev.profile.inviteVerified) {
          syncQuizAttemptCloud(cloudUser.id, nextAttempt).catch(console.error);
          syncLectureProgressCloud(cloudUser.id, nextLp).catch(console.error);
        }

        return {
          ...prev,
          quizAttempts: { ...prev.quizAttempts, [key]: nextAttempt },
          lectureProgress: { ...prev.lectureProgress, [lectureSlug]: nextLp },
        };
      });
    },
    [cloudUser, persistState]
  );

  const saveReflection = useCallback(
    (lectureSlug: string, patch: Partial<ReflectionState>) => {
      const now = new Date().toISOString();
      persistState((prev) => {
        const cur = prev.reflections[lectureSlug] || {
          lectureSlug,
          oldHabit: '',
          newFramework: '',
          noDelegationBoundary: '',
          updatedAt: now,
        };
        const nextRefl: ReflectionState = {
          ...cur,
          ...patch,
          lectureSlug,
          updatedAt: now,
        };
        if (cloudUser && prev.profile.inviteVerified) {
          syncReflectionCloud(cloudUser.id, nextRefl).catch(console.error);
        }
        return {
          ...prev,
          reflections: { ...prev.reflections, [lectureSlug]: nextRefl },
        };
      });
    },
    [cloudUser, persistState]
  );

  const updateAssignment = useCallback(
    (assignmentId: string, patch: Partial<AssignmentSubmissionState>) => {
      const now = new Date().toISOString();
      persistState((prev) => {
        const cur = prev.assignments[assignmentId] || {
          assignmentId,
          officialChecks: [],
          upgradeChecks: [],
          status: 'not_started',
          projectName: '',
          artifactUrl: '',
          artifactSnippet: '',
          measurableImpact: '',
          notes: '',
          updatedAt: now,
        };
        const merged: AssignmentSubmissionState = {
          ...cur,
          ...patch,
          assignmentId,
          updatedAt: now,
        };

        const curated = curatedAssignmentById.get(assignmentId);
        const officialDone =
          curated && merged.officialChecks.length >= curated.officialSteps.length;
        const hasAnyCheck =
          merged.officialChecks.length > 0 || merged.upgradeChecks.length > 0;
        const hasPractice =
          countMeaningfulChars(merged.projectName) >= 2 ||
          countMeaningfulChars(merged.artifactUrl) >= 5 ||
          countMeaningfulChars(merged.notes) >= 6;

        if (hasPractice && officialDone) {
          merged.status = 'verified_transfer';
        } else if (officialDone || hasPractice) {
          merged.status = 'checked_only';
        } else if (hasAnyCheck) {
          merged.status = 'in_progress';
        } else {
          merged.status = 'not_started';
        }

        if (cloudUser && prev.profile.inviteVerified) {
          syncAssignmentCloud(cloudUser.id, merged).catch(console.error);
        }
        return {
          ...prev,
          assignments: { ...prev.assignments, [assignmentId]: merged },
        };
      });
    },
    [cloudUser, persistState]
  );

  const metrics = useMemo(
    () => computeOverallMetrics(state, curatedLectures, curatedAssignments),
    [state]
  );

  return (
    <StudyContext.Provider
      value={{
        state,
        metrics,
        theme,
        toggleTheme,
        authMode,
        cloudUser,
        cloudLoading,
        pendingLocalMerge,
        confirmMergeLocalToCloud,
        dismissPendingMerge,
        submitInviteCode,
        handleSignOut,
        updateProfile,
        toggleSectionRead,
        markBriefRead,
        markChapterWatched,
        toggleVideoCompleted,
        recordQuizAttempt,
        saveReflection,
        updateAssignment,
      }}
    >
      {children}
    </StudyContext.Provider>
  );
};

export function useStudy(): StudyContextValue {
  const ctx = useContext(StudyContext);
  if (!ctx) throw new Error('useStudy must be used inside StudyProvider');
  return ctx;
}
