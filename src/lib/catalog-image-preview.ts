import type { ImgHTMLAttributes } from 'react';

const OPTIMIZED_SITE = 'aramold.netlify.app';
const WIDTHS = [240, 384, 576, 768, 1024];
const PORTFOLIO_POSTER = '/assets/hero/portfolio-hero-v1.jpg';

// Keep this in step with the Image CDN allowlist. Archive, recovery and original uploads stay outside it.
const PUBLIC_IMAGE = /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/aramcreations-e1529\.firebasestorage\.app\/o\/jewelry%2[Ff](?:vinted-imports%2[Ff]|hero%2[Ff]shop%2[Ff])?(?:[A-Za-z0-9._~()+!-]|%(?:[01346789A-Fa-f][0-9A-Fa-f]|2[0-9A-Ea-e]|5[0-9ABD-Fabd-f]))+\.(?:[Jj][Pp][Ee]?[Gg]|[Pp][Nn][Gg]|[Ww][Ee][Bb][Pp])\?alt=media&token=[0-9A-Fa-f]{8}-(?:[0-9A-Fa-f]{4}-){3}[0-9A-Fa-f]{12}$/;

type PreviewProps = Pick<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet' | 'sizes' | 'onError'>;

function currentHostname() {
  return typeof window === 'undefined' ? '' : window.location.hostname;
}

function imageUrl(source: string, width: number) {
  return '/.netlify/images?' + new URLSearchParams({ url: source, w: String(width) });
}

export function catalogImagePreview(source: string, sizes: string, hostname = currentHostname()): PreviewProps {
  if (hostname !== OPTIMIZED_SITE || !PUBLIC_IMAGE.test(source)) return {};

  return {
    src: imageUrl(source, 384),
    srcSet: WIDTHS.map(width => imageUrl(source, width) + ' ' + width + 'w').join(', '),
    sizes,
    onError: ({ currentTarget: image }) => {
      if (!image.hasAttribute('srcset')) return;
      image.removeAttribute('srcset');
      image.src = source;
    },
  };
}

export function mobileHeroPoster(source: string, hostname = currentHostname()): string | undefined {
  if (hostname !== OPTIMIZED_SITE) return undefined;
  if (source === PORTFOLIO_POSTER) return imageUrl(source, 640);
  if (!PUBLIC_IMAGE.test(source) || !/%2[fF]hero%2[fF]shop%2[fF]/.test(source)) return undefined;
  // The Shop uses a tall mobile frame with an off-center crop. Preserve enough width for that crop.
  return imageUrl(source, 1280);
}
