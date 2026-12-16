export type AssignmentStatus =
  | 'not_started'
  | 'in_progress'
  | 'checked_only'
  | 'verified_transfer';

export interface UserProfileState {
  displayName: string;
  inviteVerified: boolean;
}

export interface LectureProgressState {
  lectureSlug: string;
  briefRead: boolean;
  sectionsRead: string[];
  watchedChapters: number[];
  videoCompleted: boolean;
  lastReviewedAt: string | null;
  updatedAt: string;
}

export interface QuizAttemptState {
  lectureSlug: string;
  questionId: string;
  selectedIndex: number;
  isCorrect: boolean;
  attemptsCount: number;
  nextReviewAt: string | null;
  updatedAt: string;
}

export interface ReflectionState {
  lectureSlug: string;
  oldHabit: string;
  newFramework: string;
  noDelegationBoundary: string;
  updatedAt: string;
}

export interface AssignmentSubmissionState {
  assignmentId: string;
  officialChecks: string[];
  upgradeChecks: string[];
  status: AssignmentStatus;
  projectName: string;
  artifactUrl: string;
  artifactSnippet: string;
  measurableImpact: string;
  notes: string;
  updatedAt: string;
}

export interface StudyState {
  schemaVersion: 1;
  profile: UserProfileState;
  lectureProgress: Record<string, LectureProgressState>;
  quizAttempts: Record<string, QuizAttemptState>; // key: `${lectureSlug}::${questionId}`
  reflections: Record<string, ReflectionState>;
  assignments: Record<string, AssignmentSubmissionState>;
}

export interface LectureMetrics {
  lectureSlug: string;
  lectureNumber: number;
  sectionsReadCount: number;
  sectionsTotalCount: number;
  quizCorrectCount: number;
  quizTotalCount: number;
  quizWrongIds: string[];
  hasNote: boolean;
  videoWatched: boolean;
  progressPercent: number; // 0..100
  completed: boolean;
}

export interface OverallMetrics {
  completedLecturesCount: number;
  totalLecturesCount: number;
  overallProgressPercent: number;
  totalQuizCorrect: number;
  totalQuizQuestions: number;
  quizAccuracyPercent: number;
  wrongQuestionsCount: number;
  completedAssignmentsCount: number;
  totalAssignmentsCount: number;
  perLecture: Record<string, LectureMetrics>;
}
