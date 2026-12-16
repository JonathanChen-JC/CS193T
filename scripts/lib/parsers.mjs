import crypto from 'node:crypto';

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  copy: '©',
};

export function decodeHtmlEntities(str = '') {
  return String(str)
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&([a-zA-Z]+);/g, (full, name) => NAMED_ENTITIES[name] ?? full);
}

export function stripHtml(html = '') {
  return decodeHtmlEntities(
    String(html)
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function normalizeCourseText(text = '') {
  return String(text).replace(/\bManging Sources\b/gi, 'Managing Sources').trim();
}

export function extractMainContentHtml(html = '') {
  const articleMatch = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  if (articleMatch) return articleMatch[1];
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  if (mainMatch) return mainMatch[1];
  return html;
}

export function parseSitemap(xml = '') {
  const urls = [];
  const urlRegex = /<url>\s*([\s\S]*?)<\/url>/gi;
  let m;
  while ((m = urlRegex.exec(xml)) !== null) {
    const block = m[1];
    const locMatch = block.match(/<loc>(.*?)<\/loc>/i);
    const modMatch = block.match(/<lastmod>(.*?)<\/lastmod>/i);
    if (locMatch) {
      urls.push({
        loc: decodeHtmlEntities(locMatch[1].trim()),
        lastmod: modMatch ? modMatch[1].trim() : null,
      });
    }
  }
  return urls;
}

export function parseRss(xml = '') {
  const items = [];
  const itemRegex = /<item>\s*([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = itemRegex.exec(xml)) !== null) {
    const block = m[1];
    const getTag = (tag) => {
      const tagMatch = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
      return tagMatch ? decodeHtmlEntities(tagMatch[1].trim()) : '';
    };
    items.push({
      title: normalizeCourseText(getTag('title')),
      link: getTag('link'),
      pubDate: getTag('pubDate'),
      guid: getTag('guid'),
      descriptionHtml: getTag('description'),
    });
  }
  return items;
}

export function parseScheduleMarkdown(md = '') {
  const lines = String(md).replace(/\r\n/g, '\n').split('\n');
  let firstMonday = null;
  const weeks = [];
  let currentWeek = null;
  let currentDay = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const firstMondayMatch = line.match(/^First Monday of quarter:\s*(.+)$/i);
    if (firstMondayMatch) {
      firstMonday = firstMondayMatch[1].trim();
      continue;
    }

    const weekMatch = line.match(/^Week\s+(\d+)\s*$/i);
    if (weekMatch) {
      currentWeek = {
        weekNumber: Number(weekMatch[1]),
        label: `Week ${weekMatch[1]}`,
        isBreak: false,
        events: [],
      };
      weeks.push(currentWeek);
      currentDay = null;
      continue;
    }

    const breakMatch = line.match(/^Break:\s*(.+)$/i);
    if (breakMatch) {
      currentWeek = {
        weekNumber: null,
        label: breakMatch[1].trim(),
        isBreak: true,
        events: [],
      };
      weeks.push(currentWeek);
      currentDay = null;
      continue;
    }

    if (/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/i.test(line)) {
      currentDay = line;
      continue;
    }

    const eventMatch = line.match(/^event(?:\s+(\w+))?:\s*(.+)$/i);
    if (eventMatch && currentWeek) {
      const eventKind = (eventMatch[1] || 'lecture_or_tutorial').toLowerCase();
      const title = normalizeCourseText(eventMatch[2].trim());
      currentWeek.events.push({
        day: currentDay || 'TBD',
        kind: eventKind,
        title,
      });
    }
  }

  return {
    firstMonday,
    weeks,
  };
}

export function extractGoogleSlidesIds(html = '') {
  const ids = [];
  const seen = new Set();
  const regex = /https:\/\/docs\.google\.com\/presentation\/d\/([a-zA-Z0-9_-]+)/g;
  let m;
  while ((m = regex.exec(html)) !== null) {
    const id = m[1];
    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}

export function extractLinksFromHtml(html = '', baseUrl = '') {
  const links = [];
  const seen = new Set();
  const regex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = regex.exec(html)) !== null) {
    let href = decodeHtmlEntities(m[1].trim());
    const text = normalizeCourseText(stripHtml(m[2]));
    if (!href || href.startsWith('#') || href.startsWith('mailto:')) continue;
    if (baseUrl && !/^https?:\/\//i.test(href)) {
      try {
        href = new URL(href, baseUrl).toString();
      } catch {
        continue;
      }
    }
    const key = `${href}::${text}`;
    if (!seen.has(key)) {
      seen.add(key);
      links.push({ text: text || href, url: href });
    }
  }
  return links;
}

