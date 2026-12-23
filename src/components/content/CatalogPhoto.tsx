import { useState, type ImgHTMLAttributes } from 'react';
import { CatalogPhotoPlaceholder } from './CatalogPhotoPlaceholder';

type CatalogPhotoProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet' | 'onError'> & {
  source?: string;
  preview?: { src?: string; srcSet?: string };
  onUnavailable?: () => void;
  decorativePlaceholder?: boolean;
};

export function CatalogPhoto({ source, preview, onUnavailable, decorativePlaceholder, ...attributes }: CatalogPhotoProps) {
  const [retrySource, setRetrySource] = useState<string>();
  const [failedSource, setFailedSource] = useState<string>();

  if (!source || source === '/logo.svg' || source === failedSource) {
    return <CatalogPhotoPlaceholder decorative={decorativePlaceholder} />;
  }

  const usePreview = retrySource !== source && Boolean(preview?.srcSet || (preview?.src && preview.src !== source));
  return <img
    loading="lazy"
    decoding="async"
    referrerPolicy="no-referrer"
    {...attributes}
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
