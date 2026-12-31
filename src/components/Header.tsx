import { languageSwitchPath, publicPath } from '../lib/public-locale';
import { usePublicLanguage } from "../lib/use-public-language";
import React, { useEffect, useRef, useState } from 'react';
import { SectionMode } from '../types';
import { ShoppingBag, Heart } from 'lucide-react';
import { DesignStudio } from '../lib/design-studio';

interface HeaderProps {
  currentMode: SectionMode;
  onSelectMode: (mode: SectionMode) => void;
  cartCount: number;
  onOpenCart: () => void;
  design?: DesignStudio;
}

export const Header: React.FC<HeaderProps> = ({ currentMode, onSelectMode, cartCount, onOpenCart, design }) => {
  const { locale, t } = usePublicLanguage();
  const headerRef = useRef<HTMLElement>(null);
  const isPortfolio = currentMode === 'portfolio';

  const section = isPortfolio ? 'portfolio' : 'shop';
  const alternate = locale === 'en' ? 'el' : 'en';
  const [, setLocation] = useState(() => window.location.href);
  const { pathname, search, hash } = window.location;
  const languageHref = languageSwitchPath(alternate, section, search, hash, pathname);

  useEffect(() => {
    const syncLocation = () => setLocation(window.location.href);
    window.addEventListener('hashchange', syncLocation);
    window.addEventListener('popstate', syncLocation);
    window.addEventListener('aram:locationchange', syncLocation);
    return () => {
      window.removeEventListener('hashchange', syncLocation);
      window.removeEventListener('popstate', syncLocation);
      window.removeEventListener('aram:locationchange', syncLocation);
    };
  }, []);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const updateHeight = () => document.documentElement.style.setProperty('--aram-header-height', `${header.getBoundingClientRect().height}px`);
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  return (
    <header ref={headerRef} className="site-header sticky top-0 z-40 border-b" data-section={isPortfolio ? 'portfolio' : 'shop'}>
      <div className="header-inner max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="header-row">
          <button id="header-brand" type="button" onClick={() => { onSelectMode('shop'); window.scrollTo({ top: 0, behavior: 'instant' }); }}
            aria-label={t("Aram Creations, αρχική σελίδα", "Aram Creations home")}
            data-brand-name={design?.brandName || 'aram.creations'}
            className="header-brand flex min-w-0 items-center gap-2.5 text-left cursor-pointer">
            <img src={isPortfolio ? "/logo-portfolio.png" : "/logo.png"} alt="Aram Creations"
              referrerPolicy="no-referrer"
              decoding="async"
              width="36" height="48"
              className="header-brand-logo h-10 w-auto sm:h-11 shrink-0 object-contain"
              onError={(event) => {
                const img = event.currentTarget;
                const fallback = isPortfolio ? '/logo-portfolio.svg' : '/logo.svg';
                if (!img.src.endsWith(fallback)) img.src = fallback;
              }} />
            <span className="header-brand-text min-w-0">
              <span className="brand-name block whitespace-nowrap text-lg sm:text-xl font-semibold tracking-tight">{design?.brandName || 'aram.creations'}</span>
            </span>
          </button>
          <nav aria-label={t("Shop και Portfolio", "Shop and Portfolio")} className="section-entrances header-nav">
            <a id="nav-btn-shop" href={publicPath(locale)}
              aria-current={currentMode === 'shop' ? 'page' : undefined} data-active={currentMode === 'shop' || undefined} className="section-entrance entrance-shop cursor-pointer">
              <span>{(locale === 'el' && design?.shopNavLabel) || 'Shop'}</span>
            </a>
            <a id="nav-btn-portfolio" href={publicPath(locale, "portfolio")}
              aria-current={currentMode === 'portfolio' ? 'page' : undefined} data-active={currentMode === 'portfolio' || undefined} className="section-entrance entrance-portfolio cursor-pointer">
              <span>{(locale === 'el' && design?.portfolioNavLabel) || 'Portfolio'}</span>
            </a>
          </nav>
          <div className="header-actions flex items-center gap-1">
          <a href={languageHref} hrefLang={alternate} lang={alternate} aria-label={alternate === 'en' ? 'EN — English' : 'ΕΛ — Ελληνικά'} className="header-action header-action--language grid min-h-11 min-w-11 place-items-center rounded-lg border text-xs font-semibold">
            {alternate === 'en' ? 'EN' : 'ΕΛ'}
          </a>
          <button type="button" onClick={() => window.dispatchEvent(new Event('aram:show-favorites'))}
            aria-label={t("Προβολή αγαπημένων", "View favorites")}
            className="header-action header-action--favorites flex shrink-0 items-center justify-center min-h-11 min-w-11 rounded-lg border">
            <Heart className="header-action-icon h-[18px] w-[18px]" aria-hidden="true" />
          </button>
          <button type="button" onClick={onOpenCart}
            aria-label={t(`Προβολή καλαθιού${cartCount ? `, ${cartCount} προϊόντα` : ''}`, `View bag${cartCount ? `, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}` : ''}`)}
            className="header-action header-action--cart flex shrink-0 items-center gap-2 min-h-11 rounded-lg border px-3 py-2.5 text-xs font-medium cursor-pointer">
            <ShoppingBag className="header-action-icon h-[18px] w-[18px]" aria-hidden="true" /><span className="header-cart-label hidden sm:inline">{(locale === 'el' && design?.cartLabel) || t("Καλάθι", "Bag")}</span>
            {cartCount > 0 && <span className="header-cart-count rounded-full bg-stone-900 text-white w-5 h-5 text-[11px] flex items-center justify-center" aria-hidden="true">{cartCount}</span>}
          </button>
          </div>
        </div>
      </div>
    </header>
  );
};
