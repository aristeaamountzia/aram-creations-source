import type { JewelryItem } from '../types';

export interface MediaItemResolved {
  url: string;
  type: 'image' | 'video';
  focalPoint?: string | { x: number; y: number };
  objectPosition?: string;
}

/**
 * Extracts and normalizes all available media (images & videos) for any item
 */
export function getItemMediaList(item: JewelryItem): MediaItemResolved[] {
  const result: MediaItemResolved[] = [];
  const mediaList = Array.isArray(item.mediaList) ? item.mediaList : [];
  const seenUrls = new Set<string>(
    mediaList.filter(media => media?.url && media.showInShop === false).map(media => media.url),
  );

  const isVideo = (url: string, typeHint?: string) => {
    if (typeHint === 'video') return true;
    if (typeHint === 'image') return false;
    return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url);
  };

  for (const media of mediaList) {
    if (media?.url && !seenUrls.has(media.url)) {
      seenUrls.add(media.url);
      result.push({ url: media.url, type: isVideo(media.url, media.type) ? 'video' : 'image', ...(media.focalPoint ? { focalPoint: media.focalPoint } : {}), ...(media.objectPosition ? { objectPosition: media.objectPosition } : {}) });
    }
  }

  // 2. Check images array
  if (Array.isArray(item.images) && item.images.length > 0) {
    for (const url of item.images) {
      if (url && typeof url === 'string' && !seenUrls.has(url)) {
        seenUrls.add(url);
        result.push({
          url,
          type: isVideo(url) ? 'video' : 'image'
        });
      }
    }
  }

  // 3. Check videoUrl
  if ((item as any).videoUrl && !seenUrls.has((item as any).videoUrl)) {
    const vUrl = (item as any).videoUrl;
    seenUrls.add(vUrl);
    result.push({ url: vUrl, type: 'video' });
  }

  // 4. Check imageUrl / src
  const primaryUrl = item.imageUrl || item.src;
  if (primaryUrl && !seenUrls.has(primaryUrl)) {
    seenUrls.add(primaryUrl);
    result.unshift({
      url: primaryUrl,
      type: isVideo(primaryUrl, item.fileType) ? 'video' : 'image'
    });
  }

  // Fallback placeholder if completely empty
  if (result.length === 0) {
    result.push({
      url: '/logo.svg',
      type: 'image'
    });
  }

  return result;
}
