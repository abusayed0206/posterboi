import { load } from 'cheerio';
import TEST_DATA from './test-diary.json';

export interface DiaryEntry {
  title: string;
  year?: string;
  poster: string | null;
  uri: string;
  watched: number | null;
  rating: { text: string; score: number };
}

const DIARY_LIMIT = 200;

const scoreToTextMap: Record<string, string> = {
  '-1.0': 'None',
  '0.5': '½',
  '1.0': '★',
  '1.5': '★½',
  '2.0': '★★',
  '2.5': '★★½',
  '3.0': '★★★',
  '3.5': '★★★½',
  '4.0': '★★★★',
  '4.5': '★★★★½',
  '5.0': '★★★★★',
};

const originalImageCropRegex = /-0-.*-crop/;
const LARGE_CROP = '-0-230-0-345-crop';

function getPoster(description: string): string | null {
  const $ = load(description);
  const src = $('p img').attr('src');
  if (!src) {
    return null;
  }
  return src.replace(originalImageCropRegex, LARGE_CROP);
}

function getRating(memberRating: string): { text: string; score: number } {
  const score = parseFloat(memberRating);
  if (Number.isNaN(score)) {
    return { text: '', score: 0 };
  }
  return { text: scoreToTextMap[memberRating] ?? '', score };
}

export async function fetchDiary(
  username: string,
): Promise<{ entries: DiaryEntry[]; error: string | null }> {
  try {
    const response = await fetch(`https://letterboxd.com/${username}/rss/`);

    if (response.status === 404) {
      return { entries: [], error: '404. Letterboxd username not found.' };
    }
    if (response.status !== 200) {
      return {
        entries: [],
        error: `Something went wrong. Response from Letterboxd: ${response.status} ${response.statusText}`,
      };
    }

    const xml = await response.text();
    const $ = load(xml, { xmlMode: true });

    const entries: DiaryEntry[] = [];
    $('item').each((_, element) => {
      const $el = $(element);
      const uri = $el.find('link').html() ?? '';
      // Skip list items — only keep diary entries
      if (uri.includes('/list/')) {
        return;
      }

      const title = $el.find('letterboxd\\:filmTitle').text();
      const year = $el.find('letterboxd\\:filmYear').text();
      const watchedRaw = $el.find('letterboxd\\:watchedDate').text();
      const watched = +new Date(watchedRaw);
      const description = $el.find('description').text();
      const memberRating = $el.find('letterboxd\\:memberRating').text();

      entries.push({
        title,
        year: year || undefined,
        poster: getPoster(description),
        uri,
        watched: Number.isNaN(watched) ? null : watched,
        rating: getRating(memberRating),
      });
    });

    return { entries: entries.slice(0, DIARY_LIMIT), error: null };
  } catch (error) {
    return {
      entries: [],
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

interface TestEntry {
  type: string;
  date?: { published?: number; watched?: number };
  film?: { title?: string; year?: string; image?: { large?: string } };
  rating?: { text?: string; score?: number | null };
  uri?: string;
}

/** Offline test data — maps the bundled test-diary.json (letterboxd-api parsed shape) to DiaryEntry. */
export function fetchDiaryFromTestData(): { entries: DiaryEntry[]; error: null } {
  const entries: DiaryEntry[] = (TEST_DATA as TestEntry[])
    .filter((entry) => entry.type === 'diary')
    .map((entry) => ({
      title: entry.film?.title ?? '',
      year: entry.film?.year || undefined,
      poster: entry.film?.image?.large ?? null,
      uri: entry.uri ?? '',
      watched: entry.date?.watched ?? null,
      rating: {
        text: entry.rating?.text ?? '',
        score: typeof entry.rating?.score === 'number' ? entry.rating.score : 0,
      },
    }));

  return { entries: entries.slice(0, DIARY_LIMIT), error: null };
}
