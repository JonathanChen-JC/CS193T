import { describe, expect, it } from 'vitest';
import manifest from '../src/data/course-manifest.json';
import curatedLectures from '../src/data/curated/lectures.json';
import curatedAssignments from '../src/data/curated/assignments.json';

describe('Curated Content Completeness & Source Alignment', () => {
  it('covers all 9 lectures and aligns exact lastmod with course-manifest.json', () => {
    expect(curatedLectures).toHaveLength(9);
    expect(manifest.lectures).toHaveLength(9);

    const manifestMap = new Map(manifest.lectures.map((l) => [l.slug, l]));
    let totalQuiz = 0;
    let totalWalkthroughs = 0;
    let totalMyths = 0;
    let totalLiveQAs = 0;

    for (const lec of curatedLectures) {
      const mLec = manifestMap.get(lec.slug);
      expect(mLec, `Missing manifest entry for ${lec.slug}`).toBeDefined();
      expect(lec.alignedSourceLastMod).toBe(mLec!.lastmod);
      expect(lec.sections.length).toBeGreaterThanOrEqual(3);
      expect(lec.qaBilingual.length).toBeGreaterThanOrEqual(5);
      expect(lec.quiz.length).toBeGreaterThanOrEqual(4);
      totalQuiz += lec.quiz.length;

      const slideDeck = mLec!.slides?.[0];
      const slideCount = slideDeck?.slideCount ?? 0;
      let lecWalkthroughs = 0;
      let lecMyths = 0;
      let lecLiveQAs = 0;

      for (const s of lec.sections) {
        expect(s.tldrZh.length, `Missing tldrZh on ${s.id}`).toBeGreaterThanOrEqual(15);
        expect(s.courseSourceSummaryZh.length).toBeGreaterThan(30);
        expect(s.detailedPoints.length, `Expected >=4 detailedPoints on ${s.id}`).toBeGreaterThanOrEqual(4);
        for (const pt of s.detailedPoints) {
          expect(pt.headingZh.length).toBeGreaterThan(2);
          expect(pt.detailZh.length).toBeGreaterThan(20);
        }
        expect(typeof s.timestampSec, `Expected numeric timestampSec on ${s.id}`).toBe('number');
        expect(s.timestampSec).toBeGreaterThanOrEqual(0);
        expect(s.agentLensCalloutZh.length).toBeGreaterThan(20);

        if ('walkthrough' in s && s.walkthrough) {
          expect(s.walkthrough.titleZh.length).toBeGreaterThan(5);
          expect(s.walkthrough.contextZh.length).toBeGreaterThan(15);
          expect(s.walkthrough.steps.length).toBeGreaterThanOrEqual(3);
          expect(s.walkthrough.takeawayZh.length).toBeGreaterThan(15);
          lecWalkthroughs++;
          totalWalkthroughs++;
        }

        if ('myths' in s && Array.isArray(s.myths)) {
          for (const m of s.myths) {
            expect(m.mythZh.length).toBeGreaterThan(8);
            expect(m.realityZh.length).toBeGreaterThan(12);
          }
          lecMyths += s.myths.length;
          totalMyths += s.myths.length;
        }

        if ('liveQAs' in s && Array.isArray(s.liveQAs)) {
          for (const qa of s.liveQAs) {
            expect(qa.questionZh.length).toBeGreaterThan(10);
            expect(qa.answerZh.length).toBeGreaterThan(20);
            expect(typeof qa.timestampSec).toBe('number');
          }
          lecLiveQAs += s.liveQAs.length;
          totalLiveQAs += s.liveQAs.length;
        }

        if (slideCount > 0) {
          expect(s.slideStart, `Missing slideStart on ${s.id}`).toBeGreaterThanOrEqual(1);
          expect(s.slideStart!).toBeLessThanOrEqual(slideCount);
          const slideEnd = s.slideEnd ?? s.slideStart!;
          expect(slideEnd).toBeGreaterThanOrEqual(s.slideStart!);
          expect(slideEnd).toBeLessThanOrEqual(slideCount);

          const outlineTarget = slideDeck?.outline?.find((o) => o.index === s.slideStart);
          expect(outlineTarget, `Missing outline item #${s.slideStart} for ${s.id}`).toBeDefined();
          expect(outlineTarget?.pageId, `Missing pageId on slide #${s.slideStart}`).toBeTruthy();
          expect(outlineTarget?.embedUrl).toContain(`#slide=id.${outlineTarget?.pageId}`);
        }
      }
      expect(lecWalkthroughs, `Expected >=2 walkthroughs on ${lec.slug}`).toBeGreaterThanOrEqual(2);
      expect(lecMyths, `Expected >=3 myths on ${lec.slug}`).toBeGreaterThanOrEqual(3);
      expect(lecLiveQAs, `Expected >=1 liveQA on ${lec.slug}`).toBeGreaterThanOrEqual(1);
    }

    expect(totalWalkthroughs).toBeGreaterThanOrEqual(24);
    expect(totalMyths).toBeGreaterThanOrEqual(40);
    expect(totalLiveQAs).toBeGreaterThanOrEqual(18);
    expect(totalQuiz).toBeGreaterThanOrEqual(45);
  });

  it('covers all 11 assignments and matches manifest IDs & lastmod', () => {
    expect(curatedAssignments).toHaveLength(11);
    expect(manifest.assignments).toHaveLength(11);

    const manifestAssignMap = new Map(manifest.assignments.map((a) => [a.id, a]));
    for (const a of curatedAssignments) {
      const mA = manifestAssignMap.get(a.id);
      expect(mA, `Missing assignment ${a.id} in manifest`).toBeDefined();
      expect(a.alignedSourceLastMod).toBe(mA!.lastmod);
      expect(a.officialSteps.length).toBeGreaterThanOrEqual(3);
      expect(a.powerUserUpgrade.steps.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('contains zero placeholder strings across curated JSON files', () => {
    const serialized = JSON.stringify({ curatedLectures, curatedAssignments });
    expect(serialized).not.toMatch(/\bTODO\b|Lorem ipsum|待补充|占位符/i);
  });
});
