import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  diffManifests,
  extractLinksFromHtml,
  extractMainContentHtml,
  parseAssignmentHtml,
  parseFinalProjectRubricHtml,
  parseLectureHtml,
  parseLiveQuarterMonitor,
  parseRss,
  parseScheduleMarkdown,
  parseSitemap,
  parseSlidesHtmlPresent,
  parseSlidesText,
  parseYouTubeAtomFeed,
  stripHtml,
} from './lib/parsers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT_DIR, 'src', 'data', 'course-manifest.json');
const CHANGELOG_PATH = path.join(ROOT_DIR, 'src', 'data', 'sync-changelog.json');

const ARCHIVE_SLUG = 'cs193t.1272';
const BASE_URL = `https://web.stanford.edu/class/archive/cs/cs193t/${ARCHIVE_SLUG}`;
const LIVE_URL = 'https://web.stanford.edu/class/cs193t/';
const PLAYLIST_ID = 'PLDrJO3v_iAZY';
const YT_FEED_URL = `https://www.youtube.com/feeds/videos.xml?playlist_id=${PLAYLIST_ID}`;

const ASSIGNMENT_CONFIGS = [
  { id: '1-ai-foundations', code: 'A1', lectureNumber: 1 },
  { id: '2-models-prompting', code: 'A2', lectureNumber: 2 },
  { id: '3-managing-sources', code: 'A3', lectureNumber: 3 },
  { id: '4a-deep-research', code: 'A4A', lectureNumber: 4 },
  { id: '4b-claude-science', code: 'A4B', lectureNumber: 4 },
  { id: '5a-cowork', code: 'A5A', lectureNumber: 5 },
  { id: '5b-browser-agents', code: 'A5B', lectureNumber: 5 },
  { id: '6-coding-agents', code: 'A6', lectureNumber: 6 },
  { id: '7-evals', code: 'A7', lectureNumber: 7 },
  { id: '8-apis', code: 'A8', lectureNumber: 7 },
  { id: '9-voice-skills', code: 'A9', lectureNumber: 8 },
];

