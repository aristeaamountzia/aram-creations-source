import { usePublicLanguage } from "../../lib/use-public-language";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Play, X } from 'lucide-react';
import { galleryHeroCss, type HeroAppearance } from '../../lib/hero-appearance';
import { shouldRequestHeroScene } from '../../lib/hero-scene';

interface CollectionHeroProps {
  collection: 'shop' | 'portfolio';
  title: string;
  description: string;
  posterUrl?: string;
  appearance?: HeroAppearance;
  preview?: boolean;
  children?: ReactNode;
}

export function CollectionHero({ collection, title, description, posterUrl, appearance, preview = false, children }: CollectionHeroProps) {
  const { locale, t } = usePublicLanguage();
  const titleId = useId();
  const sceneId = useId();
  const phoneQuery = '(max-width: 639px)';
  const [userChoice, setUserChoice] = useState<boolean | null>(null);
  const [previewVisible, setPreviewVisible] = useState(!preview);
  const heroRef = useRef<HTMLElement>(null);
  // The 3D scene is the default hero. Each scene honors reduced-motion by
  // rendering its opening frame without autoplay; keep the selectable still
  // image as the fallback when the scene cannot load.
  const sceneRequested = shouldRequestHeroScene(userChoice, preview, previewVisible);
  const observer = useRef<MutationObserver | null>(null);
  const [scene, setScene] = useState('');
  const [ready, setReady] = useState(false);
  const [sceneFailed, setSceneFailed] = useState(false);
  const isShop = collection === 'shop';
  const base = isShop ? '/aram-hero-scenes/' : '/aram-hero-scenes/portfolio/';
  const target = isShop ? 'shop-catalog' : 'portfolio-catalog';
  const collectionsTarget = isShop ? 'shop-collections' : 'portfolio-collections';
  const primaryLabel = isShop
    ? t('Δες τη συλλογή', 'Explore the collection')
    : t('Δες τα έργα', 'View the work');
  const scenePoster = isShop ? `${base}poster.webp` : `${base}media/front.webp`;
  // The still shown while the scene loads must be the scene's own poster.
  // A catalog photo here reads as a broken hero on first load.
  const [unavailablePoster, setUnavailablePoster] = useState('');
  const chosenPoster = posterUrl?.trim();
  const stillPoster = chosenPoster && chosenPoster !== unavailablePoster ? chosenPoster : scenePoster;
  const poster = ready || !sceneRequested ? stillPoster : scenePoster;
  const showScene = sceneRequested && (!preview || previewVisible);
  // The Portfolio hero stays clean: no contact/action children are rendered
  // over or beside the guitar scene.
  const heroActions = isShop ? children : undefined;

  useEffect(() => {
    if (!preview) return;
    const element = heroRef.current;
    if (!element) return;
    if (!('IntersectionObserver' in window)) {
      setPreviewVisible(true);
      return;
    }
    const visibility = new IntersectionObserver(entries => setPreviewVisible(entries.some(entry => entry.isIntersecting)));
    visibility.observe(element);
    return () => visibility.disconnect();
  }, [preview]);

  useEffect(() => {
    setReady(false);
    setScene('');
    if (!showScene) return;
    const controller = new AbortController();
    // Embed the bundled scene document. Its resources stay on this origin and
    // normal page responses can keep their existing frame policy.
    fetch(`${base}index.html`, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('Scene unavailable');
      const markup = await response.text();
      if (controller.signal.aborted) return;
      if (!markup.includes('data-aram-scene')) throw new Error('Invalid scene');
      setScene(markup.replace('<head>', `<head><base href="${base}">`)
        .replace('<html lang="el">', `<html lang="${locale}" data-embedded>`));
    }).catch(() => {
      if (!controller.signal.aborted) { setSceneFailed(true); setUserChoice(false); }
    });
    return () => {
      controller.abort();
      observer.current?.disconnect();
    };
  }, [base, locale, showScene]);

  useEffect(() => {
    if (!showScene || ready) return;
    const timeout = window.setTimeout(() => {
      setSceneFailed(true);
      setUserChoice(false);
    }, 30_000);
    return () => window.clearTimeout(timeout);
  }, [showScene, ready, base, locale]);

  return (
    <section ref={heroRef} className="public-scene" data-collection={collection} data-preview={preview}
      aria-labelledby={titleId} style={galleryHeroCss(appearance) as CSSProperties}>
      <div className="public-scene-intro">
        <div className="public-scene-copy">
          <h1 id={titleId} lang={locale === 'en' && /\p{Script=Greek}/u.test(title) ? 'el' : undefined}>{title}</h1>
          {description && <p>{description}</p>}
        </div>
        {(heroActions || !preview) && <div className="public-scene-actions">
          {!preview && <a className="studio-primary" href={`#${collectionsTarget}`}
            onClick={event => {
              const destination = document.getElementById(collectionsTarget) ?? document.getElementById(target);
              if (destination) {
                event.preventDefault();
                destination.scrollIntoView({ block: 'start' });
              }
            }}>
            {primaryLabel}
          </a>}
          {heroActions}
        </div>}
      </div>
      <div id={sceneId} className="public-scene-stage" data-still={!showScene}>
        <button type="button" className="public-scene-toggle" data-scene-open={sceneRequested} aria-controls={sceneId} aria-expanded={sceneRequested}
          aria-label={sceneRequested ? t('Κλείσιμο 3D σκηνής', 'Close 3D scene') : sceneFailed ? t('Νέα προσπάθεια φόρτωσης 3D', 'Retry 3D scene') : t('Δες την 3D διαδικασία', 'Play the 3D process')}
          title={sceneRequested ? t('Κλείσιμο 3D σκηνής', 'Close 3D scene') : undefined}
          onClick={() => { setSceneFailed(false); setUserChoice(!sceneRequested); }}>
          {sceneRequested ? <X size={20} aria-hidden="true" /> : <><Play size={16} aria-hidden="true" /><span>{sceneFailed ? t('Νέα προσπάθεια φόρτωσης 3D', 'Retry 3D scene') : t('Δες την 3D διαδικασία', 'Play the 3D process')}</span></>}
        </button>
        <picture className="public-scene-still" hidden={ready && showScene}>
          <source media={phoneQuery} srcSet={poster} />
          <img src={poster} onError={() => { if (poster !== scenePoster) setUnavailablePoster(poster); }} alt={isShop ? t('Λεπτομέρεια ορχιδέας', 'Orchid detail') : t('Ζωγραφιστή κιθάρα', 'Painted guitar')} fetchPriority="high" />
        </picture>
        {scene && showScene && <iframe
          srcDoc={scene}
          title={isShop ? t('Διαδραστική ορχιδέα', 'Interactive orchid') : t('Διαδραστική ζωγραφιστή κιθάρα', 'Interactive painted guitar')}
          tabIndex={ready ? 0 : -1}
          aria-hidden={!ready}
          data-ready={ready}
          onLoad={event => {
            observer.current?.disconnect();
            const root = event.currentTarget.contentDocument?.querySelector('[data-aram-scene]');
            if (!root) { setSceneFailed(true); setUserChoice(false); return; }
            const sync = () => {
              if (root.hasAttribute('data-scene-error')) { setSceneFailed(true); setUserChoice(false); }
              else setReady(root.classList.contains('ready'));
            };
            observer.current = new MutationObserver(sync);
            observer.current.observe(root, { attributes: true, attributeFilter: ['class', 'data-scene-error'] });
            sync();
          }}
        />}
      </div>
      {preview && <div className="public-scene-brand" data-scene-brand={collection}>
        <img src={isShop ? '/logo.png' : '/logo-portfolio.png'} alt=""
          className="public-scene-brand-logo" width="30" height="40"
          decoding="async" referrerPolicy="no-referrer"
          onError={event => {
            const img = event.currentTarget;
            const fallback = isShop ? '/logo.svg' : '/logo-portfolio.svg';
            if (!img.src.endsWith(fallback)) img.src = fallback;
          }} />
        <span className="public-scene-brand-name">aramcreations</span>
      </div>}
    </section>
  );
}
