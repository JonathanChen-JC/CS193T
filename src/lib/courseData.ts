import manifestJson from '../data/course-manifest.json';
import changelogJson from '../data/sync-changelog.json';
import curatedLecturesJson from '../data/curated/lectures.json';
import curatedAssignmentsJson from '../data/curated/assignments.json';
import type {
  CourseManifest,
  CuratedAssignment,
  CuratedLecture,
  ManifestAssignment,
  ManifestLecture,
  SyncChangelog,
} from '../types/course';

export const courseManifest = manifestJson as CourseManifest;
export const syncChangelog = changelogJson as SyncChangelog;
export const curatedLectures = curatedLecturesJson as CuratedLecture[];
export const curatedAssignments = curatedAssignmentsJson as CuratedAssignment[];

export const manifestLectureBySlug = new Map<string, ManifestLecture>(
  courseManifest.lectures.map((l) => [l.slug, l])
);

export const manifestAssignmentById = new Map<string, ManifestAssignment>(
  courseManifest.assignments.map((a) => [a.id, a])
);

export const curatedLectureBySlug = new Map<string, CuratedLecture>(
  curatedLectures.map((l) => [l.slug, l])
);

export const curatedAssignmentById = new Map<string, CuratedAssignment>(
  curatedAssignments.map((a) => [a.id, a])
);

export function isLectureSourceDrifted(curated: CuratedLecture): boolean {
  const manifestLec = manifestLectureBySlug.get(curated.slug);
  if (!manifestLec || !manifestLec.lastmod || !curated.alignedSourceLastMod) return false;
  return manifestLec.lastmod !== curated.alignedSourceLastMod;
}

export function formatSeconds(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || Number.isNaN(sec)) return '';
  const total = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
