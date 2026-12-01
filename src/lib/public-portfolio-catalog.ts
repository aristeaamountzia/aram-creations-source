import { ART_ITEMS } from '../data';
import type { ArtItem } from '../types';
import { mergePublicPortfolio, type PublicSeoItem } from './public-seo';

// Confirmed archived in the catalog. Keep the complete seed in ART_ITEMS for
// management/recovery; do not present this stale record as an active fallback.
export const PUBLIC_PORTFOLIO_SEED = ART_ITEMS.filter(item => item.id !== 'drw-02');

export function publicPortfolioSnapshot(remote: PublicSeoItem[], fromCache: boolean, untitled: string): ArtItem[] | null {
  // A cached snapshot can predate an archive. Retain the curated fallback (or
  // last server-confirmed state) until the server supplies the current catalog.
  if (fromCache) return null;
  const overrides = remote.map(item => ({ ...ART_ITEMS.find(seed => seed.id === item.id), ...item }));
  return mergePublicPortfolio(PUBLIC_PORTFOLIO_SEED, overrides).map(data => {
    const primaryImg = data.imageUrl || data.image || data.src || '';
    const mediaList = data.mediaList?.length
      ? data.mediaList.map((media: any) => ({ url: media.url, type: media.type || 'image', title: media.title || data.title || data.name || '' }))
      : primaryImg ? [{ url: primaryImg, type: data.fileType || 'image', title: data.title || data.name || '' }] : [];
    return {
      ...data,
      title: data.title || data.name || untitled,
      description: data.description || data.notes || '',
      image: primaryImg,
      mediaList,
      videoUrl: data.videoUrl || (data.fileType === 'video' ? primaryImg : undefined),
    } as ArtItem;
  });
}
