import { usePublicLanguage } from "../../lib/use-public-language";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Pause, Play, X } from 'lucide-react';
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

export function CollectionHero(props: CollectionHeroProps) {
  return props.preview ? <CollectionHeroPreview {...props} /> : <PublicCollectionScene {...props} />;
}

function PublicCollectionScene({ collection, title, description, posterUrl, appearance, children }: CollectionHeroProps) {
  const { locale, t } = usePublicLanguage();
  const reducedMotion = useReducedMotion();
  const titleId = useId();
  const sceneId = useId();
  const phoneQuery = '(max-width: 639px)';
  const [isPhone, setIsPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia(phoneQuery).matches);
  const [sceneRequested, setSceneRequested] = useState(true);
  const [scene, setScene] = useState('');
  const [ready, setReady] = useState(false);
  const isShop = collection === 'shop';
  const base = isShop ? '/aram-hero-scenes/' : '/aram-hero-scenes/portfolio/';
  const target = isShop ? 'shop-catalog' : 'portfolio-catalog';
  const scenePoster = isShop ? `${base}poster.webp` : `${base}media/front.webp`;
  // The still shown while the scene loads must be the scene's own poster.
  // A catalog photo here reads as a broken hero on first load.
  const desktopPoster = scenePoster;
  const showScene = sceneRequested && !reducedMotion;

  useEffect(() => {
    const query = window.matchMedia(phoneQuery);
    const update = () => setIsPhone(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (location.hash !== `#${target}`) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById(target)?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);

  useEffect(() => {
    setReady(false);
    setScene('');
    if (!showScene) return;
    const controller = new AbortController();
    // Embed the bundled scene document. Its resources stay on this origin and
    // normal page responses can keep their existing frame policy.
    fetch(`${base}index.html`, { signal: controller.signal }).then(async response => {
      if (!response.ok) return;
      const markup = await response.text();
      if (!markup.includes('data-aram-scene') || controller.signal.aborted) return;
      setScene(markup.replace('<head>', `<head><base href="${base}">`)
        .replace('<html lang="el">', `<html lang="${locale}" data-embedded>`));
    }).catch(() => {
      // The still image remains available if the scene can't load.
    });
    return () => controller.abort();
  }, [base, locale, showScene]);

  return (
    <section className="public-scene" data-collection={collection} data-expanded={isPhone && sceneRequested}
      aria-labelledby={titleId} style={galleryHeroCss(appearance) as CSSProperties}>
      <div className="public-scene-intro">
        <div>
          <h1 id={titleId} lang={locale === 'en' && /\p{Script=Greek}/u.test(title) ? 'el' : undefined}>{title}</h1>
          {description && <p>{description}</p>}
        </div>
        <div className="public-scene-actions">
          <a className="studio-primary" href={`#${target}`} onClick={event => {
            const catalog = document.getElementById(target);
            if (!catalog) return;
            event.preventDefault();
            catalog.focus({ preventScroll: true });
            catalog.scrollIntoView({ block: 'start' });
          }}>{isShop ? t('Δες τη συλλογή', 'Explore the collection') : t('Δες τα έργα', 'View the work')}</a>
          {children}
          <p className="public-scene-note">{isShop
            ? t('Αποστολή σε όλη την Ελλάδα · Κάθε κομμάτι μοναδικό', 'Shipping across Greece · Every piece unique')
            : t('Επιλεγμένα έργα και πειράματα', 'Selected works and experiments')}</p>
        </div>
        <a className="public-scene-scroll-cue" href={`#${target}`} aria-label={t('Κύλιση προς τα κάτω', 'Scroll down')}>
          <span>{t('Δες παρακάτω', 'Scroll')}</span>
          <span aria-hidden="true" className="public-scene-scroll-arrow">↓</span>
        </a>
      </div>
      <button type="button" className="public-scene-toggle" aria-controls={sceneId} aria-expanded={sceneRequested}
        onClick={() => setSceneRequested(value => !value)}>
        {sceneRequested ? <X size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
        {sceneRequested ? t('Κλείσιμο 3D σκηνής', 'Close 3D scene') : t('Δες την 3D διαδικασία', 'Play the 3D process')}
      </button>
      <div id={sceneId} className="public-scene-stage" data-still={!showScene}>
        <picture className="public-scene-still" hidden={ready && showScene}>
          <source media={phoneQuery} srcSet={scenePoster} />
          <img src={desktopPoster} alt={isShop ? t('Λεπτομέρεια ορχιδέας', 'Orchid detail') : t('Ζωγραφιστή κιθάρα', 'Painted guitar')} fetchPriority="high" />
        </picture>
        {scene && showScene && <iframe
          srcDoc={scene}
          title={isShop ? t('Διαδραστική ορχιδέα', 'Interactive orchid') : t('Διαδραστική ζωγραφιστή κιθάρα', 'Interactive painted guitar')}
          tabIndex={ready ? 0 : -1}
          aria-hidden={!ready}
          data-ready={ready}
          onLoad={event => {
            setReady(Boolean(event.currentTarget.contentDocument?.querySelector('[data-aram-scene] canvas')));
          }}
        />}
      </div>
    </section>
  );
}

function CollectionHeroPreview({ collection, title, description, videoUrl, posterUrl, appearance, preview = false, children }: CollectionHeroProps) {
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
