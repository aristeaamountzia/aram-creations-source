import { CatalogPhoto, type PhotoFocalPoint } from './CatalogPhoto';
import { usePublicLanguage } from "../../lib/use-public-language";
import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Play } from 'lucide-react';
import { VideoPlayer } from '../VideoPlayer';
import { wixImagePreview } from '../../lib/wix-image-url';
import { localizedTerm } from '../../lib/public-copy';
import { portfolioMediaCaption } from '../../lib/portfolio-media-copy';

export interface GalleryMedia {
  url: string;
  type?: string;
  title?: string;
  /** Recorded focal point for this real photo (presentation only). */
  focalPoint?: PhotoFocalPoint;
  objectPosition?: string;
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
  const thumbnailStrip = useRef<HTMLDivElement>(null);
  const thumbnailRow = useRef<HTMLDivElement>(null);
  const [thumbnailOverflow, setThumbnailOverflow] = useState(false);
  const [thumbnailStripWidth, setThumbnailStripWidth] = useState<number>();

  useEffect(() => {
    const strip = thumbnailStrip.current;
    const row = thumbnailRow.current;
    if (!strip || !row) return;
    const update = () => {
      const button = strip.querySelector<HTMLElement>('.media-gallery-thumbnail');
      if (!button) return;
      const style = getComputedStyle(strip);
      const gap = parseFloat(style.columnGap) || 0;
      const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const step = button.getBoundingClientRect().width + gap;
      if (!step || !row.clientWidth) return;
      const withoutArrows = Math.max(1, Math.floor((row.clientWidth - padding + gap) / step));
      const overflow = media.length > withoutArrows;
      const arrowSpace = overflow ? 96 : 0;
      const slots = Math.min(media.length, Math.max(1, Math.floor((row.clientWidth - arrowSpace - padding + gap) / step)));
      setThumbnailOverflow(overflow);
      setThumbnailStripWidth(slots * step - gap + padding);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(row);
    return () => observer.disconnect();
  }, [media.length]);

  useEffect(() => {
    const strip = thumbnailStrip.current;
    const selected = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!strip || !selected) return;
    const left = selected.offsetLeft - strip.offsetLeft;
    if (left < strip.scrollLeft || left + selected.offsetWidth > strip.scrollLeft + strip.clientWidth) {
      strip.scrollTo({ left, behavior: 'instant' });
    }
  }, [currentIndex, media.length, thumbnailStripWidth]);
  const canZoom = Boolean(current?.url && current.url !== '/logo.svg' && current.url !== unavailablePhoto);
  const isVideo = current?.type === 'video';
  const videoPoster = media.find(item => item.type !== 'video' && item.url && item.url !== '/logo.svg')?.url;
  const caption = current?.title ? localizedTerm(portfolioMediaCaption(current.title, locale), locale) : '';
  const scrollThumbnails = (direction: -1 | 1) => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const strip = thumbnailStrip.current;
    const button = strip?.querySelector<HTMLElement>('.media-gallery-thumbnail');
    if (!strip || !button) return;
    const step = button.getBoundingClientRect().width + (parseFloat(getComputedStyle(strip).columnGap) || 0);
    strip.scrollTo({ left: (Math.round(strip.scrollLeft / step) + direction * 3) * step, behavior: reducedMotion ? 'instant' : 'smooth' });
  };
  const touchStartX = useRef<number | null>(null);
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
      } else if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        onActiveIndex(event.key === 'Home' ? 0 : media.length - 1);
      }
    }}>
      <div className="media-gallery-stage group relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border bg-stone-900" onTouchStart={event => { touchStartX.current = event.touches[0]?.clientX ?? null; }} onTouchEnd={event => { const start = touchStartX.current; const end = event.changedTouches[0]?.clientX; touchStartX.current = null; if (start !== null && end !== undefined && Math.abs(end - start) > 48) move(end < start ? 1 : -1); }} data-media-type={isVideo ? 'video' : 'image'} data-media-index={currentIndex}>
        {current && isVideo ? (
          <VideoPlayer url={current.url} title={caption || title} poster={videoPoster} autoPlay={autoPlayVideo} />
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
            fit="cover" focalPoint={current?.focalPoint} objectPosition={current?.objectPosition}
            className={`media-gallery-photo h-full w-full object-cover ${onOpen && canZoom ? 'cursor-zoom-in' : ''}`}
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
            <span className="media-gallery-count" data-video={isVideo} aria-live="polite">{currentIndex + 1} / {media.length}</span>
            <span className="media-gallery-dots" role="group" aria-label={t("Επιλογή media", "Choose media")}>
              {media.map((item, index) => (
                <button key={`dot-${item.url}-${index}`} type="button" className="media-gallery-dot" data-active={currentIndex === index || undefined}
                  aria-label={t(`Εμφάνιση media ${index + 1}`, `Show media ${index + 1}`)} aria-pressed={currentIndex === index}
                  onClick={() => onActiveIndex(index)} />
              ))}
            </span>
          </>
        )}
      </div>

      {caption && <p className="media-gallery-caption" lang={sourceTextLanguage(caption)}>{caption}</p>}

      {media.length > 1 && (
        <div ref={thumbnailRow} className="media-gallery-thumbnail-row">
          {thumbnailOverflow && <button type="button" className="media-gallery-thumbnail-arrow"
            aria-label={t("Προηγούμενες μικρογραφίες", "Previous thumbnails")}
            onClick={() => scrollThumbnails(-1)}><ChevronLeft aria-hidden="true" /></button>}
          <div ref={thumbnailStrip} className="media-gallery-thumbnails" style={thumbnailStripWidth ? { flex: `0 0 ${thumbnailStripWidth}px` } : undefined} role="group" aria-label={t("Επιλογή media", "Choose media")}>
          {media.map((item, index) => (
            <button
              key={`${item.url}-${index}`}
              type="button"
              onClick={() => onActiveIndex(index)}
              aria-label={t(`Εμφάνιση ${item.type === 'video' ? 'βίντεο' : 'εικόνας'} ${index + 1}`, `Show ${item.type === 'video' ? 'video' : 'image'} ${index + 1}`)}
              aria-pressed={currentIndex === index}
              data-selected={currentIndex === index || undefined}
              data-media-type={item.type === 'video' ? 'video' : 'image'}
              className="media-gallery-thumbnail"
            >
              {item.type === 'video' ? (
                <span className="relative flex h-full w-full items-center justify-center bg-stone-900 text-white">{videoPoster && <CatalogPhoto source={videoPoster} preview={wixImagePreview(videoPoster, 96)} alt="" decorativePlaceholder fit="cover" className="media-gallery-thumbnail-image absolute inset-0 h-full w-full object-cover opacity-60" />}<Play className="relative h-4 w-4 fill-current" aria-hidden="true" /></span>
              ) : (
                <CatalogPhoto source={item.url} preview={wixImagePreview(item.url, 96)} alt="" decorativePlaceholder fit="cover" focalPoint={item.focalPoint} objectPosition={item.objectPosition} className="media-gallery-thumbnail-image h-full w-full object-cover" />
              )}
            </button>
          ))}
          </div>
          {thumbnailOverflow && <button type="button" className="media-gallery-thumbnail-arrow"
            aria-label={t("Επόμενες μικρογραφίες", "Next thumbnails")}
            onClick={() => scrollThumbnails(1)}><ChevronRight aria-hidden="true" /></button>}
        </div>
      )}
    </div>
  );
}