export function parseLectureHtml(
  html = '',
  { slug, lectureNumber, url, lastmod = /** @type {string | null} */ (null) }
) {
  const mainHtml = extractMainContentHtml(html);
  const h2Match = mainHtml.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i);
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const rawTitle = h2Match ? stripHtml(h2Match[1]) : h1Match ? stripHtml(h1Match[1]) : slug;
  const title = normalizeCourseText(rawTitle.replace(/^Lecture\s*\d+\s*:\s*/i, ''));

  const slidesIds = extractGoogleSlidesIds(mainHtml);
  const slides = slidesIds.map((id) => ({
    slideId: id,
    viewUrl: `https://docs.google.com/presentation/d/${id}/edit?usp=sharing`,
    embedUrl: `https://docs.google.com/presentation/d/${id}/embed?start=false&loop=false&delayms=60000`,
    exportTxtUrl: `https://docs.google.com/presentation/d/${id}/export/txt`,
  }));

  const bodyText = normalizeCourseText(stripHtml(mainHtml));
  const links = extractLinksFromHtml(mainHtml, url).filter(
    (l) => !l.url.includes('docs.google.com/presentation')
  );

  return {
    lectureNumber,
    slug,
    title,
    fullHeading: normalizeCourseText(rawTitle),
    url,
    lastmod,
    slides,
    summaryText: bodyText.slice(0, 1500),
    links: links.slice(0, 20),
  };
}

export function parseSlidesText(txt = '') {
  const normalized = String(txt).replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { slideCount: 0, slides: [] };
  }

  // Stanford Google Slides txt exports commonly separate slides with copyright footer + page number
  const splitRegex = /\n?©\s*20\d{2}\s+Stanford University\s*\|\s*\n?\d+\s*\n?/g;
  const rawChunks = normalized
    .split(splitRegex)
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  const chunks =
    rawChunks.length > 1
      ? rawChunks
      : normalized
          .split(/\n{3,}/)
          .map((c) => c.trim())
          .filter(Boolean);

  const slides = chunks.map((chunk, idx) => {
    const lines = chunk
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const title = lines[0] ? lines[0].slice(0, 140) : `Slide ${idx + 1}`;
    const excerpt = lines.slice(1).join(' ').slice(0, 320);
    return {
      index: idx + 1,
      title,
      excerpt,
    };
  });

  return {
    slideCount: slides.length,
    slides,
  };
}

