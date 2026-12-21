import { CatalogPhoto } from './CatalogPhoto';
import { usePublicLanguage } from "../../lib/use-public-language";
import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Play } from 'lucide-react';
import { VideoPlayer } from '../VideoPlayer';
import { wixImagePreview } from '../../lib/wix-image-url';
import { localizedTerm } from '../../lib/public-copy';
import { portfolioMediaCaption } from '../../lib/portfolio-media-copy';

export interface GalleryMedia {
  url: string;
  type?: string;
  title?: string;
}

function sourceTextLanguage(value?: string) {
  return value && /\p{Script=Greek}/u.test(value) ? 'el' : undefined;
}

interface MediaGalleryProps {
  media: GalleryMedia[];
  activeIndex: number;
  onActiveIndex: (index: number) => void;
  title: string;
  onOpen?: (index: number) => void;
  autoPlayVideo?: boolean;
}

export function MediaGallery({ media, activeIndex, onActiveIndex, title, onOpen, autoPlayVideo = true }: MediaGalleryProps) {
  const { locale, t } = usePublicLanguage();
  const current = media[activeIndex] || media[0];
  const currentIndex = Math.max(0, media.indexOf(current));
  const [unavailablePhoto, setUnavailablePhoto] = useState<string>();
  const canZoom = Boolean(current?.url && current.url !== '/logo.svg' && current.url !== unavailablePhoto);
  const isVideo = current?.type === 'video';
  const caption = current?.title ? localizedTerm(portfolioMediaCaption(current.title, locale), locale) : '';
  const move = (direction: -1 | 1) => {
    if (media.length < 2) return;
    onActiveIndex((currentIndex + direction + media.length) % media.length);
  };

  return (
    <div className="media-gallery flex flex-col" onKeyDown={event => {
      if (media.length < 2 || !(event.target as HTMLElement).closest('button')) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        move(event.key === 'ArrowLeft' ? -1 : 1);
      }
    }}>
      <div className="media-gallery-stage group relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border bg-stone-100">
        {current && isVideo ? (
          <VideoPlayer url={current.url} title={current.title || title} autoPlay={autoPlayVideo} />
        ) : (
          <CatalogPhoto
            key={current?.url}
            source={current?.url}
            preview={current ? wixImagePreview(current.url, 480) : undefined}
            onUnavailable={() => setUnavailablePhoto(current?.url)}
            alt={caption || title}
            lang={sourceTextLanguage(caption)}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            className={`h-full w-full object-contain ${onOpen && canZoom ? 'cursor-zoom-in' : ''}`}
            onClick={canZoom && onOpen ? () => onOpen(currentIndex) : undefined}
          />
        )}

        {canZoom && onOpen && (
          <button type="button" onClick={() => onOpen(currentIndex)} aria-label={isVideo ? t("Πλήρης προβολή βίντεο", "Full-screen video") : t("Πλήρης μεγέθυνση εικόνας", "Enlarge image")} className="media-gallery-zoom">
            <Maximize2 aria-hidden="true" />
          </button>
        )}

        {media.length > 1 && (
          <>
            <button type="button" onClick={() => move(-1)} aria-label={t("Προηγούμενο πολυμέσο", "Previous media")} className="media-gallery-arrow media-gallery-arrow--previous"><ChevronLeft aria-hidden="true" /></button>
            <button type="button" onClick={() => move(1)} aria-label={t("Επόμενο πολυμέσο", "Next media")} className="media-gallery-arrow media-gallery-arrow--next"><ChevronRight aria-hidden="true" /></button>
            <span className="media-gallery-count" aria-live="polite">{currentIndex + 1} / {media.length}</span>
          </>
        )}
      </div>

      {caption && <p className="media-gallery-caption" lang={sourceTextLanguage(caption)}>{caption}</p>}

      {media.length > 1 && (
        <div className="media-gallery-thumbnails horizontal-scrollbar" aria-label={t("Επιλογή media", "Choose media")}>
          {media.map((item, index) => (
            <button
              key={`${item.url}-${index}`}
              type="button"
              onClick={() => onActiveIndex(index)}
              aria-label={t(`Εμφάνιση ${item.type === 'video' ? 'βίντεο' : 'εικόνας'} ${index + 1}`, `Show ${item.type === 'video' ? 'video' : 'image'} ${index + 1}`)}
              aria-pressed={currentIndex === index}
              className="media-gallery-thumbnail"
            >
              {item.type === 'video' ? (
                <span className="flex h-full w-full items-center justify-center bg-stone-900 text-white"><Play className="h-4 w-4 fill-current" aria-hidden="true" /></span>
              ) : (
                <CatalogPhoto source={item.url} preview={wixImagePreview(item.url, 96)} alt="" decorativePlaceholder className="h-full w-full object-cover" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
