import { describe, expect, it } from 'vitest';
import {
  diffManifests,
  parseAssignmentHtml,
  parseLectureHtml,
  parseScheduleMarkdown,
  parseSitemap,
  parseSlidesHtmlPresent,
  parseSlidesText,
  parseTimestampToSeconds,
  parseYouTubeAtomFeed,
} from '../scripts/lib/parsers.mjs';

describe('Upstream Sync Parsers', () => {
  it('parses sitemap URLs and lastmod timestamps', () => {
    const xml = `<?xml version="1.0"?>
      <urlset>
        <url><loc>https://web.stanford.edu/class/archive/cs/cs193t/cs193t.1272/lectures/06-control-ai/</loc><lastmod>2026-10-27T14:15:06-07:00</lastmod></url>
        <url><loc>https://web.stanford.edu/class/archive/cs/cs193t/cs193t.1272/assignments/7-evals/</loc><lastmod>2026-11-03T13:21:03-08:00</lastmod></url>
      </urlset>`;
    const res = parseSitemap(xml);
    expect(res).toHaveLength(2);
    expect(res[0].lastmod).toBe('2026-10-27T14:15:06-07:00');
  });

  it('parses course-schedule.md into weeks and events', () => {
    const md = `First Monday of quarter: 9/21/2026

Week 1
Tuesday
event: Welcome, Introduction to AI
Thursday
event: Optional tutorial: Claude Code/Codex

Break: Thanksgiving Break
Tuesday
event break: No class`;
    const parsed = parseScheduleMarkdown(md);
    expect(parsed.firstMonday).toBe('9/21/2026');
    expect(parsed.weeks).toHaveLength(2);
    expect(parsed.weeks[0].weekNumber).toBe(1);
    expect(parsed.weeks[0].events).toHaveLength(2);
    expect(parsed.weeks[1].isBreak).toBe(true);
  });

  it('normalizes Manging Sources typo and extracts Google Slides IDs from lecture HTML', () => {
    const html = `<main><h2>Lecture 3: Manging Sources</h2>
      <a href="https://docs.google.com/presentation/d/1mTs63YUR1MC3dBxq6JnnO8LH2JcBDDiVEhGlHPf7bzk/edit">Slides</a></main>`;
    const parsed = parseLectureHtml(html, {
      slug: '03-context',
      lectureNumber: 3,
      url: 'https://example.com/03-context/',
      lastmod: '2026-10-06',
    });
    expect(parsed.title).toBe('Managing Sources');
    expect(parsed.slides).toHaveLength(1);
    expect(parsed.slides[0].slideId).toBe('1mTs63YUR1MC3dBxq6JnnO8LH2JcBDDiVEhGlHPf7bzk');
  });

  it('parses Google Slides exported plain text into slide outlines', () => {
    const txt = `Lecture 06: Control Your AI\nAgenda\n© 2026   Stanford University    |\n1\nVibe coding\nElephant and goldfish\n© 2026   Stanford University    |\n2`;
    const parsed = parseSlidesText(txt);
    expect(parsed.slideCount).toBe(2);
    expect(parsed.slides[0].title).toBe('Lecture 06: Control Your AI');
    expect(parsed.slides[1].title).toBe('Vibe coding');
  });

  it('parses YouTube Atom Feed entries, chapters, Q&As and maps Guest Panel to Lecture 4', () => {
    expect(parseTimestampToSeconds('1:05:02')).toBe(3902);
    const xml = `<feed>
      <entry>
        <yt:videoId>PeRJkvzIEts</yt:videoId>
        <title>Using AI in Research | Stanford CS193T Guest Panel with Mark Algee-Hewitt</title>
        <published>2026-11-12T18:00:24+00:00</published>
        <media:description>Intro text.

Key questions answered in this lecture:
Q: Should universities ban AI?
A: No, disclosure works better.

Chapters:
0:00 Intro panel
1:00:38 Learning with AI</media:description>
      </entry>
    </feed>`;
    const entries = parseYouTubeAtomFeed(xml);
    expect(entries).toHaveLength(1);
    expect(entries[0].lectureNumber).toBe(4);
    expect(entries[0].qaList).toHaveLength(1);
    expect(entries[0].chapters).toHaveLength(2);
    expect(entries[0].chapters[1].startSeconds).toBe(3638);
  });

  it('parses assignment HTML goals and is idempotent when contentHash matches', () => {
    const html = `<main><h2>Evals</h2><p>Goals: build an LLM grader!</p></main>`;
    const a = parseAssignmentHtml(html, {
      id: '7-evals',
      code: 'A7',
      lectureNumber: 7,
      url: 'https://example.com/7-evals/',
      lastmod: '2026-11-03',
    });
    expect(a.goalSummary).toBe('build an LLM grader!');

    const payload = {
      lectures: [],
      assignments: [a],
      videos: [],
      quarterMonitor: { detectedArchiveSlug: 'cs193t.1272' },
    };
    const first = diffManifests(null, payload);
    expect(first.changed).toBe(true);
    const second = diffManifests({ contentHash: first.contentHash, ...payload }, payload);
    expect(second.changed).toBe(false);
    expect(second.changes).toHaveLength(0);
  });

  it('parses Google Slides htmlpresent sections with aria-label and pageid', () => {
    const html = `
      <section class="slide-content" aria-label="Slide 1" data-meta="pageid=g123abc_0_1">
        <div>Intro Deck</div><div>Welcome to CS193T</div>
      </section>
      <section class="slide-content" aria-label="Slide 2" data-meta="pageid=h456def_1_9">
        <div>Context Engineering</div><div>Why context matters &amp; prompt tips</div>
      </section>
    `;
    const slides = parseSlidesHtmlPresent(html);
    expect(slides).toHaveLength(2);
    expect(slides[0].index).toBe(1);
    expect(slides[0].pageId).toBe('g123abc_0_1');
    expect(slides[1].index).toBe(2);
    expect(slides[1].pageId).toBe('h456def_1_9');
    expect(slides[1].title).toBe('Context Engineering');
    expect(slides[1].excerpt).toContain('Why context matters & prompt tips');
  });
});
