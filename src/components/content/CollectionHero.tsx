import { usePublicLanguage } from "../../lib/use-public-language";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Play, X } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { galleryHeroCss, type HeroAppearance } from '../../lib/hero-appearance';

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
  const reducedMotion = useReducedMotion();
  const titleId = useId();
  const sceneId = useId();
  const phoneQuery = '(max-width: 639px)';
  const [isPhone, setIsPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia(phoneQuery).matches);
  const [userChoice, setUserChoice] = useState<boolean | null>(null);
  const sceneRequested = userChoice ?? (!reducedMotion && !preview);
  const observer = useRef<MutationObserver | null>(null);
  const [scene, setScene] = useState('');
  const [ready, setReady] = useState(false);
  const [sceneFailed, setSceneFailed] = useState(false);
  const isShop = collection === 'shop';
  const base = isShop ? '/aram-hero-scenes/' : '/aram-hero-scenes/portfolio/';
  const target = isShop ? 'shop-catalog' : 'portfolio-catalog';
  const scenePoster = isShop ? `${base}poster.webp` : `${base}media/front.webp`;
  // The still shown while the scene loads must be the scene's own poster.
  // A catalog photo here reads as a broken hero on first load.
  const [unavailablePoster, setUnavailablePoster] = useState('');
  const chosenPoster = posterUrl?.trim();
  const stillPoster = chosenPoster && chosenPoster !== unavailablePoster ? chosenPoster : scenePoster;
  const poster = ready || !sceneRequested ? stillPoster : scenePoster;
  const showScene = sceneRequested;

  useEffect(() => {
    const query = window.matchMedia(phoneQuery);
    const update = () => setIsPhone(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (preview || location.hash !== `#${target}`) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById(target)?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [preview, target]);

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
    <section className="public-scene" data-collection={collection} data-preview={preview} data-expanded={isPhone && sceneRequested}
      aria-labelledby={titleId} style={galleryHeroCss(appearance) as CSSProperties}>
      <div className="public-scene-intro">
        <div>
          <h1 id={titleId} lang={locale === 'en' && /\p{Script=Greek}/u.test(title) ? 'el' : undefined}>{title}</h1>
          {description && <p>{description}</p>}
        </div>
        <div className="public-scene-actions">
          {preview ? <span className="studio-primary">{isShop ? t('Δες τη συλλογή', 'Explore the collection') : t('Δες τα έργα', 'View the work')}</span> : <a className="studio-primary" href={`#${target}`} onClick={event => {
            const catalog = document.getElementById(target);
            if (!catalog) return;
            event.preventDefault();
            catalog.focus({ preventScroll: true });
            catalog.scrollIntoView({ block: 'start' });
          }}>{isShop ? t('Δες τη συλλογή', 'Explore the collection') : t('Δες τα έργα', 'View the work')}</a>}
          {children}
          <p className="public-scene-note">{isShop
            ? t('Αποστολή σε όλη την Ελλάδα · Κάθε κομμάτι μοναδικό', 'Shipping across Greece · Every piece unique')
            : t('Επιλεγμένα έργα και πειράματα', 'Selected works and experiments')}</p>
        </div>
        {!preview && <a className="public-scene-scroll-cue" href={`#${target}`} aria-label={t('Κύλιση προς τα κάτω', 'Scroll down')}>
          <span>{t('Δες παρακάτω', 'Scroll')}</span>
          <span aria-hidden="true" className="public-scene-scroll-arrow">↓</span>
        </a>}
      </div>
      <button type="button" className="public-scene-toggle" aria-controls={sceneId} aria-expanded={sceneRequested}
        onClick={() => { setSceneFailed(false); setUserChoice(!sceneRequested); }}>
        {sceneRequested ? <X size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
        {sceneRequested ? t('Κλείσιμο 3D σκηνής', 'Close 3D scene') : sceneFailed ? t('Νέα προσπάθεια φόρτωσης 3D', 'Retry 3D scene') : t('Δες την 3D διαδικασία', 'Play the 3D process')}
      </button>
      <div id={sceneId} className="public-scene-stage" data-still={!showScene}>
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
    </section>
  );
}