export function parseSlidesHtmlPresent(html = '') {
  const sections = [];
  const secRegex = /<section\b[^>]*class=["'][^"']*slide-content[^"']*["'][^>]*>([\s\S]*?)<\/section>/gi;
  let m;
  let fallbackIndex = 1;
  while ((m = secRegex.exec(html)) !== null) {
    const tagMatch = m[0].match(/^<section\b([^>]*)>/i);
    const attrs = tagMatch ? tagMatch[1] : '';
    const labelMatch = attrs.match(/aria-label=["']Slide\s+(\d+)["']/i);
    const pageIdMatch = attrs.match(/pageid=([^&"'\s>]+)/i);
    const index = labelMatch ? Number(labelMatch[1]) : fallbackIndex;
    const pageId = pageIdMatch ? decodeHtmlEntities(pageIdMatch[1]) : null;
    const text = stripHtml(m[1]);
    const lines = text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    sections.push({
      index,
      pageId,
      title: lines[0] ? lines[0].slice(0, 140) : `Slide ${index}`,
      excerpt: lines.slice(1).join(' ').slice(0, 320),
    });
    fallbackIndex += 1;
  }
  return sections;
}

export function parseAssignmentHtml(
  html = '',
  { id, code, lectureNumber, url, lastmod = /** @type {string | null} */ (null) }
) {
  const mainHtml = extractMainContentHtml(html);
  const h1Match = html.match(/<h1[^>]*class=["'][^"']*page-heading[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i);
  const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
  const h2Match = mainHtml.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i);
  const rawTitle = h1Match
    ? stripHtml(h1Match[1])
    : titleMatch
      ? stripHtml(titleMatch[1]).replace(/\s*[-|].*$/, '')
      : h2Match
        ? stripHtml(h2Match[1])
        : id;

  const text = normalizeCourseText(stripHtml(mainHtml));
  const goalsMatch = text.match(/Goals?:\s*([^\n]+)/i);
  const dueMatch = text.match(/Gradescope\s*[—–-]\s*([^\n]+)/i);
  const tutorialMatch = text.match(/Tutorial\s*[—–-]\s*([^\n]+)/i);

  const headings = [];
  const headingRegex = /<h[23][^>]*>([\s\S]*?)<\/h[23]>/gi;
  let hm;
  while ((hm = headingRegex.exec(mainHtml)) !== null) {
    const hText = normalizeCourseText(stripHtml(hm[1]));
    if (hText && !headings.includes(hText)) headings.push(hText);
  }

  const links = extractLinksFromHtml(mainHtml, url).slice(0, 20);

  return {
    id,
    code,
    lectureNumber,
    title: normalizeCourseText(rawTitle),
    url,
    lastmod,
    goalSummary: goalsMatch ? goalsMatch[1].trim() : '',
    gradescopeNote: dueMatch ? dueMatch[1].trim() : '',
    tutorialNote: tutorialMatch ? tutorialMatch[1].trim() : '',
    sectionHeadings: headings,
    excerpt: text.slice(0, 2000),
    links,
  };
}

export function parseTimestampToSeconds(ts = '') {
  const parts = String(ts)
    .trim()
    .split(':')
    .map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

export function mapVideoTitleToLectureNumber(title = '') {
  const m = String(title).match(/Lecture\s+(\d+)/i);
  if (m) return Number(m[1]);
  if (/Guest Panel/i.test(title) || /Using AI in Research/i.test(title)) return 4;
  return null;
}

export function parseYouTubeDescription(desc = '') {
  const clean = String(desc).replace(/\r\n/g, '\n');

  // Parse Key questions answered
  const qaList = [];
  const qaBlockMatch = clean.match(
    /Key questions answered[^:]*:\s*([\s\S]*?)(?=\n(?:Chapters:|About the speaker:|Course website:)|$)/i
  );
  if (qaBlockMatch) {
    const block = qaBlockMatch[1];
    const qaRegex = /(?:^|\n)Q:\s*([^\n]+)\nA:\s*([\s\S]*?)(?=\nQ:\s*|$)/g;
    let qm;
    while ((qm = qaRegex.exec(block)) !== null) {
      qaList.push({
        question: qm[1].trim(),
        answer: qm[2].replace(/\n+/g, ' ').trim(),
      });
    }
  }

  // Parse Chapters
  const chapters = [];
  const chBlockMatch = clean.match(
    /Chapters:\s*([\s\S]*?)(?=\n(?:About the speaker:|Course website:|Watch the full)|$)/i
  );
  if (chBlockMatch) {
    const lines = chBlockMatch[1].split('\n');
    for (const rawLine of lines) {
      const line = rawLine.trim();
      const cm = line.match(/^(\d{1,2}:\d{2}(?::\d{2})?)\s+(.+)$/);
      if (cm) {
        chapters.push({
          timestamp: cm[1],
          startSeconds: parseTimestampToSeconds(cm[1]),
          title: cm[2].trim(),
        });
      }
    }
  }

  const introEnd = clean.search(/\nKey questions answered|\nChapters:|\nAbout the speaker:/i);
  const rawIntro = (introEnd > -1 ? clean.slice(0, introEnd) : clean)
    .replace(/Explore AI courses and programs from Stanford Online:\s*\S+/gi, '')
    .trim();

  return {
    intro: rawIntro,
    qaList,
    chapters,
  };
}

export function parseYouTubeAtomFeed(xml = '') {
  const entries = [];
  const entryRegex = /<entry>\s*([\s\S]*?)<\/entry>/gi;
  let m;
  while ((m = entryRegex.exec(xml)) !== null) {
    const block = m[1];
    const getTag = (tag) => {
      const tm = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
      return tm ? decodeHtmlEntities(tm[1].trim()) : '';
    };
    const thumbMatch = block.match(/<media:thumbnail[^>]*url=["']([^"']+)["']/i);
    const videoId = getTag('yt:videoId');
    const title = getTag('title');
    const description = getTag('media:description');
    const parsedDesc = parseYouTubeDescription(description);

    entries.push({
      videoId,
      title,
      lectureNumber: mapVideoTitleToLectureNumber(title),
      url: `https://www.youtube.com/watch?v=${videoId}`,
      embedUrl: `https://www.youtube.com/embed/${videoId}`,
      published: getTag('published'),
      updated: getTag('updated'),
      thumbnailUrl: thumbMatch ? thumbMatch[1] : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      intro: parsedDesc.intro,
      qaList: parsedDesc.qaList,
      chapters: parsedDesc.chapters,
    });
  }

  return entries.sort((a, b) => (a.lectureNumber ?? 99) - (b.lectureNumber ?? 99));
}

export function parseLiveQuarterMonitor(html = '', expectedArchiveSlug = 'cs193t.1272') {
  const subheadingMatch = html.match(/<span class=["']page-subheading["'][^>]*>([\s\S]*?)<\/span>/i);
  const subheading = subheadingMatch ? stripHtml(subheadingMatch[1]).replace(/\n+/g, ' · ') : '';
  const archiveMatches = [...html.matchAll(/cs193t\.(\d+)/g)].map((m) => `cs193t.${m[1]}`);
  const detectedArchiveSlug = archiveMatches[0] || expectedArchiveSlug;
  return {
    liveUrl: 'https://web.stanford.edu/class/cs193t/',
    expectedArchiveSlug,
    detectedArchiveSlug,
    quarterRolloverDetected: detectedArchiveSlug !== expectedArchiveSlug,
    subheading,
  };
}

export function parseFinalProjectRubricHtml(html = '') {
  const mainHtml = extractMainContentHtml(html);
  const text = stripHtml(mainHtml);
  const pdfLink = extractLinksFromHtml(mainHtml, 'https://web.stanford.edu/class/archive/cs/cs193t/cs193t.1272/final_project/rubric/').find((l) =>
    /rubric|pdf/i.test(l.text + l.url)
  );
  return {
    excerpt: text.slice(0, 2500),
    pdfUrl: pdfLink ? pdfLink.url : null,
  };
}

export function computeContentHash(payload) {
  const canonicalJson = JSON.stringify(payload);
  return crypto.createHash('sha256').update(canonicalJson, 'utf8').digest('hex');
}

export function diffManifests(prevManifest, nextNormalizedPayload) {
  const nextHash = computeContentHash(nextNormalizedPayload);
  if (prevManifest && prevManifest.contentHash === nextHash) {
    return {
      changed: false,
      contentHash: nextHash,
      changes: [],
    };
  }

  const changes = [];
  if (!prevManifest) {
    changes.push({
      type: 'INITIAL_SYNC',
      target: 'course-manifest',
      summary: `Initial sync completed: ${nextNormalizedPayload.lectures.length} lectures, ${nextNormalizedPayload.assignments.length} assignments, ${nextNormalizedPayload.videos.length} YouTube videos.`,
    });
    return { changed: true, contentHash: nextHash, changes };
  }

  const prevLecMap = new Map((prevManifest.lectures || []).map((l) => [l.slug, l]));
  for (const lec of nextNormalizedPayload.lectures) {
    const prev = prevLecMap.get(lec.slug);
    if (!prev) {
      changes.push({
        type: 'NEW_LECTURE',
        target: lec.slug,
        summary: `New lecture detected: L${lec.lectureNumber} ${lec.title}`,
      });
    } else if (prev.lastmod !== lec.lastmod || prev.slides?.length !== lec.slides?.length) {
      changes.push({
        type: 'UPDATED_LECTURE',
        target: lec.slug,
        summary: `Lecture L${lec.lectureNumber} updated (lastmod: ${lec.lastmod})`,
      });
    }
  }

  const prevAssignMap = new Map((prevManifest.assignments || []).map((a) => [a.id, a]));
  for (const assign of nextNormalizedPayload.assignments) {
    const prev = prevAssignMap.get(assign.id);
    if (!prev) {
      changes.push({
        type: 'NEW_ASSIGNMENT',
        target: assign.id,
        summary: `New assignment detected: ${assign.code} ${assign.title}`,
      });
    } else if (prev.lastmod !== assign.lastmod) {
      changes.push({
        type: 'UPDATED_ASSIGNMENT',
        target: assign.id,
        summary: `Assignment ${assign.code} updated (lastmod: ${assign.lastmod})`,
      });
    }
  }

  const prevVideoMap = new Map((prevManifest.videos || []).map((v) => [v.videoId, v]));
  for (const video of nextNormalizedPayload.videos) {
    const prev = prevVideoMap.get(video.videoId);
    if (!prev) {
      changes.push({
        type: 'NEW_VIDEO',
        target: video.videoId,
        summary: `New YouTube video detected: ${video.title}`,
      });
    } else if ((prev.chapters?.length || 0) !== (video.chapters?.length || 0)) {
      changes.push({
        type: 'UPDATED_VIDEO_CHAPTERS',
        target: video.videoId,
        summary: `Video chapters updated for ${video.title} (${video.chapters.length} chapters)`,
      });
    }
  }

  if (
    prevManifest.quarterMonitor?.detectedArchiveSlug !==
    nextNormalizedPayload.quarterMonitor?.detectedArchiveSlug
  ) {
    changes.push({
      type: 'QUARTER_ROLLOVER',
      target: 'cs193t',
      summary: `Stanford canonical site switched to ${nextNormalizedPayload.quarterMonitor.detectedArchiveSlug}`,
    });
  }

  if (changes.length === 0) {
    changes.push({
      type: 'METADATA_REFRESH',
      target: 'course-manifest',
      summary: 'Course metadata or extra readings refreshed.',
    });
  }

  return { changed: true, contentHash: nextHash, changes };
}
