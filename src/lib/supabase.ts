import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type {
  AssignmentSubmissionState,
  LectureProgressState,
  QuizAttemptState,
  ReflectionState,
  StudyState,
  UserProfileState,
} from '../types/study';
import { createDefaultStudyState } from './storage';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';
export const isGitHubOAuthEnabled =
  (import.meta.env.VITE_ENABLE_GITHUB_OAUTH as string | undefined) === 'true';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export async function signInWithEmailOtp(email: string): Promise<{ error: string | null }> {
  if (!supabase) return { error: '当前未配置 Supabase，处于本地游客模式。' };
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: {
      emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
    },
  });
  return { error: error ? error.message : null };
}

export async function verifyEmailOtpCode(
  email: string,
  token: string
): Promise<{ error: string | null }> {
  if (!supabase) return { error: '当前未配置 Supabase。' };
  const { error } = await supabase.auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: 'email',
  });
  return { error: error ? error.message : null };
}

export async function signInWithGitHub(): Promise<{ error: string | null }> {
  if (!supabase) return { error: '当前未配置 Supabase。' };
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'github',
    options: {
      redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
    },
  });
  return { error: error ? error.message : null };
}

export async function signOutCloud(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function redeemInviteCode(
  rawCode: string
): Promise<{ ok: boolean; error?: string; label?: string }> {
  if (!supabase) return { ok: false, error: '未配置 Supabase' };
  const { data, error } = await supabase.rpc('redeem_invite_code', {
    raw_code: rawCode.trim(),
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  const res = (data || {}) as { ok?: boolean; error?: string; label?: string };
  return {
    ok: Boolean(res.ok),
    error: res.error,
    label: res.label,
  };
}

export async function fetchCloudStudyState(user: User): Promise<{
  state: StudyState;
  inviteVerified: boolean;
  error?: string;
}> {
  const empty = createDefaultStudyState();
  if (!supabase) return { state: empty, inviteVerified: false, error: 'Supabase not configured' };

  const [profRes, lecRes, quizRes, reflRes, assignRes] = await Promise.all([
    supabase.from('user_profiles').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('lecture_progress').select('*').eq('user_id', user.id),
    supabase.from('quiz_attempts').select('*').eq('user_id', user.id),
    supabase.from('reflections').select('*').eq('user_id', user.id),
    supabase.from('assignment_submissions').select('*').eq('user_id', user.id),
  ]);

  if (profRes.error) {
    return { state: empty, inviteVerified: false, error: profRes.error.message };
  }

  let inviteVerified = Boolean(profRes.data?.invite_verified);

  if (!profRes.data) {
    await supabase.from('user_profiles').upsert({
      user_id: user.id,
      display_name: user.email?.split('@')[0] || '学习者',
    });
    inviteVerified = false;
  }

  const state = createDefaultStudyState();
  if (profRes.data) {
    state.profile = {
      displayName: profRes.data.display_name || user.email?.split('@')[0] || '学习者',
      inviteVerified,
    };
  }

  for (const row of lecRes.data || []) {
    state.lectureProgress[row.lecture_slug] = {
      lectureSlug: row.lecture_slug,
      briefRead: Boolean(row.brief_read),
      sectionsRead: Array.isArray(row.sections_read) ? row.sections_read : [],
      watchedChapters: Array.isArray(row.watched_chapters) ? row.watched_chapters : [],
      videoCompleted: Boolean(row.video_completed),
      lastReviewedAt: row.last_reviewed_at,
      updatedAt: row.updated_at,
    };
  }

  for (const row of quizRes.data || []) {
    const key = `${row.lecture_slug}::${row.question_id}`;
    state.quizAttempts[key] = {
      lectureSlug: row.lecture_slug,
      questionId: row.question_id,
      selectedIndex: row.selected_index,
      isCorrect: Boolean(row.is_correct),
      attemptsCount: row.attempts_count || 1,
      nextReviewAt: row.next_review_at,
      updatedAt: row.updated_at,
    };
  }

  for (const row of reflRes.data || []) {
    state.reflections[row.lecture_slug] = {
      lectureSlug: row.lecture_slug,
      oldHabit: row.old_habit || '',
      newFramework: row.new_framework || '',
      noDelegationBoundary: row.no_delegation_boundary || '',
      updatedAt: row.updated_at,
    };
  }

  for (const row of assignRes.data || []) {
    state.assignments[row.assignment_id] = {
      assignmentId: row.assignment_id,
      officialChecks: Array.isArray(row.official_checks) ? row.official_checks : [],
      upgradeChecks: Array.isArray(row.upgrade_checks) ? row.upgrade_checks : [],
      status: row.status || 'not_started',
      projectName: row.project_name || '',
      artifactUrl: row.artifact_url || '',
      artifactSnippet: row.artifact_snippet || '',
      measurableImpact: row.measurable_impact || '',
      notes: row.notes || '',
      updatedAt: row.updated_at,
    };
  }

  return { state, inviteVerified };
}

export async function pushFullStateToCloud(userId: string, state: StudyState): Promise<void> {
  if (!supabase) return;

  await supabase.from('user_profiles').upsert({
    user_id: userId,
    display_name: state.profile.displayName,
    updated_at: new Date().toISOString(),
  });

  const lecRows = Object.values(state.lectureProgress).map((lp) => ({
    user_id: userId,
    lecture_slug: lp.lectureSlug,
    brief_read: lp.briefRead,
    sections_read: lp.sectionsRead,
    watched_chapters: lp.watchedChapters,
    video_completed: lp.videoCompleted,
    last_reviewed_at: lp.lastReviewedAt,
    updated_at: lp.updatedAt || new Date().toISOString(),
  }));
  if (lecRows.length > 0) {
    await supabase.from('lecture_progress').upsert(lecRows);
  }

  const quizRows = Object.values(state.quizAttempts).map((qa) => ({
    user_id: userId,
    lecture_slug: qa.lectureSlug,
    question_id: qa.questionId,
    selected_index: qa.selectedIndex,
    is_correct: qa.isCorrect,
    attempts_count: qa.attemptsCount,
    next_review_at: qa.nextReviewAt,
    updated_at: qa.updatedAt || new Date().toISOString(),
  }));
  if (quizRows.length > 0) {
    await supabase.from('quiz_attempts').upsert(quizRows);
  }

  const reflRows = Object.values(state.reflections).map((r) => ({
    user_id: userId,
    lecture_slug: r.lectureSlug,
    old_habit: r.oldHabit,
    new_framework: r.newFramework,
    no_delegation_boundary: r.noDelegationBoundary,
    updated_at: r.updatedAt || new Date().toISOString(),
  }));
  if (reflRows.length > 0) {
    await supabase.from('reflections').upsert(reflRows);
  }

  const assignRows = Object.values(state.assignments).map((a) => ({
    user_id: userId,
    assignment_id: a.assignmentId,
    official_checks: a.officialChecks,
    upgrade_checks: a.upgradeChecks,
    status: a.status,
    project_name: a.projectName,
    artifact_url: a.artifactUrl,
    artifact_snippet: a.artifactSnippet,
    measurable_impact: a.measurableImpact,
    notes: a.notes,
    updated_at: a.updatedAt || new Date().toISOString(),
  }));
  if (assignRows.length > 0) {
    await supabase.from('assignment_submissions').upsert(assignRows);
  }
}

export async function syncProfileCloud(userId: string, profile: UserProfileState): Promise<void> {
  if (!supabase || !profile.inviteVerified) return;
  await supabase.from('user_profiles').upsert({
    user_id: userId,
    display_name: profile.displayName,
    updated_at: new Date().toISOString(),
  });
}

export async function syncLectureProgressCloud(
  userId: string,
  lp: LectureProgressState
): Promise<void> {
  if (!supabase) return;
  await supabase.from('lecture_progress').upsert({
    user_id: userId,
    lecture_slug: lp.lectureSlug,
    brief_read: lp.briefRead,
    sections_read: lp.sectionsRead,
    watched_chapters: lp.watchedChapters,
    video_completed: lp.videoCompleted,
    last_reviewed_at: lp.lastReviewedAt,
    updated_at: lp.updatedAt,
  });
}

export async function syncQuizAttemptCloud(
  userId: string,
  qa: QuizAttemptState
): Promise<void> {
  if (!supabase) return;
  await supabase.from('quiz_attempts').upsert({
    user_id: userId,
    lecture_slug: qa.lectureSlug,
    question_id: qa.questionId,
    selected_index: qa.selectedIndex,
    is_correct: qa.isCorrect,
    attempts_count: qa.attemptsCount,
    next_review_at: qa.nextReviewAt,
    updated_at: qa.updatedAt,
  });
}

export async function syncReflectionCloud(userId: string, r: ReflectionState): Promise<void> {
  if (!supabase) return;
  await supabase.from('reflections').upsert({
    user_id: userId,
    lecture_slug: r.lectureSlug,
    old_habit: r.oldHabit,
    new_framework: r.newFramework,
    no_delegation_boundary: r.noDelegationBoundary,
    updated_at: r.updatedAt,
  });
}

export async function syncAssignmentCloud(
  userId: string,
  a: AssignmentSubmissionState
): Promise<void> {
  if (!supabase) return;
  await supabase.from('assignment_submissions').upsert({
    user_id: userId,
    assignment_id: a.assignmentId,
    official_checks: a.officialChecks,
    upgrade_checks: a.upgradeChecks,
    status: a.status,
    project_name: a.projectName,
    artifact_url: a.artifactUrl,
    artifact_snippet: a.artifactSnippet,
    measurable_impact: a.measurableImpact,
    notes: a.notes,
    updated_at: a.updatedAt,
  });
}
