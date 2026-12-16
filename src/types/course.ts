export type LearningTier = 'fast_track' | 'deep_dive';

export type PlaybookCategory =
  | 'context'
  | 'prompt_steering'
  | 'evals'
  | 'cost_routing'
  | 'no_delegation';

export interface ManifestSlideOutline {
  index: number;
  pageId?: string | null;
  viewUrl?: string;
  embedUrl?: string;
  title: string;
  excerpt: string;
}

export interface ManifestSlideDeck {
  slideId: string;
  viewUrl: string;
  embedUrl: string;
  exportTxtUrl: string;
  slidesTextAvailable: boolean;
  slideCount: number;
  outline: ManifestSlideOutline[];
}

export interface ManifestChapter {
  timestamp: string;
  startSeconds: number;
  title: string;
}

export interface ManifestQA {
  question: string;
  answer: string;
}

export interface ManifestVideo {
  videoId: string;
  title: string;
  lectureNumber?: number | null;
  url: string;
  embedUrl: string;
  published: string;
  updated?: string;
  thumbnailUrl: string;
  embeddable?: boolean;
  intro?: string;
  chaptersCount?: number;
  qaCount?: number;
  chapters: ManifestChapter[];
  qaList: ManifestQA[];
}

export interface ManifestLecture {
  lectureNumber: number;
  slug: string;
  title: string;
  fullHeading: string;
  url: string;
  lastmod: string | null;
  slides: ManifestSlideDeck[];
  summaryText: string;
  links: { text: string; url: string }[];
  video: ManifestVideo | null;
}

export interface ManifestAssignment {
  id: string;
  code: string;
  lectureNumber: number | null;
  title: string;
  url: string;
  lastmod: string | null;
  goalSummary: string;
  gradescopeNote: string;
  tutorialNote: string;
  sectionHeadings: string[];
  excerpt: string;
  links: { text: string; url: string }[];
}

export interface ManifestScheduleWeek {
  weekNumber: number | null;
  label: string;
  isBreak: boolean;
  events: {
    day: string;
    kind: string;
    title: string;
  }[];
}

export interface CourseManifest {
  schemaVersion: number;
  contentHash: string;
  lastSyncedAt: string;
  course: {
    code: string;
    title: string;
    quarter: string;
    instructor: string;
    archiveBaseUrl: string;
    liveUrl: string;
    playlistId: string;
    playlistUrl: string;
    rssItemsCount: number;
  };
  quarterMonitor: {
    liveUrl: string;
    expectedArchiveSlug: string;
    detectedArchiveSlug: string;
    quarterRolloverDetected: boolean;
    subheading: string;
  };
  schedule: {
    firstMonday: string | null;
    weeks: ManifestScheduleWeek[];
  };
  lectures: ManifestLecture[];
  assignments: ManifestAssignment[];
  videos: ManifestVideo[];
  finalProject: {
    importantDatesUrl: string;
    importantDatesLastmod: string | null;
    importantDatesText: string;
    earlyAdviceUrl: string;
    earlyAdviceText: string;
    rubricUrl: string;
    rubricLastmod: string | null;
    rubricPdfUrl: string | null;
    rubricText: string;
    postersUrl: string;
  };
  resources: {
    optionalExtraReadingsUrl: string;
    optionalExtraReadingsLastmod: string | null;
    optionalExtraReadingsLinks: { text: string; url: string }[];
    ethicalAiToolsUrl: string;
    ethicalAiToolsLastmod: string | null;
    ethicalAiToolsText: string;
    ethicalAiToolsLinks: { text: string; url: string }[];
  };
}

export interface SyncChangelogEntry {
  syncedAt: string;
  contentHash: string;
  changes: {
    type: string;
    target: string;
    summary: string;
  }[];
}

export interface SyncChangelog {
  entries: SyncChangelogEntry[];
}

export interface CuratedKeyTerm {
  en: string;
  zh: string;
  defZh?: string;
}

export interface CuratedDetailPoint {
  headingZh: string;
  detailZh: string;
}

export interface CuratedComparisonTable {
  headers: string[];
  rows: string[][];
}

export interface CuratedWalkthroughStep {
  labelZh: string;
  detailZh: string;
}

export interface CuratedWalkthrough {
  titleZh: string;
  contextZh: string;
  steps: CuratedWalkthroughStep[];
  codeOrPrompt?: {
    labelZh: string;
    content: string;
  };
  takeawayZh: string;
}

export interface CuratedMythCheck {
  mythZh: string;
  realityZh: string;
}

export interface CuratedLiveQA {
  timestampSec?: number | null;
  questionZh: string;
  answerZh: string;
}

export interface CuratedSection {
  id: string;
  titleZh: string;
  titleEn: string;
  timestampSec: number | null;
  slideRef: string;
  slideStart?: number | null;
  slideEnd?: number | null;
  tldrZh: string;
  courseSourceSummaryZh: string;
  detailedPoints: CuratedDetailPoint[];
  comparisonTable?: CuratedComparisonTable;
  myths?: CuratedMythCheck[];
  walkthrough?: CuratedWalkthrough;
  liveQAs?: CuratedLiveQA[];
  transcriptQuoteEn?: string;
  keyTerms: CuratedKeyTerm[];
  realWorldCaseZh: string;
  agentLensCalloutZh: string;
}

export interface CuratedQA {
  questionEn: string;
  questionZh: string;
  answerZh: string;
  practicalTakeawayZh: string;
}

export interface CuratedQuizQuestion {
  id: string;
  scenarioZh: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanationZh: string;
  sourceRef: string;
}

export interface CuratedLecture {
  lectureNumber: number;
  slug: string;
  tier: LearningTier;
  estimatedMinutes: number;
  alignedSourceLastMod: string | null;
  titleZh: string;
  titleEn: string;
  coreThesisZh: string;
  agentUserFocusZh: string;
  linkedAssignmentIds: string[];
  playbookCategory: PlaybookCategory;
  sections: CuratedSection[];
  qaBilingual: CuratedQA[];
  reflectionPrompt: {
    oldHabitPromptZh: string;
    newFrameworkPromptZh: string;
    noDelegationPromptZh: string;
  };
  quiz: CuratedQuizQuestion[];
}

export interface CuratedStep {
  id: string;
  textZh: string;
}

export interface CuratedAssignment {
  id: string;
  code: string;
  lectureNumber: number;
  tier: LearningTier;
  alignedSourceLastMod: string | null;
  titleZh: string;
  titleEn: string;
  officialGoalZh: string;
  officialSteps: CuratedStep[];
  powerUserUpgrade: {
    titleZh: string;
    rationaleZh: string;
    steps: CuratedStep[];
  };
  transferTemplate: {
    projectHintZh: string;
    artifactHintZh: string;
    metricHintZh: string;
  };
}
