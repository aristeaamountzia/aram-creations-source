import { CatalogPhoto } from './content/CatalogPhoto';
import { localizedArt, localizedArtDimensions, localizedCategory, localizedCategoryTitle } from '../lib/portfolio-copy';
import { ARAM_BRAND_NAME, localizedTerm, publicTextLanguage } from '../lib/public-copy';
import { portfolioItemId, portfolioItemPath } from '../lib/public-locale';
import { usePublicLanguage } from "../lib/use-public-language";
import { usePortfolioDesign } from '../lib/use-portfolio-design';
import { portfolioStatusLabel } from '../lib/portfolio-settings';
import { portfolioMedia } from '../lib/video-links';
import { wixImagePreview } from '../lib/wix-image-url';
import { catalogImagePreview } from '../lib/catalog-image-preview';
import { ImageLightbox } from './ImageLightbox';
import { pickHeroSnapshot } from '../lib/hero-media';
import { CollectionHero } from './content/CollectionHero';
import { CollectionCircles } from './content/CollectionCircles';
import { ContentCard } from './content/ContentCard';
import { DetailView } from './content/DetailView';
import { FilterBar } from './content/FilterBar';
import { MediaGallery } from './content/MediaGallery';
import { SectionShell } from './content/SectionShell';
import { StatusBadge } from './content/StatusBadge';
import { initialHeroSnapshot, cacheHeroSnapshot } from '../lib/hero-media';
import { sanitizeVintedDescription } from '../lib/vinted-sanitizer';
import React, { useState, useEffect, useMemo } from 'react';
import { CategoryId, ArtItem, ArtMediaItem } from '../types';
import { CATEGORIES } from '../data';
import { sortPortfolio } from '../lib/portfolio-order';
import { db } from '../firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { Palette, Mail, ArrowUpRight, Filter, Search, Heart, Share2, X, Play, Check, Info, LayoutGrid, List as ListIcon } from 'lucide-react';
interface PortfolioViewProps {
    onContactArtist: (item?: ArtItem) => void;
}
export const PortfolioView: React.FC<PortfolioViewProps> = ({ onContactArtist }) => {
  const { locale, t } = usePublicLanguage();
    // Only the 8 independent art categories (excluding jewelry which is in Shop)
    const design = usePortfolioDesign();
    const artCategories = design.categories;
    const [sourceItems, setItems] = useState<ArtItem[]>([]);
    const [catalogState, setCatalogState] = useState<'loading' | 'ready' | 'unavailable'>('loading');
    const [catalogAttempt, setCatalogAttempt] = useState(0);
    const items = useMemo(() => sourceItems.map(item => localizedArt(item, locale)), [sourceItems, locale]);
    const [selectedCatId, setSelectedCatId] = useState<CategoryId | 'all'>('all');
    const [searchTerm, setSearchTerm] = useState('');
    const [filterMode, setFilterMode] = useState<'all' | 'favorites'>('all');
    const [heroImageUrl, setHeroImageUrl] = useState(() => initialHeroSnapshot().portfolioHeroImageUrl);
    useEffect(() => onSnapshot(doc(db, 'settings', 'shop'), { includeMetadataChanges: true }, snapshot => {
        if (snapshot.metadata.fromCache && !snapshot.exists()) return;
        const data = snapshot.data();
        setHeroImageUrl(pickHeroSnapshot(data).portfolioHeroImageUrl);
        if (data) cacheHeroSnapshot(data);
    }, error => console.warn('Portfolio hero settings could not be loaded:', error)), []);
    const [sortBy, setSortBy] = useState<'default' | 'newest' | 'title' | 'category'>('default');
    const [layout, setLayout] = useState<'grid' | 'list'>(() => {
        try { return localStorage.getItem('aram_portfolio_layout') === 'list' ? 'list' : 'grid'; }
        catch { return 'grid'; }
    });
    const selectLayout = (value: 'grid' | 'list') => {
        setLayout(value);
        try { localStorage.setItem('aram_portfolio_layout', value); } catch {}
    };
    const [favorites, setFavorites] = useState<string[]>(() => {
        try {
            const saved = JSON.parse(localStorage.getItem('aram_portfolio_favorites') || '[]');
            return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [];
        }
        catch {
            return [];
        }
    });
    // Modal Detail state
    const [selectedItem, setSelectedItem] = useState<ArtItem | null>(null);
    const selectedCategory = artCategories.find(category => category.id === selectedItem?.category);
    const [sharedId, setSharedId] = useState(() => portfolioItemId(window.location.hash));
    const [shareError, setShareError] = useState('');
    const [activeMediaIdx, setActiveMediaIdx] = useState<number>(0);
    const [isZoomOpen, setIsZoomOpen] = useState(false);
    const [copiedToast, setCopiedToast] = useState(false);
    // Sync favorites to localStorage
    useEffect(() => {
        try {
            localStorage.setItem('aram_portfolio_favorites', JSON.stringify(favorites));
        }
        catch (e) {
            console.warn('Failed to persist favorites', e);
        }
    }, [favorites]);
    const closeItemDetail = () => {
        setSelectedItem(null);
        setSharedId(null);
        if (window.location.hash.startsWith('#portfolio/')) {
            window.location.replace('#portfolio');
        }
    };
    useEffect(() => {
        const syncSharedItem = () => {
            const id = portfolioItemId(window.location.hash);
            setSharedId(id);
            setActiveMediaIdx(0);
            if (!id) setSelectedItem(null);
        };
        window.addEventListener('hashchange', syncSharedItem);
        window.addEventListener('popstate', syncSharedItem);
        return () => {
            window.removeEventListener('hashchange', syncSharedItem);
            window.removeEventListener('popstate', syncSharedItem);
        };
    }, []);
    useEffect(() => {
        if (!sharedId)
            return;
        const sharedItem = items.find((item) => item.id === sharedId);
        setSelectedItem(sharedItem ?? null);
    }, [items, sharedId]);
    useEffect(() => {
        const controller = new AbortController();
        setCatalogState('loading');
        fetch('/api/public-portfolio', { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) })
            .then(async response => {
                if (!response.ok) throw new Error('Public Portfolio unavailable');
                const catalog: unknown = await response.json();
                if (!Array.isArray(catalog)) throw new Error('Invalid public Portfolio response');
                if (controller.signal.aborted) return;
                setItems(catalog);
                setCatalogState('ready');
            })
            .catch(() => {
                if (!controller.signal.aborted) setCatalogState('unavailable');
            });
        return () => controller.abort();
    }, [catalogAttempt]);
    const toggleFavorite = (id: string, e?: React.MouseEvent) => {
        if (e)
            e.stopPropagation();
        setFavorites((prev) => prev.includes(id) ? prev.filter((fid) => fid !== id) : [...prev, id]);
    };
    const getItemMediaList = portfolioMedia;
    // Helper to check if item has video
    const itemHasVideo = (item: ArtItem): boolean => {
        if (item.videoUrl)
            return true;
        if (item.mediaList && item.mediaList.some((m) => m.type === 'video'))
            return true;
        return getItemMediaList(item).some(m => m.type === 'video');
    };
    // Filter and sort items
    const filteredAndSortedItems = useMemo(() => {
        let result = items.filter((item) => {
            // Category filter
            if (selectedCatId !== 'all' && item.category !== selectedCatId) {
                return false;
            }
            if (filterMode === 'favorites' && !favorites.includes(item.id)) {
                return false;
            }
            // Search term
            if (searchTerm.trim()) {
                const q = searchTerm.toLowerCase();
                const titleMatch = item.title?.toLowerCase().includes(q);
                const descMatch = item.description?.toLowerCase().includes(q);
                const medMatch = item.medium?.toLowerCase().includes(q);
                const dimMatch = item.dimensions?.toLowerCase().includes(q);
                const yearMatch = item.year?.toLowerCase().includes(q);
                const category = artCategories.find((c) => c.id === item.category);
                const catMatch = category && localizedCategoryTitle(category, locale).toLowerCase().includes(q);
                if (!titleMatch && !descMatch && !medMatch && !dimMatch && !yearMatch && !catMatch) {
                    return false;
                }
            }
            return true;
        });
        // Sort
        if (sortBy === 'default') {
            result = sortPortfolio(result);
        }
        else if (sortBy === 'newest') {
            result.sort((a, b) => (b.year || '').localeCompare(a.year || ''));
        }
        else if (sortBy === 'title') {
            result.sort((a, b) => a.title.localeCompare(b.title, locale));
        }
        else if (sortBy === 'category') {
            result.sort((a, b) => a.category.localeCompare(b.category));
        }
        return result;
    }, [items, selectedCatId, filterMode, favorites, searchTerm, sortBy, artCategories, locale]);
    // Current item navigation in modal
    const currentIndex = selectedItem
        ? filteredAndSortedItems.findIndex((it) => it.id === selectedItem.id)
        : -1;
    const hasPrev = currentIndex > 0;
    const hasNext = currentIndex >= 0 && currentIndex < filteredAndSortedItems.length - 1;
    const goToPrev = () => {
        if (hasPrev) {
            setSelectedItem(filteredAndSortedItems[currentIndex - 1]);
            setActiveMediaIdx(0);
        }
    };
    const goToNext = () => {
        if (hasNext) {
            setSelectedItem(filteredAndSortedItems[currentIndex + 1]);
            setActiveMediaIdx(0);
        }
    };
    const handleShare = async (item: ArtItem) => {
        const url = new URL(portfolioItemPath(locale, item.id), window.location.origin);
        setShareError('');
        if (navigator.share) {
            try {
                await navigator.share({
                    title: `${item.title} • ${ARAM_BRAND_NAME}`,
                    text: item.description,
                    url: url.toString()
                });
            }
            catch (error) {
                if ((error as DOMException)?.name !== 'AbortError')
                    setShareError(t("Δεν ήταν δυνατή η κοινοποίηση. Δοκιμάστε ξανά.", "Could not share the work. Try again."));
            }
        }
        else {
            try {
                await navigator.clipboard.writeText(url.toString());
                setCopiedToast(true);
                setTimeout(() => setCopiedToast(false), 2500);
            }
            catch {
                setShareError(t("Δεν επιτράπηκε η αντιγραφή του συνδέσμου από το πρόγραμμα περιήγησης.", "The browser blocked copying the link."));
            }
        }
    };
    useEffect(() => {
        const showFavorites = () => {
            setSelectedCatId('all');
            setSearchTerm('');
            setFilterMode('favorites');
            requestAnimationFrame(() => {
                const catalog = document.getElementById('portfolio-catalog');
                catalog?.scrollIntoView({ block: 'start', behavior: 'instant' });
                catalog?.focus({ preventScroll: true });
            });
        };
        window.addEventListener('aram:show-favorites', showFavorites);
        const url = new URL(window.location.href);
        if (url.searchParams.get('favorites') === '1') {
            url.searchParams.delete('favorites');
            window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
            showFavorites();
        }
        return () => window.removeEventListener('aram:show-favorites', showFavorites);
    }, []);
    const activeCategoryMeta = artCategories.find((c) => c.id === selectedCatId);
    const zoomImages = (selectedItem ? getItemMediaList(selectedItem) : [])
        .map((media, index) => ({ ...media, mediaIndex: index }));
    return (<SectionShell section="portfolio" className="portfolio-view">
      
      {/* Toast Notification */}
      {copiedToast && (<div className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 text-xs animate-in fade-in slide-in-from-bottom-2 border ${'bg-stone-900 text-white border-stone-800'}`}>
          <Check className="w-4 h-4 text-emerald-400"/>
          <span>{t("Ο σύνδεσμος του έργου αντιγράφηκε στο πρόχειρο!", "Link copied!")}</span>
        </div>)}
      {shareError && (<div role="alert" className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-2xl text-xs bg-rose-50 text-rose-800 border border-rose-200">
          {shareError}
        </div>)}

      <CollectionHero collection="portfolio" posterUrl={heroImageUrl}
        title={t(design.title, 'Portfolio')} description={t(design.subtitle, 'Sculpture, drawing, photography and digital work.')} appearance={design.heroAppearance}>
        <button type="button" className="studio-link" onClick={() => onContactArtist()}>
          <Mail size={16} aria-hidden="true" /> {t(design.contactLabel, 'Contact')}
        </button>
      </CollectionHero>

      <CollectionCircles id="portfolio-collections" catalogId="portfolio-catalog" selected={selectedCatId}
        items={artCategories.slice().sort((a, b) => {
          const featured = ['sculptures', 'custom-objects', 'drawings', 'photography'];
          const rank = (id: string) => {
            const index = featured.indexOf(id);
            return index < 0 ? featured.length : index;
          };
          return rank(a.id) - rank(b.id);
        }).flatMap(category => {
          const item = items.find(art => art.category === category.id
            && (portfolioMedia(art).some(media => media.type === 'image' && media.url) || art.image));
          const image = item && (portfolioMedia(item).find(media => media.type === 'image')?.url || item.image);
          return image ? [{ id: category.id, label: localizedCategoryTitle(category, locale), image }] : [];
        }).slice(0, 4)}
        onSelect={category => setSelectedCatId(category as CategoryId)} />

      <div id="portfolio-catalog" tabIndex={-1} className="catalog-content public-catalog portfolio-gallery">
        <h2 className="catalog-heading">{t("Τα έργα", "Selected work")}</h2>
        <div className="public-catalog-layout" data-filters-open="true">
        <FilterBar label={t("Φίλτρα Portfolio", "Portfolio filters")} search={searchTerm} onSearch={setSearchTerm}
          placeholder={t("Αναζήτηση έργων", "Search works")}
          activeFilterCount={filterMode === 'favorites' ? 1 : 0}
          categories={[{ id: 'all', label: t("Όλες οι κατηγορίες", "All categories") }, ...artCategories.map(category => ({ id: category.id, label: localizedCategoryTitle(category, locale), count: catalogState === 'ready' ? items.filter(item => item.category === category.id).length : undefined }))]}
          selectedCategory={selectedCatId} onCategory={id => setSelectedCatId(id as CategoryId | 'all')}
          onClear={() => { setSelectedCatId('all'); setSearchTerm(''); setFilterMode('all'); setSortBy('default'); }}
          sortControl={<select aria-label={t("Ταξινόμηση Portfolio", "Sort portfolio")} value={sortBy} onChange={event => setSortBy(event.target.value as any)}>
            <option value="default">{t("Προτεινόμενα", "Featured")}</option>
            <option value="newest">{t("Νεότερα", "Newest")}</option>
            <option value="title">{t("Αλφαβητικά (Α-Ω)", "Alphabetical (A–Z)")}</option>
            <option value="category">{t("Ανά κατηγορία", "By category")}</option>
          </select>}
          actions={<>
            <label className="public-filter-choice">
              <input type="checkbox" checked={filterMode === 'favorites'} onChange={event => setFilterMode(event.target.checked ? 'favorites' : 'all')} />
              <span>{t("Αγαπημένα", "Favorites")} ({favorites.length})</span>
            </label>
          </>}>
          {activeCategoryMeta && <p className="catalog-category-note"><strong>{localizedCategoryTitle(activeCategoryMeta, locale)}:</strong> <span lang={publicTextLanguage(localizedCategory(activeCategoryMeta, locale), locale)}>{localizedCategory(activeCategoryMeta, locale)}</span></p>}
        </FilterBar>

      {/* 3. Artwork Grid */}
      <section className="public-catalog-results" aria-label={t("Συλλογή έργων", "Works")}>
        
        {/* Results Header */}
        <div className="gallery-results flex flex-wrap items-center justify-between gap-2 text-xs font-sans font-bold text-stone-500">
          <span aria-live="polite">{catalogState === 'loading' ? t('Φόρτωση έργων…', 'Loading works…') : catalogState === 'ready' ? t(`Έργα: ${filteredAndSortedItems.length}`, `Showing ${filteredAndSortedItems.length} ${filteredAndSortedItems.length === 1 ? 'work' : 'works'}`) : null}</span>
          <div className="portfolio-layout" role="group" aria-label={t("Προβολή έργων", "Work layout")}>
            <button type="button" aria-label={t("Προβολή πλέγματος", "Grid view")} title={t("Πλέγμα", "Grid")} aria-pressed={layout === 'grid'} onClick={() => selectLayout('grid')}><LayoutGrid size={18} aria-hidden="true" /></button>
            <button type="button" aria-label={t("Προβολή λίστας", "List view")} title={t("Λίστα", "List")} aria-pressed={layout === 'list'} onClick={() => selectLayout('list')}><ListIcon size={18} aria-hidden="true" /></button>
          </div>
          {searchTerm && (<button onClick={() => setSearchTerm('')} className={`underline underline-offset-4 ${'hover:text-stone-950'}`}>{t("Καθαρισμός αναζήτησης", "Clear search")}</button>)}
        </div>

        {catalogState === 'loading' ? (
          <div role="status" aria-busy="true" className="catalog-loading" data-state="loading">
            <p className="sr-only">{t('Φόρτωση έργων…', 'Loading works…')}</p>
            <div aria-hidden="true" className="catalog-skeleton portfolio-art-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="catalog-skeleton-card space-y-3 pb-6 motion-safe:animate-pulse">
                  <div className="catalog-skeleton-media aspect-[4/5] rounded-xl bg-stone-100" />
                  <div className="catalog-skeleton-title h-4 w-4/5 rounded bg-stone-100" />
                  <div className="catalog-skeleton-meta h-4 w-1/3 rounded bg-stone-100" />
                </div>
              ))}
            </div>
          </div>
        ) : catalogState === 'unavailable' ? (
          <div className="catalog-unavailable-state py-16 text-center" data-state="unavailable">
            <p role="status">{t('Το Portfolio δεν είναι προσωρινά διαθέσιμο.', 'The Portfolio is temporarily unavailable.')}</p>
            <button type="button" className="studio-primary mt-4" onClick={() => setCatalogAttempt(attempt => attempt + 1)}>
              {t('Δοκιμάστε ξανά', 'Try again')}
            </button>
          </div>
        ) : filteredAndSortedItems.length === 0 ? (<div className="catalog-empty-state py-24 text-center border border-stone-200 bg-white rounded-2xl p-8" data-state="empty">
            <Palette className="w-12 h-12 text-stone-400 mx-auto mb-4"/>
            <h3 className="text-lg font-sans font-semibold text-stone-900">{t("Δεν βρέθηκαν έργα", "No works found")}</h3>
            <p className="text-xs mt-1 max-w-sm mx-auto text-stone-500">{t("Δοκιμάστε να αλλάξετε τα φίλτρα, την αναζήτηση ή να επιλέξετε άλλη κατηγορία.", "Try changing the filters or searching for something else.")}</p>
            <button onClick={() => {
                setSelectedCatId('all');
                setSearchTerm('');
                setFilterMode('all');
                setSortBy('default');
            }} className="mt-4 px-4 py-2 rounded-lg text-xs font-semibold transition-colors bg-stone-900 hover:bg-stone-800 text-white">{t("Επαναφορά όλων", "Reset filters")}</button>
          </div>) : (<div data-layout={layout} className="portfolio-art-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {filteredAndSortedItems.map((item) => {
                const cat = artCategories.find((c) => c.id === item.category);
                const mediaList = getItemMediaList(item);
                const cover = mediaList[0]?.url || item.image;
                const hasVideo = itemHasVideo(item);
                const isFav = favorites.includes(item.id);
                const status = item.status?.trim().toLowerCase();
                const isSold = status === 'πουλήθηκε' || status === 'sold';
                return (
                  <ContentCard
                    key={item.id}
                    id={`art-card-${item.id}`}
                    onClick={() => {
                      setSelectedItem(item);
                      setActiveMediaIdx(0);
                    }}
                    role="group"
                    aria-label={item.title}
                    className="border-stone-200/80 hover:border-stone-400/80"
                  >
                    {/* Media Container aspect-[4/5] identical to Shop */}
                    <div className="portfolio-card-media relative aspect-[4/5] overflow-hidden bg-stone-100">
                      {mediaList[0]?.type === 'video' ? (
                        <div className="flex h-full items-center justify-center bg-stone-900">
                          <Play className="h-12 w-12 text-white" aria-label={t("Έργο με βίντεο", "Work with video")} />
                        </div>
                      ) : (
                        <CatalogPhoto source={cover}
                          preview={cover ? {
                            ...wixImagePreview(cover, 380),
                            ...catalogImagePreview(cover, layout === 'list' ? 'clamp(100px, 24vw, 208px)' : '(max-width: 1023px) calc(50vw - 1.5rem), 30vw'),
                          } : undefined}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain"
                          loading="lazy"
                          decoding="async"
                        />
                      )}

                      {/* Discreet Luxury Sold Overlay for Portfolio */}
                      {isSold && (
                        <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none">
                          <StatusBadge className="px-3.5 py-1.5 tracking-[0.2em]">{t("Πουλήθηκε", "Sold")}</StatusBadge>
                        </div>
                      )}

                      {/* Top Right: Minimal Heart / Favorite Button */}
                      <button
                        type="button"
                        onClick={(e) => toggleFavorite(item.id, e)}
                        aria-label={isFav ? t(`Αφαίρεση ${item.title} από τα αγαπημένα`, `Remove ${item.title} from favorites`) : t(`Προσθήκη ${item.title} στα αγαπημένα`, `Save ${item.title} to favorites`)}
                        aria-pressed={isFav}
                        className={`catalog-card-favorite absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full backdrop-blur-xs transition-transform active:scale-90 flex items-center justify-center border shadow-xs ${
                          isFav ? 'bg-rose-50/95 text-rose-600 border-rose-200' : 'bg-white/80 text-stone-600 hover:text-stone-900 border-stone-200/80 hover:bg-white'
                        }`}
                        title={isFav ? t("Αφαίρεση από τα αγαπημένα", "Remove from favorites") : t("Προσθήκη στα αγαπημένα", "Add to favorites")}
                      >
                        <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
                      </button>

                    </div>

                    {/* Artwork Content Info (Clean MONÉ-style Layout) */}
                    <div className="catalog-card-copy">
                      <div>
                        {/* Micro-header: Category + Year / Dimension */}
                        <div className="catalog-card-meta">
                          <span className="catalog-card-category">
                            {cat ? localizedCategoryTitle(cat, locale) : t("Δημιουργία", "Creation")}
                          </span>
                          {(item.year || item.dimensions) && (
                            <span className="catalog-card-year">
                              {item.year || localizedArtDimensions(item, locale)}
                            </span>
                          )}
                        </div>

                        {/* Title */}
                        <h3 className="catalog-card-title portfolio-card-title">
                          <span lang={publicTextLanguage(item.title, locale)}>{item.title}</span>
                        </h3>
                        {status && !isSold && (
                          <p className="catalog-card-status-line mt-1.5 max-w-full text-xs text-stone-600 [overflow-wrap:anywhere]">
                            {localizedTerm(portfolioStatusLabel(design, item.status), locale)}
                          </p>
                        )}

                        {/* Medium subtitle */}
                        {item.medium && (
                          <p className="catalog-card-subtitle">
                            <span lang={publicTextLanguage(item.medium, locale)}>{item.medium}</span>
                          </p>
                        )}
                      </div>

                      {/* Footer Row */}
                      <div className="catalog-card-footer">
                        <button
                          type="button"
                          onClick={() => { setSelectedItem(item); setActiveMediaIdx(0); }}
                          aria-label={t(`Προβολή έργου: ${item.title}`, `View artwork: ${item.title}`)}
                          className="px-3 py-1.5 bg-stone-900 hover:bg-stone-800 text-white rounded-lg text-xs font-semibold transition shadow-xs flex items-center gap-1.5 active:scale-98"
                        >
                          <span>{t("Προβολή", "View")}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </ContentCard>
                );
            })}
          </div>)}
      </section>
      </div>
      </div>

      {/* 4. Rich Artwork Detail Modal (Shop-like experience with Video and Gallery) */}
      {selectedItem && (<DetailView
          title={t(`Λεπτομέρειες: ${selectedItem.title}`, `Details: ${selectedItem.title}`)}
          onClose={closeItemDetail}
          onPrevious={hasPrev ? goToPrev : undefined}
          onNext={hasNext ? goToNext : undefined}
          previousLabel={t("Προηγούμενο έργο", "Previous work")}
          nextLabel={t("Επόμενο έργο", "Next work")}
        >
            {/* Left Column: Media Stage & Thumbnails Strip */}
            <div className="portfolio-detail-media w-full shrink-0 border-b border-stone-200 bg-stone-100 p-4 md:w-1/2 md:border-b-0 md:border-r">
              <MediaGallery
                media={getItemMediaList(selectedItem)}
                activeIndex={activeMediaIdx}
                onActiveIndex={setActiveMediaIdx}
                title={selectedItem.title}
                onOpen={getItemMediaList(selectedItem)[activeMediaIdx]?.type === 'video' ? undefined : () => setIsZoomOpen(true)}
              />
            </div>

            {/* Right Column: Curatorial & Artwork Metadata */}
            <div className="portfolio-detail-copy w-full md:w-1/2 p-6">
              <div>
                <h2 className="catalog-detail-title portfolio-detail-title">
                  <span lang={publicTextLanguage(selectedItem.title, locale)}>{selectedItem.title}</span>
                </h2>

                {/* Artwork metadata as plain information lines, not chips. */}
                <dl className="portfolio-detail-info">
                  {selectedCategory && (
                    <div className="portfolio-info-line">
                      <dt>{t("Κατηγορία", "Category")}</dt>
                      <dd>{localizedCategoryTitle(selectedCategory, locale)}</dd>
                    </div>
                  )}
                  {selectedItem.year && (
                    <div className="portfolio-info-line">
                      <dt>{t("Έτος", "Year")}</dt>
                      <dd>{selectedItem.year}</dd>
                    </div>
                  )}
                  {selectedItem.status && (
                    <div className="portfolio-info-line">
                      <dt>{t("Κατάσταση", "Status")}</dt>
                      <dd>{localizedTerm(portfolioStatusLabel(design, selectedItem.status), locale)}</dd>
                    </div>
                  )}
                  {selectedItem.medium && (
                    <div className="portfolio-info-line">
                      <dt>{t(design.labels.medium, 'Medium')}</dt>
                      <dd><span lang={publicTextLanguage(selectedItem.medium, locale)}>{selectedItem.medium}</span></dd>
                    </div>
                  )}
                  {selectedItem.dimensions && (
                    <div className="portfolio-info-line">
                      <dt>{t(design.labels.dimensions, 'Dimensions')}</dt>
                      <dd>{localizedArtDimensions(selectedItem, locale)}</dd>
                    </div>
                  )}
                </dl>

              {/* Actions directly under the title so expressing interest needs no long scroll. */}
              <div className="portfolio-detail-actions mt-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button onClick={() => toggleFavorite(selectedItem.id)} aria-pressed={favorites.includes(selectedItem.id)} aria-label={favorites.includes(selectedItem.id) ? t("Αφαίρεση από τα αγαπημένα", "Remove from favorites") : t("Προσθήκη στα αγαπημένα", "Add to favorites")} className={`min-h-11 px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition ${favorites.includes(selectedItem.id)
                ? 'bg-rose-50 border-rose-200 text-rose-700'
                : 'bg-white border-stone-200 text-stone-700 hover:text-stone-900'}`}>
                    <Heart className={`w-3.5 h-3.5 ${favorites.includes(selectedItem.id) ? 'fill-current' : ''}`}/>
                    <span>{favorites.includes(selectedItem.id) ? t("Στα αγαπημένα", "In favorites") : t("Αγαπημένο", "Favorite")}</span>
                  </button>

                  <button onClick={() => handleShare(selectedItem)} className="min-h-11 px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition bg-white hover:bg-stone-100 border-stone-200 text-stone-700 hover:text-stone-900" title={t("Κοινοποίηση", "Share")}>
                    <Share2 className="w-3.5 h-3.5"/>
                    <span>{t("Κοινοποίηση", "Share")}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const it = selectedItem;
                    closeItemDetail();
                    onContactArtist(it);
                  }}
                  className="portfolio-interest-action min-h-11 px-5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm flex items-center gap-2 transition shadow-sm bg-stone-900 hover:bg-stone-800 text-white cursor-pointer"
                >
                  <Mail className="w-4 h-4 text-white" />
                  <span className="text-white font-semibold">{t("Εκδήλωση ενδιαφέροντος", "Enquire about this work")}</span>
                </button>
              </div>

                {/* Curatorial Description */}
                {selectedItem.description && selectedItem.description.trim().toLocaleLowerCase(locale) !== selectedItem.title.trim().toLocaleLowerCase(locale) && (<div className="portfolio-about mt-5">
                  <h4 className="text-sm font-semibold mb-1 text-stone-700">{t("Σχετικά με το έργο", "About the work")}</h4>
                  <p className="text-sm leading-relaxed text-stone-600">
                    <span lang={publicTextLanguage(selectedItem.description, locale)}>{sanitizeVintedDescription(selectedItem.description)}</span>
                  </p>
                </div>)}

                {/* Curatorial Highlights / Details */}
                {selectedItem.details && selectedItem.details.length > 0 && (<div className="mt-5">
                    <h4 className="portfolio-details-heading text-sm font-semibold mb-2 text-stone-700">{t("Χαρακτηριστικά και τεχνική", "Details and technique")}</h4>
                    <ul className="catalog-detail-facts">
                      {selectedItem.details.map((detail, idx) => (<li key={idx}>
                          <span lang={publicTextLanguage(detail, locale)}>{detail}</span>
                        </li>))}
                    </ul>
                  </div>)}

                {/* Wix Provenance Strip removed as requested */}
              </div>

            </div>
        </DetailView>)}

      {isZoomOpen && selectedItem && zoomImages.length > 0 && (
        <ImageLightbox images={zoomImages} title={selectedItem.title}
          index={zoomImages.findIndex(media => media.mediaIndex === activeMediaIdx)}
          onIndexChange={index => setActiveMediaIdx(zoomImages[index].mediaIndex)}
          onClose={() => setIsZoomOpen(false)} />
      )}

    </SectionShell>);
};
