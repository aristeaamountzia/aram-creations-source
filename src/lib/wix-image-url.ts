const WIX_IMAGE_HOST = 'static.wixstatic.com';

/** Return a cached Wix CDN thumbnail URL for public Wix media, leaving all other sources untouched. */
export function wixImageFitUrl(value: unknown, maxDimension = 760): string {
  if (typeof value !== 'string') return '';
  let url: URL;
  try { url = new URL(value); } catch { return value; }
  if (url.protocol !== 'https:' || url.hostname !== WIX_IMAGE_HOST || !url.pathname.startsWith('/media/') ||
      /\/v1\//i.test(url.pathname) || !/\.(?:png|jpe?g|webp)$/i.test(url.pathname) ||
      !Number.isInteger(maxDimension) || maxDimension < 1 || maxDimension > 5000) return value;
  url.pathname = `${url.pathname}/v1/fit/w_${maxDimension},h_${maxDimension}/file.webp`;
  return url.href;
}