async function fetchText(url, { optional = false, timeoutMs = 20000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'CS193T-Study-Workbench-Sync/1.0 (+https://web.stanford.edu/class/cs193t/)',
      },
    });
    if (!resp.ok) {
      if (optional) return { ok: false, status: resp.status, text: '' };
      throw new Error(`HTTP ${resp.status} fetching ${url}`);
    }
    const text = await resp.text();
    return { ok: true, status: resp.status, text };
  } catch (err) {
    if (optional) return { ok: false, status: 0, text: '', error: String(err) };
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function readJsonSafe(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function discoverLectureSlugs(sitemapEntries) {
  const slugs = [];
  for (const entry of sitemapEntries) {
    const m = entry.loc.match(/\/lectures\/(\d{2}-[^/]+)\/?$/);
    if (m) {
      slugs.push({
        slug: m[1],
        lectureNumber: Number(m[1].slice(0, 2)),
        url: entry.loc,
        lastmod: entry.lastmod,
      });
    }
  }
  return slugs.sort((a, b) => a.lectureNumber - b.lectureNumber);
}

async function main() {
  console.log('[sync] Fetching Stanford CS193T feeds, schedule, and YouTube playlist...');

  const [sitemapRes, rssRes, scheduleRes, liveRes, ytRes] = await Promise.all([
    fetchText(`${BASE_URL}/sitemap.xml`),
    fetchText(`${BASE_URL}/index.xml`),
    fetchText(`${BASE_URL}/course-schedule.md`),
    fetchText(LIVE_URL, { optional: true }),
    fetchText(YT_FEED_URL),
  ]);

  const sitemapEntries = parseSitemap(sitemapRes.text);
  const sitemapMap = new Map(sitemapEntries.map((e) => [e.loc.replace(/\/$/, ''), e.lastmod]));
  const getLastMod = (url) => sitemapMap.get(url.replace(/\/$/, '')) || null;

  const rssItems = parseRss(rssRes.text);
  const schedule = parseScheduleMarkdown(scheduleRes.text);
  const quarterMonitor = liveRes.ok
    ? parseLiveQuarterMonitor(liveRes.text, ARCHIVE_SLUG)
    : {
        liveUrl: LIVE_URL,
        expectedArchiveSlug: ARCHIVE_SLUG,
        detectedArchiveSlug: ARCHIVE_SLUG,
        quarterRolloverDetected: false,
        subheading: '',
      };

  const rawVideos = parseYouTubeAtomFeed(ytRes.text);
  const videos = [];
  for (const v of rawVideos) {
    const oembedRes = await fetchText(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${v.videoId}&format=json`,
      { optional: true, timeoutMs: 10000 }
    );
    videos.push({
      ...v,
      embeddable: oembedRes.ok,
    });
  }
  const videoByLecture = new Map(videos.map((v) => [v.lectureNumber, v]));

  // Discover lectures dynamically from sitemap so future lectures are auto-picked up
  const lectureTargets = discoverLectureSlugs(sitemapEntries);
  console.log(`[sync] Found ${lectureTargets.length} lectures and ${videos.length} YouTube videos.`);

  const lectures = [];
  for (const target of lectureTargets) {
    const lecHtmlRes = await fetchText(target.url);
    const parsedLec = parseLectureHtml(lecHtmlRes.text, {
      slug: target.slug,
      lectureNumber: target.lectureNumber,
      url: target.url,
      lastmod: target.lastmod,
    });

    // Fetch public Google Slides text export + htmlpresent per-slide pageIds (graceful fallback)
    const enrichedSlides = [];
    for (const slide of parsedLec.slides) {
      const [txtRes, htmlPresentRes] = await Promise.all([
        fetchText(slide.exportTxtUrl, { optional: true }),
        fetchText(`https://docs.google.com/presentation/d/${slide.slideId}/htmlpresent`, {
          optional: true,
        }),
      ]);

      const htmlSlides =
        htmlPresentRes.ok && htmlPresentRes.text.trim().length > 0
          ? parseSlidesHtmlPresent(htmlPresentRes.text)
          : [];
      const txtParsed =
        txtRes.ok && txtRes.text.trim().length > 0
          ? parseSlidesText(txtRes.text)
          : { slideCount: 0, slides: [] };

      const totalCount = Math.max(htmlSlides.length, txtParsed.slideCount);
      const outline = [];
      for (let i = 0; i < Math.min(60, totalCount); i++) {
        const idx = i + 1;
        const hSlide = htmlSlides.find((s) => s.index === idx) || htmlSlides[i];
        const tSlide = txtParsed.slides.find((s) => s.index === idx) || txtParsed.slides[i];
        const pageId = hSlide?.pageId || null;
        const slideAnchor = pageId ? `#slide=id.${pageId}` : '';
        outline.push({
          index: idx,
          pageId,
          viewUrl: `https://docs.google.com/presentation/d/${slide.slideId}/edit${slideAnchor}`,
          embedUrl: `https://docs.google.com/presentation/d/${slide.slideId}/embed?start=false&loop=false&delayms=60000${slideAnchor}`,
          title: tSlide?.title || hSlide?.title || `Slide ${idx}`,
          excerpt: tSlide?.excerpt || hSlide?.excerpt || '',
        });
      }

      enrichedSlides.push({
        ...slide,
        slidesTextAvailable: txtParsed.slideCount > 0 || htmlSlides.length > 0,
        slideCount: totalCount,
        outline,
      });
    }

    const matchedVideo = videoByLecture.get(target.lectureNumber) || null;
    lectures.push({
      ...parsedLec,
      slides: enrichedSlides,
      video: matchedVideo
        ? {
            videoId: matchedVideo.videoId,
            title: matchedVideo.title,
            url: matchedVideo.url,
            embedUrl: matchedVideo.embedUrl,
            published: matchedVideo.published,
            thumbnailUrl: matchedVideo.thumbnailUrl,
            embeddable: Boolean(matchedVideo.embeddable),
            chaptersCount: matchedVideo.chapters.length,
            qaCount: matchedVideo.qaList.length,
            chapters: matchedVideo.chapters,
            qaList: matchedVideo.qaList,
          }
        : null,
    });
  }

  // Fetch all assignments (combining known configs + any newly discovered sitemap assignment URLs)
  const knownIds = new Set(ASSIGNMENT_CONFIGS.map((a) => a.id));
  const extraAssignmentConfigs = sitemapEntries
    .map((e) => e.loc.match(/\/assignments\/([^/]+)\/?$/)?.[1])
    .filter((id) => id && !knownIds.has(id))
    .map((id) => ({
      id,
      code: id.toUpperCase(),
      lectureNumber: null,
    }));

  const allAssignmentConfigs = [...ASSIGNMENT_CONFIGS, ...extraAssignmentConfigs];
  const assignments = [];
  for (const cfg of allAssignmentConfigs) {
    const url = `${BASE_URL}/assignments/${cfg.id}/`;
    const res = await fetchText(url);
    assignments.push(
      parseAssignmentHtml(res.text, {
        ...cfg,
        url,
        lastmod: getLastMod(url),
      })
    );
  }

  // Fetch Final Project & Resources pages
  const [rubricRes, datesRes, adviceRes, readingsRes, ethicalRes] = await Promise.all([
    fetchText(`${BASE_URL}/final_project/rubric/`),
    fetchText(`${BASE_URL}/final_project/important_dates/`),
    fetchText(`${BASE_URL}/final_project/early_advice/`),
    fetchText(`${BASE_URL}/resources/optional_extra_readings/`),
    fetchText(`${BASE_URL}/resources/ethical_ai_tools/`),
  ]);

  const rubricParsed = parseFinalProjectRubricHtml(rubricRes.text);
  const finalProject = {
    importantDatesUrl: `${BASE_URL}/final_project/important_dates/`,
    importantDatesLastmod: getLastMod(`${BASE_URL}/final_project/important_dates/`),
    importantDatesText: stripHtml(extractMainContentHtml(datesRes.text)).slice(0, 1200),
    earlyAdviceUrl: `${BASE_URL}/final_project/early_advice/`,
    earlyAdviceText: stripHtml(extractMainContentHtml(adviceRes.text)).slice(0, 1500),
    rubricUrl: `${BASE_URL}/final_project/rubric/`,
    rubricLastmod: getLastMod(`${BASE_URL}/final_project/rubric/`),
    rubricPdfUrl: rubricParsed.pdfUrl,
    rubricText: rubricParsed.excerpt,
    postersUrl: `${BASE_URL}/final_project/posters/`,
  };

  const resources = {
    optionalExtraReadingsUrl: `${BASE_URL}/resources/optional_extra_readings/`,
    optionalExtraReadingsLastmod: getLastMod(`${BASE_URL}/resources/optional_extra_readings/`),
    optionalExtraReadingsLinks: extractLinksFromHtml(
      extractMainContentHtml(readingsRes.text),
      `${BASE_URL}/resources/optional_extra_readings/`
    ).slice(0, 40),
    ethicalAiToolsUrl: `${BASE_URL}/resources/ethical_ai_tools/`,
    ethicalAiToolsLastmod: getLastMod(`${BASE_URL}/resources/ethical_ai_tools/`),
    ethicalAiToolsText: stripHtml(extractMainContentHtml(ethicalRes.text)).slice(0, 2000),
    ethicalAiToolsLinks: extractLinksFromHtml(
      extractMainContentHtml(ethicalRes.text),
      `${BASE_URL}/resources/ethical_ai_tools/`
    ).slice(0, 20),
  };

  const normalizedPayload = {
    course: {
      code: 'CS193T',
      title: 'Thinking with AI: Strategies for Effective and Ethical Human-AI Collaboration',
      quarter: 'Autumn 2026',
      instructor: 'Cynthia Bailey',
      archiveBaseUrl: BASE_URL,
      liveUrl: LIVE_URL,
      playlistId: PLAYLIST_ID,
      playlistUrl: `https://www.youtube.com/playlist?list=${PLAYLIST_ID}`,
      rssItemsCount: rssItems.length,
    },
    quarterMonitor,
    schedule,
    lectures,
    assignments,
    videos,
    finalProject,
    resources,
  };

  const prevManifest = await readJsonSafe(MANIFEST_PATH, null);
  const diff = diffManifests(prevManifest, normalizedPayload);

  if (!diff.changed) {
    console.log(`[sync] No upstream changes detected (contentHash=${diff.contentHash.slice(0, 12)}). Files untouched.`);
    return;
  }

  const nowIso = new Date().toISOString();
  const nextManifest = {
    schemaVersion: 1,
    contentHash: diff.contentHash,
    lastSyncedAt: nowIso,
    ...normalizedPayload,
  };

  await fs.mkdir(path.dirname(MANIFEST_PATH), { recursive: true });
  await fs.writeFile(MANIFEST_PATH, JSON.stringify(nextManifest, null, 2) + '\n', 'utf8');

  const prevChangelog = await readJsonSafe(CHANGELOG_PATH, { entries: [] });
  const nextChangelog = {
    entries: [
      {
        syncedAt: nowIso,
        contentHash: diff.contentHash,
        changes: diff.changes,
      },
      ...(prevChangelog.entries || []),
    ].slice(0, 50),
  };

  await fs.writeFile(CHANGELOG_PATH, JSON.stringify(nextChangelog, null, 2) + '\n', 'utf8');
  console.log(
    `[sync] Updated course-manifest.json (${lectures.length} lectures, ${assignments.length} assignments, ${videos.length} videos). Changes: ${diff.changes.length}`
  );
}

main().catch((err) => {
  console.error('[sync] Failed:', err);
  process.exit(1);
});
