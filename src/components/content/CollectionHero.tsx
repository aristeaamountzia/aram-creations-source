import { usePublicLanguage } from "../../lib/use-public-language";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { FALLBACK_HERO_SNAPSHOT, heroPosterFor, shopHeroPoster } from '../../lib/hero-media';
import { videoLink } from '../../lib/video-links';
import { VideoPlayer } from '../VideoPlayer';
import { galleryHeroCss, type HeroAppearance } from '../../lib/hero-appearance';
import { mobileHeroPoster } from '../../lib/catalog-image-preview';

interface CollectionHeroProps {
  collection: 'shop' | 'portfolio';
  title: string;
  description: string;
  videoUrl: string;
  posterUrl?: string;
  appearance?: HeroAppearance;
  preview?: boolean;
  children?: ReactNode;
}

function startMutedVideo(video: HTMLVideoElement) {
  video.muted = true;
  video.defaultMuted = true;
  if (video.paused) void video.play().catch(() => {});
}

export function CollectionHero({ collection, title, description, videoUrl, posterUrl, appearance, preview = false, children }: CollectionHeroProps) {
  const { t } = usePublicLanguage();
  const reducedMotion = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [userRequestedPlay, setUserRequestedPlay] = useState(false);
  const [failed, setFailed] = useState(false);
  const [useFallback, setUseFallback] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const target = collection === 'shop' ? 'shop-catalog' : 'portfolio-catalog';
  const titleId = useId();
  const isShop = collection === 'shop';
  const shopPoster = shopHeroPoster(posterUrl);
  const poster = isShop ? shopPoster.src : heroPosterFor(videoUrl) || '/assets/hero/portfolio-hero-v1.jpg';
  const mobilePoster = preview ? undefined : (isShop ? shopPoster.mobile : undefined) ?? mobileHeroPoster(poster);
  const fallback = isShop ? FALLBACK_HERO_SNAPSHOT.heroVideoUrl : FALLBACK_HERO_SNAPSHOT.portfolioHeroVideoUrl;
  const source = useFallback ? fallback : videoUrl;
  const externalVideo = videoLink(source);
  const autoplay = Boolean(videoUrl) && !preview && !paused && !failed && (isShop ? userRequestedPlay : !reducedMotion || userRequestedPlay);
  const videoIsPlaying = autoplay && (Boolean(externalVideo) || playing);
  useEffect(() => {
    if (!autoplay || externalVideo) return;
    const resume = () => {
      if (video.current && !document.hidden) startMutedVideo(video.current);
    };
    resume();
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
    // Some browser settings require a gesture even for muted playback.
    window.addEventListener('pointerdown', resume, { passive: true });
    window.addEventListener('keydown', resume);
    return () => {
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('pageshow', resume);
      window.removeEventListener('pointerdown', resume);
      window.removeEventListener('keydown', resume);
    };
  }, [autoplay, source, Boolean(externalVideo)]);

  return (
    <section className={`collection-hero gallery-hero gallery-hero--${collection}${preview ? ' gallery-hero--preview' : ''}`}
      aria-labelledby={titleId} style={galleryHeroCss(appearance) as CSSProperties}>
      <div className="collection-hero-copy">
        {preview ? <h3 className="collection-title" id={titleId}>{title}</h3> : <h1 className="collection-title" id={titleId}>{title}</h1>}
        {description && <p className="collection-intro">{description}</p>}
        <div className="collection-hero-actions">
          {preview ? <span className="studio-primary">{isShop ? t("Δείτε τη συλλογή", "Explore the collection") : t("Δείτε τα έργα", "View the work")}</span> : <a className="studio-primary" href={`#${target}`} onClick={(event) => {
            const catalog = document.getElementById(target);
            if (!catalog) return;
            event.preventDefault();
            catalog.focus({ preventScroll: true });
            catalog.scrollIntoView({ block: 'start' });
          }}>{isShop ? t("Δείτε τη συλλογή", "Explore the collection") : t("Δείτε τα έργα", "View the work")}</a>}
          {children}
          {isShop && !preview && Boolean(videoUrl) && !failed && (
            <button className="gallery-motion-pause" type="button"
              aria-label={videoIsPlaying ? t("Παύση βίντεο", "Pause video") : t("Αναπαραγωγή βίντεο", "Play video")}
              onClick={() => {
                if (videoIsPlaying) {
                  setPaused(true);
                  setUserRequestedPlay(false);
                } else {
                  setPaused(false);
                  setUserRequestedPlay(true);
                }
              }}>
              {videoIsPlaying ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            </button>
          )}
        </div>
      </div>
      <div className="collection-hero-media">
        {poster && (mobilePoster ? (
          <picture>
            <source media="(max-width: 767px)" srcSet={mobilePoster} />
            <img src={poster} alt="" fetchPriority="high" decoding="async" onError={({ currentTarget }) =>
              currentTarget.parentElement?.querySelector('source')?.removeAttribute('srcset')} />
          </picture>
        ) : <img src={poster} alt="" fetchPriority="high" decoding="async" />)}
        {autoplay && (externalVideo ? (
          <div className="hero-embed absolute inset-0">
            <VideoPlayer url={videoUrl} title={t(`Βίντεο ${collection}`, `${collection} video`)} autoPlay background />
          </div>
        ) : (
          <video key={source} ref={video} src={source} poster={poster} autoPlay muted loop playsInline preload="auto" aria-hidden="true"
            onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)}
            onCanPlay={event => startMutedVideo(event.currentTarget)}
            onError={() => {
              setPlaying(false);
              if (source !== fallback) setUseFallback(true);
              else setFailed(true);
            }} />
        ))}
      </div>
    </section>
  );
}
