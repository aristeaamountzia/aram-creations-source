import { useState, type CSSProperties, type ImgHTMLAttributes } from 'react';
import { CatalogPhotoPlaceholder } from './CatalogPhotoPlaceholder';

/**
 * A focal point recorded against a real catalog photo. It is presentation
 * metadata only: it never alters the source image. Coordinates are
 * percentages of the frame (0–100); a CSS object-position string recorded
 * verbatim (for example "50% 35%") is equally accepted.
 */
export type PhotoFocalPoint = string | { x: number; y: number };

const OBJECT_POSITION_KEYWORDS = new Set(['left', 'right', 'top', 'bottom', 'center']);

/** Validate/normalise a focal point into a safe CSS object-position value. */
export function normalizeObjectPosition(focalPoint?: PhotoFocalPoint): string | undefined {
  if (!focalPoint) return undefined;
  if (typeof focalPoint !== 'string') {
    const { x, y } = focalPoint;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
    const clamp = (value: number) => Math.min(100, Math.max(0, value));
    return `${clamp(x)}% ${clamp(y)}%`;
  }
  const parts = focalPoint.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (parts.length < 1 || parts.length > 2) return undefined;
  const valid = parts.every(part => OBJECT_POSITION_KEYWORDS.has(part) || /^\d+(?:\.\d+)?%$/.test(part));
  return valid ? parts.join(' ') : undefined;
}

type CatalogPhotoProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet' | 'onError'> & {
  source?: string;
  preview?: { src?: string; srcSet?: string };
  onUnavailable?: () => void;
  decorativePlaceholder?: boolean;
  /** Recorded focal point for this real photo, applied as object-position. */
  focalPoint?: PhotoFocalPoint;
  /** Explicit object-position; takes precedence over focalPoint. */
  objectPosition?: string;
  /** How the photo fills its frame. Defaults to the caller's classes/CSS. */
  fit?: CSSProperties['objectFit'];
};

export function CatalogPhoto({
  source, preview, onUnavailable, decorativePlaceholder, focalPoint, objectPosition, fit, className, style, ...attributes
}: CatalogPhotoProps) {
  const [retrySource, setRetrySource] = useState<string>();
  const [failedSource, setFailedSource] = useState<string>();

  if (!source || source === '/logo.svg' || source === failedSource) {
    return <CatalogPhotoPlaceholder decorative={decorativePlaceholder} />;
  }

  const usePreview = retrySource !== source && Boolean(preview?.srcSet || (preview?.src && preview.src !== source));
  const position = normalizeObjectPosition(objectPosition) ?? normalizeObjectPosition(focalPoint);
  return <img
    loading="lazy"
    decoding="async"
    referrerPolicy="no-referrer"
    {...attributes}
    className={`catalog-photo${className ? ` ${className}` : ''}`}
    data-fit={fit}
    data-focal-point={position}
    style={{ ...style, ...(fit ? { objectFit: fit } : {}), ...(position ? { objectPosition: position } : {}) }}
    src={usePreview ? preview?.src || source : source}
    srcSet={usePreview ? preview?.srcSet : undefined}
    onError={() => {
      if (usePreview) {
        setRetrySource(source);
      } else {
        setFailedSource(source);
        onUnavailable?.();
      }
    }}
  />;
}
