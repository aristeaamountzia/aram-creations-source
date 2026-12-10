import { ART_ITEMS } from '../src/data';
import { ARCHIVED_PORTFOLIO_SEED } from './portfolio-recovery-seed';
import type { ArtItem, ArtMediaItem } from '../src/types';
import { mergePublicPortfolio, type PublicSeoItem } from '../src/lib/public-seo';

const string = (value: unknown) => typeof value === 'string' ? value : '';
const optionalString = (value: unknown) => string(value) || undefined;

function publicMediaUrl(value: unknown) {
  const url = string(value).trim();
  if (/^\/(?![\/\\])/.test(url) && !/[\\\u0000-\u0020]/.test(url)) return url;
  try {
    const parsed = new URL(url);
    if (!['https:', 'http:'].includes(parsed.protocol)) return '';
    // Older catalog overrides can still point at the Google demo video bucket.
    if (['commondatastorage.googleapis.com', 'storage.googleapis.com'].includes(parsed.hostname) &&
      parsed.pathname.startsWith('/gtv-videos-bucket/sample/')) return '';
    return url;
  } catch {
    return '';
  }
}

function projectArtwork(data: PublicSeoItem): ArtItem {
  const title = string(data.title || data.name) || 'Χωρίς Τίτλο';
  const mediaList: ArtMediaItem[] = [];
  if (Array.isArray(data.mediaList)) {
    for (const media of data.mediaList) {
      if (!media || media.showInShop === false) continue;
      const url = publicMediaUrl(media.url);
      if (url) mediaList.push({ url, type: media.type === 'video' ? 'video' : 'image', title: string(media.title) || title });
    }
  } else {
    const image = publicMediaUrl(data.imageUrl || data.image || data.src);
    if (image) mediaList.push({ url: image, type: data.fileType === 'video' ? 'video' : 'image', title });
    const video = publicMediaUrl(data.videoUrl);
    if (video && !mediaList.some(media => media.url === video)) mediaList.push({ url: video, type: 'video', title });
  }

  return {
    id: data.id,
    title,
    titleEn: optionalString(data.titleEn),
    description: string(data.description),
    descriptionEn: optionalString(data.descriptionEn),
    category: string(data.category),
    categoryTitle: optionalString(data.categoryTitle),
    year: string(data.year),
    medium: string(data.medium),
    mediumEn: optionalString(data.mediumEn),
    dimensions: optionalString(data.dimensions),
    status: optionalString(data.status),
    featured: data.featured === true,
    portfolioOrder: typeof data.portfolioOrder === 'number' && Number.isFinite(data.portfolioOrder) ? data.portfolioOrder : undefined,
    details: Array.isArray(data.details) ? data.details.filter((detail: unknown) => typeof detail === 'string') : undefined,
    image: mediaList[0]?.url || '',
    mediaList,
  };
}

export function projectPublicPortfolio(remote: PublicSeoItem[], id?: string): ArtItem[] {
  const seed = ART_ITEMS.filter(item => id === undefined || item.id === id);
  const seedById = new Map(seed.map(item => [item.id, item]));
  const archiveId = ARCHIVED_PORTFOLIO_SEED.id;
  // The archived seed can supplement an override only after explicit restoration.
  const overrides = remote
    .filter(item => item.id !== archiveId || item.isDeleted === false && item.deletedAt === null)
    .map(item => ({ ...(item.id === archiveId ? ARCHIVED_PORTFOLIO_SEED : seedById.get(item.id)), ...item }));
  return mergePublicPortfolio(seed, overrides).map(projectArtwork);
}
