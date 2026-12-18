import { matchesShopCollectionShortcut, publicMarketplaceLink, type ShopCollectionShortcut } from '../lib/shop-discovery';
import { closeProductHistory, openProductHistory } from '../lib/shop-product-history';
import { catalogColorSwatch, catalogLabelKey, colorKey, materialKey, uniqueCatalogLabels } from '../lib/catalog-labels';
import { localizedName, localizedDescription, localizedTerm, publicTextLanguage } from '../lib/public-copy';
import { PUBLIC_SHOP_LANDINGS, publicCollectionPath, storefrontLink } from '../lib/public-locale';
import { usePublicLanguage } from "../lib/use-public-language";
import { CollectionHero } from './content/CollectionHero';
import { ImageLightbox } from './ImageLightbox';
import { inventoryLabel, isAvailableForSale, isOrderableForSale, isSoldItem } from '../lib/stock-edit';
import { compareShopPrice, compareShopPurchasePriority, hasShopPrice, withinShopPriceLimit } from '../lib/shop-price-sort';
import { discountPercentage, formatEuro } from '../lib/money';
import { ContentCard } from './content/ContentCard';
import { ShopCatalogGrid } from './ShopCatalogGrid';
import { flushSync } from 'react-dom';
import { catalogImagePreview } from '../lib/catalog-image-preview';
import { DetailView } from './content/DetailView';
import { FilterBar } from './content/FilterBar';
import { MediaGallery } from './content/MediaGallery';
import { SectionShell } from './content/SectionShell';
import { StatusBadge } from './content/StatusBadge';
import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { JewelryItem } from '../types';
import { db } from '../firebase';
import { DEFAULT_SHOP_SETTINGS, normalizeShopSettings, ShopSettings } from '../shopSettings';
import { portfolioHeroVideoUrl, initialHeroSnapshot, cacheHeroSnapshot, pickHeroSnapshot } from '../lib/hero-media';
import { isUnconfirmedEmptyCatalog } from '../lib/catalog-snapshot';
import { trackShopMetric } from '../lib/shop-metrics';
import {
  collection,
  doc,
  onSnapshot
} from 'firebase/firestore';
import {
  ShoppingBag,
  ExternalLink,
  Heart,
  Eye,
  Search,
  X,
  Check,
  Star
} from 'lucide-react';

const LazyVintedReviewsSection = React.lazy(() =>
  import('./VintedReviewsSection').then(module => ({ default: module.VintedReviewsSection }))
);

interface ShopViewProps {
  onAddToCart: (item: JewelryItem) => void;
}

export interface MediaItemResolved {
  url: string;
  type: 'image' | 'video';
}

function ShopCardVideo({ url, poster, className }: { url: string; poster?: string; className: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [nearViewport, setNearViewport] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!('IntersectionObserver' in window)) {
      setNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setNearViewport(true);
        observer.disconnect();
      }
    }, { rootMargin: '200px' });
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  return <video
    ref={videoRef}
    src={nearViewport ? url : undefined}
    poster={poster}
    className={className}
    muted
    loop
    autoPlay={nearViewport}
    playsInline
    preload={nearViewport ? 'metadata' : 'none'}
    referrerPolicy="no-referrer"
  />;
}

/**
 * Extracts and normalizes all available media (images & videos) for any item
 */
export function getItemMediaList(item: JewelryItem): MediaItemResolved[] {
  const result: MediaItemResolved[] = [];
  const seenUrls = new Set<string>();

  const isVideo = (url: string, typeHint?: string) => {
    if (typeHint === 'video') return true;
    if (typeHint === 'image') return false;
    return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url);
  };

  // 1. Check mediaList array
  if (Array.isArray(item.mediaList) && item.mediaList.length > 0) {
    for (const m of item.mediaList) {
      if (m && m.url && m.showInShop !== false && !seenUrls.has(m.url)) {
        seenUrls.add(m.url);
        result.push({
          url: m.url,
          type: isVideo(m.url, m.type) ? 'video' : 'image'
        });
      }
    }
  }

  // 2. Check images array
  if (Array.isArray(item.images) && item.images.length > 0) {
    for (const url of item.images) {
      if (url && typeof url === 'string' && !seenUrls.has(url)) {
        seenUrls.add(url);
        result.push({
          url,
          type: isVideo(url) ? 'video' : 'image'
        });
      }
    }
  }

  // 3. Check videoUrl
  if ((item as any).videoUrl && !seenUrls.has((item as any).videoUrl)) {
    const vUrl = (item as any).videoUrl;
    seenUrls.add(vUrl);
    result.push({ url: vUrl, type: 'video' });
  }

  // 4. Check imageUrl / src
  const primaryUrl = item.imageUrl || item.src;
  if (primaryUrl && !seenUrls.has(primaryUrl)) {
    seenUrls.add(primaryUrl);
    result.unshift({
      url: primaryUrl,
      type: isVideo(primaryUrl, item.fileType) ? 'video' : 'image'
    });
  }

  // Fallback placeholder if completely empty
  if (result.length === 0) {
    result.push({
      url: '/logo.svg',
      type: 'image'
    });
  }

  return result;
}

export function getItemLikes(item: JewelryItem): number {
  return Number(item.shopFavorites ?? item.likes ?? item.favorites ?? item.vintedFavorites ?? 0) || 0;
}

export function getItemViews(item: JewelryItem): number {
  return Math.max(0, Number(item.views) || 0, Number(item.viewCount) || 0, Number(item.vintedViews) || 0);
}

const DeferredVintedReviewsSection: React.FC<{ theme?: import('../lib/design-studio').VisualTheme }> = ({ theme }) => {
  const { t } = usePublicLanguage();
  const [shouldLoad, setShouldLoad] = useState(false);
  const sectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    if (!('IntersectionObserver' in window)) {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setShouldLoad(true);
        observer.disconnect();
      }
    }, { rootMargin: '800px 0px' });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return (
    <div id="customer-reviews" ref={sectionRef} role="region" aria-label={t("Αξιολογήσεις", "Reviews")} tabIndex={-1} className="scroll-mt-20 min-h-[40rem]">
      {shouldLoad && (
        <React.Suspense fallback={<div role="status" className="py-14 text-center text-sm text-stone-500">{t("Φόρτωση αξιολογήσεων…", "Loading reviews…")}</div>}>
          <LazyVintedReviewsSection theme={theme} sectionId="customer-reviews-content" />
        </React.Suspense>
      )}
    </div>
  );
};

export { isAvailableForSale } from '../lib/stock-edit';

export const ShopView: React.FC<ShopViewProps> = ({ onAddToCart }) => {
  const { locale, t } = usePublicLanguage();
  // Start with the last-known (or build-time) hero content so the hero and its
  // video render immediately instead of waiting for the Firestore round trip.
  const [shopSettings, setShopSettings] = useState<ShopSettings>(() => normalizeShopSettings(initialHeroSnapshot()));
  const [jewelryList, setJewelryList] = useState<JewelryItem[]>([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);
  const reviewsJumpDuringLoad = useRef(window.location.hash === '#customer-reviews');
  const [reviewsCatalogKey, setReviewsCatalogKey] = useState<string | null>(null);
  const [catalogOffline, setCatalogOffline] = useState(false);
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState<string>('Όλα');
  const [selectedCollection, setSelectedCollection] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [maximumPrice, setMaximumPrice] = useState('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<string>('featured');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [collectionShortcut, setCollectionShortcut] = useState<ShopCollectionShortcut | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState<boolean>(false);

  useEffect(() => {
    return onSnapshot(doc(db, 'settings', 'shop'), (snapshot) => {
      const data = snapshot.exists() ? snapshot.data() : undefined;
      setShopSettings(normalizeShopSettings({ ...data, ...pickHeroSnapshot(data) }));
      if (data) cacheHeroSnapshot(data);
    }, (error) => {
      console.warn('Shop settings could not be loaded:', error);
    });
  }, []);

  const visibleCategories = useMemo(() => {
    const actual = uniqueCatalogLabels(jewelryList.map(item => item.category));
    const keys = new Set(actual.map(catalogLabelKey));
    const ordered = shopSettings.categoryOrder.filter(label => keys.has(catalogLabelKey(label)));
    const labels = uniqueCatalogLabels([...ordered, ...actual.sort((a, b) => a.localeCompare(b, 'el'))]);
    const primary = ['κολιε', 'σκουλαρικια', 'σετ'];
    return ['Όλα', ...labels.filter(label => primary.includes(catalogLabelKey(label))).sort((a, b) => primary.indexOf(catalogLabelKey(a)) - primary.indexOf(catalogLabelKey(b))), ...labels.filter(label => !primary.includes(catalogLabelKey(label)))];
  }, [jewelryList, shopSettings.categoryOrder]);
  const collections = useMemo(() => uniqueCatalogLabels(jewelryList.map(item => item.collection))
    .sort((a, b) => a.localeCompare(b, 'el')), [jewelryList]);
  const colors = useMemo(() => uniqueCatalogLabels(jewelryList.flatMap(item => item.colors || []), colorKey)
    .sort((a, b) => a.localeCompare(b, 'el')), [jewelryList]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedCollection = params.get('collection');
    const requestedCategory = params.get('category');
    if ((!requestedCollection && !requestedCategory) || isCatalogLoading) return;

    const matchingCollection = requestedCollection && collections.find(label => catalogLabelKey(label) === catalogLabelKey(requestedCollection));
    const matchingCategory = requestedCategory && visibleCategories.find(label => catalogLabelKey(label) === catalogLabelKey(requestedCategory));
    if ((requestedCollection && !matchingCollection) || (requestedCategory && !matchingCategory)) return;

    if (matchingCollection) setSelectedCollection(matchingCollection);
    if (matchingCategory) setSelectedCategory(matchingCategory);
    const url = new URL(window.location.href);
    url.searchParams.delete('collection');
    url.searchParams.delete('category');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }, [collections, isCatalogLoading, visibleCategories]);

  // Favorite IDs state
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('aram_shop_favorites') || '[]');
      return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  });

  // Modal Detail State
  const [selectedItem, setSelectedItem] = useState<JewelryItem | null>(null);
  const [activeMediaIndex, setActiveMediaIndex] = useState<number>(0);
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  // Close modals on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isLightboxOpen) { setIsLightboxOpen(false); return; }
        if (selectedItem) { setSelectedItem(null); closeProductHistory(window.history); return; }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLightboxOpen, selectedItem]);

  // 1. Live Firestore Sync
  useEffect(() => {
    let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
    const showUnavailable = () => {
      setCatalogOffline(true);
      setIsCatalogLoading(false);
    };
    try {
      const jewelryColl = collection(db, 'shopCatalog');
      const unsubscribe = onSnapshot(jewelryColl, (snapshot) => {
        if (isUnconfirmedEmptyCatalog(snapshot)) return;
        if (fallbackTimer) clearTimeout(fallbackTimer);
        const items = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data()
        })) as JewelryItem[];
        // Firestore is the source of truth. A deleted or missing database record
        // must not be resurrected by merging the local seed catalog.
        setJewelryList(items.filter((item: any) => !item.isDeleted && !item.deletedAt));
        setCatalogOffline(false);
        setIsCatalogLoading(false);
      }, (err) => {
        console.warn('Firestore live subscription fallback:', err);
        if (fallbackTimer) clearTimeout(fallbackTimer);
        showUnavailable();
      });
      fallbackTimer = setTimeout(showUnavailable, 8000);
      return () => {
        if (fallbackTimer) clearTimeout(fallbackTimer);
        unsubscribe();
      };
    } catch (e) {
      console.warn('Firestore initialization fallback:', e);
      showUnavailable();
    }
  }, [catalogRetry]);

  // Open Detail Modal & Register View
  const handleOpenDetail = (item: JewelryItem) => {
    openProductHistory(window.history, locale, item.id);
    setSelectedItem(item);
    setActiveMediaIndex(0);
    setIsLightboxOpen(false);

    // Track view once per browser session for each item
    const sessionKey = `aram_viewed_${item.id}`;
    if (!sessionStorage.getItem(sessionKey)) {
      sessionStorage.setItem(sessionKey, 'true');

      // Optimistically update local view count
      setJewelryList((prev) =>
        prev.map((it) => {
          if (it.id === item.id) {
            const currentViews = Math.max(getItemViews(it), Number(it.vintedViews) || 0);
            return {
              ...it,
              views: currentViews + 1,
              viewCount: currentViews + 1
            };
          }
          return it;
        })
      );

      trackShopMetric(item.id, 'view').catch(err => console.warn('Could not persist view count:', err));
    }
  };

  useEffect(() => {
    const syncProductHistory = () => {
      const id = window.history.state?.aramProductModal;
      const item = typeof id === 'string' ? jewelryList.find(entry => entry.id === id) : undefined;
      setSelectedItem(item || null);
      setActiveMediaIndex(0);
      setIsLightboxOpen(false);
    };
    window.addEventListener('popstate', syncProductHistory);
    return () => window.removeEventListener('popstate', syncProductHistory);
  }, [jewelryList]);

  const closeProductDetail = () => {
    setSelectedItem(null);
    closeProductHistory(window.history);
  };

  // Product SEO pages can add an available item directly to the bag. A stale
  // availability signal falls back to the item's detail modal.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const addToBagId = params.get('addToBag');
    const productId = params.get('product');
    const requestedId = addToBagId || productId;
    if (!requestedId || isCatalogLoading) return;

    const item = jewelryList.find((entry) => entry.id === requestedId);
    if (!item) return;

    const url = new URL(window.location.href);
    url.searchParams.delete('addToBag');
    url.searchParams.delete('product');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);

    if (addToBagId && isOrderableForSale(item)) {
      onAddToCart(item);
      return;
    }
    handleOpenDetail(item);
  }, [isCatalogLoading, jewelryList, onAddToCart]);

  // Toggle Like / Favorite with Firestore sync
  const toggleFavorite = (itemId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const isCurrentlyFav = favoriteIds.includes(itemId);
    const nextFavoriteIds = isCurrentlyFav
      ? favoriteIds.filter((id) => id !== itemId)
      : [...favoriteIds, itemId];

    setFavoriteIds(nextFavoriteIds);
    try {
      localStorage.setItem('aram_shop_favorites', JSON.stringify(nextFavoriteIds));
    } catch (_) {}

    const delta = isCurrentlyFav ? -1 : 1;

    // Optimistically update local state
    setJewelryList((prev) =>
      prev.map((item) => {
        if (item.id === itemId) {
          const currentLikes = getItemLikes(item);
          const nextLikes = Math.max(0, currentLikes + delta);
          return {
            ...item,
            likes: nextLikes,
            favorites: nextLikes,
            shopFavorites: nextLikes
          };
        }
        return item;
      })
    );

    if (selectedItem && selectedItem.id === itemId) {
      const currentLikes = getItemLikes(selectedItem);
      const nextLikes = Math.max(0, currentLikes + delta);
      setSelectedItem((prev) => prev ? {
        ...prev,
        likes: nextLikes,
        favorites: nextLikes,
        shopFavorites: nextLikes
      } : null);
    }

    trackShopMetric(itemId, 'favorite', !isCurrentlyFav).catch(err => console.warn('Could not persist like:', err));
  };

  const handleAdd = (item: JewelryItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!isOrderableForSale(item)) return;
    onAddToCart(item);
    setAddedIds((prev) => ({ ...prev, [item.id]: true }));
    setTimeout(() => {
      setAddedIds((prev) => ({ ...prev, [item.id]: false }));
    }, 2000);
  };

  // Filtered & Sorted items
  const filteredItems = useMemo(() => {
    return jewelryList.filter((item) => {
      if (availableOnly && !isOrderableForSale(item)) return false;
      if (collectionShortcut && !matchesShopCollectionShortcut(item, collectionShortcut)) return false;
      if (selectedColor && !(item.colors || []).some(color => colorKey(color) === colorKey(selectedColor))) return false;
      if (!withinShopPriceLimit(item.price, maximumPrice)) return false;

      const name = item.name || item.title || '';
      const cat = item.category || '';
      const collection = item.collection?.trim() || '';
      const desc = item.description || '';
      const materials = (item.materials || []).join(' ');
      const colors = (item.colors || []).join(' ');

      const matchesCat = selectedCategory === 'Όλα' || catalogLabelKey(cat) === catalogLabelKey(selectedCategory);
      const matchesSearch =
        !searchQuery ||
        catalogLabelKey([name, cat, collection, desc, materials, colors, localizedName(item, locale), localizedDescription(item, locale), ...[cat, collection, ...(item.materials || []), ...(item.colors || [])].map(term => localizedTerm(term, locale))].join(' ')).includes(catalogLabelKey(searchQuery));
      const matchesFav = !showFavoritesOnly || favoriteIds.includes(item.id);

      return matchesCat && (!selectedCollection || catalogLabelKey(collection) === catalogLabelKey(selectedCollection)) && matchesSearch && matchesFav;
    }).sort((a, b) => {
      const availabilityOrder = compareShopPurchasePriority(a, b);
      if (sortBy === 'price-asc') {
        return compareShopPrice(a, b, 'asc');
      }
      if (sortBy === 'price-desc') {
        return compareShopPrice(a, b, 'desc');
      }
      if (availabilityOrder) return availabilityOrder;
      return (Number(b.shopOrder) || 0) - (Number(a.shopOrder) || 0);
    });
  }, [jewelryList, selectedCategory, selectedCollection, selectedColor, maximumPrice, searchQuery, showFavoritesOnly, favoriteIds, availableOnly, collectionShortcut, sortBy, locale]);

  const catalogKey = JSON.stringify([locale, selectedCategory, selectedCollection, selectedColor, maximumPrice, searchQuery, sortBy, availableOnly, showFavoritesOnly, collectionShortcut]);

  // Catalog Stats
  const totalAvailable = useMemo(() => {
    return jewelryList.filter(isOrderableForSale).length;
  }, [jewelryList]);

  // Modal item navigation
  const showEmptyFavorites = showFavoritesOnly && favoriteIds.length === 0;
  const currentModalIndex = selectedItem ? filteredItems.findIndex((it) => it.id === selectedItem.id) : -1;
  const hasPrevModalItem = currentModalIndex > 0;
  const hasNextModalItem = currentModalIndex !== -1 && currentModalIndex < filteredItems.length - 1;
  const selectedDiscount = selectedItem ? discountPercentage(selectedItem.price, selectedItem.originalPrice) : null;

  const handlePrevModalItem = () => {
    if (hasPrevModalItem) {
      handleOpenDetail(filteredItems[currentModalIndex - 1]);
    }
  };

  const handleNextModalItem = () => {
    if (hasNextModalItem) {
      handleOpenDetail(filteredItems[currentModalIndex + 1]);
    }
  };

  // Selected item media list
  const selectedMediaList = useMemo(() => {
    return selectedItem ? getItemMediaList(selectedItem) : [];
  }, [selectedItem]);

  const activeMedia = selectedMediaList[activeMediaIndex] || selectedMediaList[0];
  const zoomImages = selectedMediaList.map((media, index) => ({ ...media, mediaIndex: index })).filter(media => media.type !== 'video');
  const resolvedHeroVideoUrl = portfolioHeroVideoUrl(shopSettings.heroVideoUrl);

  useLayoutEffect(() => {
    if (isCatalogLoading || !reviewsJumpDuringLoad.current) return;
    reviewsJumpDuringLoad.current = false;
    setReviewsCatalogKey(catalogKey);
    const target = document.getElementById('customer-reviews');
    if (target && (document.activeElement === target || window.location.hash === '#customer-reviews')) {
      document.getElementById('shop-catalog')?.classList.add('catalog-reviews-jump');
      target.scrollIntoView({ behavior: 'instant', block: 'start' });
    }
  }, [catalogKey, isCatalogLoading]);

  const handleScrollToReviews = (e: React.MouseEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const target = document.getElementById('customer-reviews') || document.getElementById('vinted-reviews');
    if (!target) return;
    reviewsJumpDuringLoad.current = isCatalogLoading;
    if (!isCatalogLoading && reviewsCatalogKey !== catalogKey) {
      flushSync(() => setReviewsCatalogKey(catalogKey));
    }
    if (window.location.hash !== '#customer-reviews') window.location.hash = 'customer-reviews';
    // Offscreen cards use content-visibility with estimated heights. Materialize
    // them before calculating the destination so the jump reaches the reviews.
    document.getElementById('shop-catalog')?.classList.add('catalog-reviews-jump');
    target.scrollIntoView({ behavior: 'instant', block: 'start' });
    target.focus({ preventScroll: true });
  };

  const clearCatalogFilters = () => {
    setSelectedCategory('Όλα');
    setSelectedCollection('');
    setSelectedColor('');
    setMaximumPrice('');
    setSearchQuery('');
    setAvailableOnly(false);
    setCollectionShortcut(null);
    setShowFavoritesOnly(false);
  };
  const shortcutClass = (active: boolean) => `shop-quick-filter${active ? ' is-active' : ''}`;
  const announcementHref = storefrontLink(shopSettings.announcementLink, locale, window.location.origin);

  return (
    <SectionShell section="shop" className="catalog-view">
      <CollectionHero key={`${resolvedHeroVideoUrl}-${shopSettings.heroImageUrl}`} collection="shop" videoUrl={resolvedHeroVideoUrl} posterUrl={shopSettings.heroImageUrl}
        title={t(shopSettings.heroTitle.trim() || "Χειροποίητα κοσμήματα", "Handmade jewelry")}
        description={t(shopSettings.heroSubtitle.trim(), "Necklaces, earrings and sets with real flowers preserved in clear resin.")} appearance={shopSettings.heroAppearance} />

      {shopSettings.announcementEnabled && shopSettings.announcementText && (
        <div className="bg-stone-900 px-4 py-3 text-center text-sm font-semibold text-white">
          <span lang={publicTextLanguage(shopSettings.announcementText, locale)}>{announcementHref ? <a href={announcementHref} className="underline underline-offset-2">{shopSettings.announcementText}</a> : shopSettings.announcementText}</span>
        </div>
      )}

      {/* Main Content Area */}
      <div id="shop-catalog" tabIndex={-1} className="public-catalog gallery-catalog max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="gallery-catalog-heading">
          <h2 className="catalog-heading">{t("Η συλλογή", "The collection")}</h2>
        </div>

        <div className="shop-catalog-toolbar">
        <nav className="shop-category-nav" aria-label={t('Κατηγορίες προϊόντων', 'Product categories')}>
          {visibleCategories.map((category, index) => <button key={category} className={index > 4 ? 'shop-category-extra shop-category-desktop-extra' : index > 1 ? 'shop-category-extra' : undefined} type="button" aria-pressed={selectedCategory === category} onClick={() => setSelectedCategory(category)}>{localizedTerm(category, locale)}</button>)}
          {visibleCategories.length > 1 && <details className={`shop-category-more${visibleCategories.length <= 5 ? ' mobile-only' : ''}${visibleCategories.slice(5).includes(selectedCategory) ? ' is-selected-desktop' : ''}${selectedCategory !== 'Όλα' ? ' is-selected-mobile' : ''}`}>
            <summary><span className="shop-category-summary-desktop">{visibleCategories.slice(5).includes(selectedCategory) ? localizedTerm(selectedCategory, locale) : t('Περισσότερα', 'More')}</span><span className="shop-category-summary-mobile">{t('Κατηγορίες', 'Categories')}</span></summary>
            <div className="shop-category-menu">{visibleCategories.map((category, index) => <button key={category} className={index < 5 ? 'shop-category-mobile-only' : undefined} type="button" aria-pressed={selectedCategory === category} onClick={event => { setSelectedCategory(category); event.currentTarget.closest('details')?.removeAttribute('open'); }}>{localizedTerm(category, locale)}</button>)}</div>
          </details>}
        </nav>
        <div className="shop-discovery-row">
        <div role="group" aria-label={t("Γρήγορα φίλτρα", "Quick filters")} className="shop-quick-filters">
          <button type="button" aria-pressed={availableOnly} className={shortcutClass(availableOnly)}
            onClick={() => setAvailableOnly(value => !value)}>{t("Διαθέσιμα", "Available")}</button>
          <button type="button" aria-pressed={collectionShortcut === 'orchids'} className={shortcutClass(collectionShortcut === 'orchids')}
            onClick={() => setCollectionShortcut(value => value === 'orchids' ? null : 'orchids')}>{t("Ορχιδέες", "Orchids")}</button>
          <button type="button" aria-pressed={collectionShortcut === 'gifts'} className={shortcutClass(collectionShortcut === 'gifts')}
            onClick={() => setCollectionShortcut(value => value === 'gifts' ? null : 'gifts')} aria-label={t("Δημιουργίες που αναφέρουν τη λέξη δώρο", "Products mentioning the word gift")} title={t("Δημιουργίες που αναφέρουν τη λέξη δώρο", "Products mentioning the word gift")}>{t("Δώρο", "Gift")}</button>
        </div>
        <div className="catalog-search shop-main-search">
          <Search aria-hidden="true" />
          <input role="searchbox" aria-label={t('Αναζήτηση προϊόντων', 'Search products')} placeholder={t('Αναζήτηση', 'Search')} value={searchQuery} onChange={event => setSearchQuery(event.target.value)} />
          {searchQuery && <button type="button" aria-label={t('Καθαρισμός αναζήτησης', 'Clear search')} onClick={() => setSearchQuery('')}><X aria-hidden="true" /></button>}
        </div>
            {/* Sort Select */}
            <div className="catalog-sort flex max-w-full min-w-0 flex-wrap items-center gap-1.5 bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-1.5 text-xs text-stone-700">
              <label htmlFor="catalog-sort-select" className="text-[11px] text-stone-500 uppercase font-bold cursor-pointer">{t("Ταξινόμηση:", "Sort:")}</label>
              <select
                id="catalog-sort-select"
                aria-label={t("Ταξινόμηση δημιουργιών", "Sort products")}
                aria-describedby="catalog-sort-note"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="min-w-0 max-w-full bg-transparent font-bold text-stone-800 focus:outline-none cursor-pointer text-xs"
              >
                <option value="featured">{t("Προτάσεις", "Featured")}</option>
                <option value="price-asc">{t("Τιμή ↑", "Price ↑")}</option>
                <option value="price-desc">{t("Τιμή ↓", "Price ↓")}</option>
              </select>
              <span id="catalog-sort-note" className="basis-full text-[10px] font-normal text-stone-500">
                {sortBy === 'price-asc' || sortBy === 'price-desc' ? t("Πρώτα όσα μπορούν να αγοραστούν.", "Items you can buy appear first.") : t("Τα εξαντλημένα εμφανίζονται τελευταία.", "Sold items appear last.")}
              </span>
            </div>
        </div>
        <details className="gallery-filters" open={filtersOpen} onToggle={event => setFiltersOpen(event.currentTarget.open)}>
          <summary>{t("Φίλτρα", "Filters")}{(selectedCollection || selectedColor || maximumPrice || showFavoritesOnly) && <span className="shop-filter-active">{t('Ενεργά', 'Active')}</span>}</summary>
          <FilterBar label={t("Φίλτρα Shop", "Shop filters")} search={searchQuery} onSearch={setSearchQuery}
          placeholder={t("Όνομα, συλλογή, υλικό ή χρώμα", "Name, collection, material or color")}
          categories={[]} hideSearch
          selectedCategory={selectedCategory} onCategory={setSelectedCategory}
          actions={<>
            {collections.length > 0 && <label className="catalog-sort"><span>{t('Συλλογή', 'Collection')}</span>
              <select value={selectedCollection} onChange={event => setSelectedCollection(event.target.value)}>
                <option value="">{t('Όλες οι συλλογές', 'All collections')}</option>
                {selectedCollection && !collections.includes(selectedCollection) && <option value={selectedCollection}>{localizedTerm(selectedCollection, locale)}</option>}
                {collections.map(collection => <option key={collection} value={collection}>{localizedTerm(collection, locale)}</option>)}
              </select>
            </label>}
            {colors.length > 0 && <label className="catalog-sort"><span>{t('Χρώμα', 'Colour')}</span>
              <select value={selectedColor} onChange={event => setSelectedColor(event.target.value)}>
                <option value="">{t('Όλα τα χρώματα', 'All colours')}</option>
                {colors.map(color => <option key={color} value={color}>{localizedTerm(colorKey(color) === 'μωβ' ? 'Μωβ' : colorKey(color) === 'χαλκινο' ? 'Χάλκινο' : color, locale)}</option>)}
              </select>
            </label>}
            <label className="catalog-sort"><span>{t('Έως (€)', 'Up to (€)')}</span>
              <input type="text" inputMode="decimal" value={maximumPrice} onChange={event => setMaximumPrice(event.target.value)} className="w-20 bg-transparent" />
            </label>
            <button
              onClick={() => setShowFavoritesOnly(!showFavoritesOnly)}
              aria-pressed={showFavoritesOnly} type="button"
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                showFavoritesOnly
                  ? 'bg-rose-50 text-rose-700 border-rose-300'
                  : 'bg-white text-stone-600 border-stone-200 hover:border-stone-300'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${showFavoritesOnly ? 'fill-rose-500 text-rose-500' : 'text-stone-500'}`} />
              <span>{t("Αγαπημένα (", "Favorites (")}{favoriteIds.length})</span>
            </button>

          </>} />
        </details>
        </div>


        {/* Catalog Results Header */}
        <div className="gallery-results flex items-center justify-between text-xs font-bold text-stone-500 px-1">
          <span aria-live="polite">{catalogOffline || isCatalogLoading ? '' : `${selectedCategory === 'Όλα' ? '' : `${localizedTerm(selectedCategory, locale)} · `}${t(`${filteredItems.length} δημιουργίες βρέθηκαν`, `${filteredItems.length} ${filteredItems.length === 1 ? 'product' : 'products'} found`)}`}</span>
          {(selectedCategory !== 'Όλα' || selectedCollection || selectedColor || maximumPrice || searchQuery || availableOnly || collectionShortcut || showFavoritesOnly) && (
            <button
              onClick={clearCatalogFilters}
              className="text-stone-800 hover:underline font-bold"
            >{t("Καθαρισμός φίλτρων", "Clear filters")}</button>
          )}
        </div>

        {/* Products Grid */}
        {isCatalogLoading ? (
          <div role="status" aria-busy="true">
            <p className="sr-only">{t("Φόρτωση καταλόγου…", "Loading catalog…")}</p>
            <div aria-hidden="true" className="studio-product-grid grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4" data-density={shopSettings.catalogDensity}>
              {Array.from({ length: 8 }, (_, index) => <div key={index} className="space-y-3 pb-6 motion-safe:animate-pulse">
                <div className="aspect-square rounded-xl bg-stone-100" />
                <div className="h-4 w-4/5 rounded bg-stone-100" />
                <div className="h-4 w-1/3 rounded bg-stone-100" />
              </div>)}
            </div>
          </div>
        ) : catalogOffline ? (
          <div className="rounded-2xl border border-stone-200 bg-white px-5 py-10 text-center">
            <p role="status" className="text-sm text-stone-800">{t("Η συλλογή δεν είναι προσωρινά διαθέσιμη.", "The collection is temporarily unavailable.")}</p>
            <button type="button" className="studio-primary mt-4 border border-stone-300" onClick={() => {
              setCatalogOffline(false);
              setIsCatalogLoading(true);
              setCatalogRetry(attempt => attempt + 1);
            }}>{t("Δοκιμάστε ξανά", "Try again")}</button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-24 text-center bg-white border border-stone-200/90 rounded-2xl p-8 space-y-3">
            <p className="text-base font-bold text-stone-800">
              {showEmptyFavorites ? t("Δεν έχεις προσθέσει ακόμα αγαπημένα κοσμήματα.", "You haven’t added any favorites yet.") : t("Δεν βρέθηκαν δημιουργίες που να ταιριάζουν στα κριτήριά σου.", "No products match your filters.")}
            </p>
            <p className="text-xs text-stone-500">
              {showEmptyFavorites
                ? t("Πάτησε την καρδιά σε ένα κόσμημα για να το αποθηκεύσεις.", "Select the heart on a product to save it.")
                : t("Δοκίμασε να αλλάξεις κατηγορία ή να καθαρίσεις τα ενεργά φίλτρα αναζήτησης.", "Try another category or clear the filters.")}
            </p>
            <button
              onClick={clearCatalogFilters}
              className="mt-3 px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold hover:bg-stone-800 transition"
            >{t("Επιστροφή σε όλη τη συλλογή", "Back to the full collection")}</button>
          </div>
        ) : (
          <ShopCatalogGrid key={catalogKey} items={filteredItems} density={shopSettings.catalogDensity}
            showAll={reviewsJumpDuringLoad.current || reviewsCatalogKey === catalogKey}
            loadMoreLabel={t('Φόρτωση περισσότερων δημιουργιών', 'Load more products')}>
            {(item) => {
              const isFav = favoriteIds.includes(item.id);
              const isAvailable = isAvailableForSale(item);
              const canPurchase = isOrderableForSale(item);
              const discount = discountPercentage(item.price, item.originalPrice);
              const isSold = isSoldItem(item);
              const isAdded = !!addedIds[item.id];
              const vintedLink = (item.purchaseLinks || [])
                .filter(link => link.site?.trim().toLowerCase() === 'vinted')
                .map(link => publicMarketplaceLink(link.url, locale, window.location.origin)).find(Boolean);

              // Media list & active media index on card
              const mediaList = getItemMediaList(item);
              const activeCardMedia = mediaList[0];
              const hasVideo = mediaList.some((m) => m.type === 'video');

              const likesCount = getItemLikes(item);

              return (
                <ContentCard
                  key={item.id}
                  onClick={() => handleOpenDetail(item)}
                  role="group"
                  aria-label={localizedName(item, locale) || t('Κόσμημα', 'Jewelry')}
                  muted={!isAvailable}
                  className="border-stone-200/80 hover:border-stone-400/80"
                >
                  {/* Media Container (Clean 4:5 Luxury Jewelry Aspect) */}
                  <div className="catalog-product-media relative aspect-[3/4] overflow-hidden bg-stone-100">
                    {activeCardMedia.type === 'video' ? (
                      <ShopCardVideo
                        url={activeCardMedia.url}
                        poster={mediaList.find(media => media.type === 'image')?.url}
                        className={`w-full h-full object-contain p-1 transition-transform duration-500 group-hover:scale-[1.02] ${
                          isSold ? 'grayscale-[15%] opacity-90' : ''
                        }`}
                      />
                    ) : (
                      <img
                        src={activeCardMedia.url}
                        {...catalogImagePreview(activeCardMedia.url, '(max-width: 355px) calc(100vw - 2rem), (max-width: 767px) calc(50vw - 1.5rem), (max-width: 1279px) 30vw, 22vw')}
                        alt={activeCardMedia.url === '/logo.svg' ? t("Δεν υπάρχει φωτογραφία", "No photo available") : localizedName(item, locale) || t("Κόσμημα Aram Creations", "Aram Creations jewelry")}
                        referrerPolicy="no-referrer"
                        className={`w-full h-full object-contain p-1 transition-transform duration-500 group-hover:scale-[1.02] ${
                          isSold ? 'grayscale-[15%] opacity-90' : ''
                        }`}
                        loading="lazy"
                        decoding="async"
                      />
                    )}

                    {/* Discreet Luxury Sold Overlay */}
                    {isSold && (
                      <div className="absolute inset-0 bg-stone-950/30 backdrop-blur-[1px] z-10 flex items-center justify-center pointer-events-none transition-all duration-300 group-hover:bg-stone-950/20">
                        <StatusBadge className="px-3.5 py-1.5 tracking-[0.2em]">{t("Πουλήθηκε", "Sold")}</StatusBadge>
                      </div>
                    )}

                    {/* Discount badge if has originalPrice */}
                    {isAvailable && discount !== null && (
                      <div className="absolute top-2.5 left-2.5 z-10">
                        <span className="px-2.5 py-0.5 text-[10px] font-black tracking-wider uppercase rounded-full bg-rose-600 text-white shadow-xs">
                          -{discount}%
                        </span>
                      </div>
                    )}

                    {/* Discreet status badge if not available and NOT sold */}
                    {!isAvailable && !isSold && (
                      <div className="absolute top-2.5 left-2.5 z-10">
                        <StatusBadge>{localizedTerm(inventoryLabel(item), locale)}</StatusBadge>
                      </div>
                    )}

                    {/* Sleek Minimal Heart / Favorite Button */}
                    <button
                      type="button"
                      onClick={(e) => toggleFavorite(item.id, e)}
                      aria-label={isFav ? t(`Αφαίρεση ${localizedName(item, locale)} από τα αγαπημένα`, `Remove ${localizedName(item, locale)} from favorites`) : t(`Προσθήκη ${localizedName(item, locale)} στα αγαπημένα`, `Save ${localizedName(item, locale)} to favorites`)}
                      aria-pressed={isFav}
                      className={`catalog-card-favorite absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full backdrop-blur-xs transition-transform active:scale-90 flex items-center justify-center border shadow-xs ${
                        isFav
                          ? 'bg-rose-50/95 border-rose-200 text-rose-600'
                          : 'bg-white/80 hover:bg-white border-stone-200/80 text-stone-600 hover:text-stone-900'
                      }`}
                      title={isFav ? t("Αφαίρεση από τα αγαπημένα", "Remove from favorites") : t("Προσθήκη στα αγαπημένα", "Add to favorites")}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
                    </button>

                  </div>

                  {/* Card Content Info (Clean MONÉ-style Layout) */}
                  <div className="catalog-card-copy">
                    <div>
                      {/* Micro-header: Category + Refined Views & Likes */}
                      <div className="catalog-card-meta">
                        <span className="catalog-card-category">
                          {localizedTerm(item.category || item.collection || '', locale) || t("Κόσμημα", "Jewelry")}
                        </span>
                        <div className="catalog-card-counts flex items-center gap-2.5 text-[11px] font-medium">
                          <span className="flex items-center gap-1" title={t(`${likesCount} αγαπημένα`, `${likesCount} favorites`)}>
                            <Heart className={`w-3 h-3 ${isFav ? 'fill-rose-500 text-rose-500' : 'text-stone-400'}`} />
                            <span>{likesCount}</span>
                          </span>
                          <span className="flex items-center gap-1" title={t(`${getItemViews(item)} ${getItemViews(item) === 1 ? 'προβολή' : 'προβολές'}`, `${getItemViews(item)} ${getItemViews(item) === 1 ? 'view' : 'views'}`)} aria-label={t(`${getItemViews(item)} ${getItemViews(item) === 1 ? 'προβολή' : 'προβολές'}`, `${getItemViews(item)} ${getItemViews(item) === 1 ? 'view' : 'views'}`)}><Eye className="w-3 h-3" aria-hidden="true" /><span>{getItemViews(item)}</span></span>
                        </div>
                      </div>

                      {/* Clean Product Title */}
                      <h3 className="catalog-card-title">
                        <button
                          type="button"
                          aria-label={t(`Προβολή λεπτομερειών για ${localizedName(item, locale) || 'Κόσμημα'}`, `View details for ${localizedName(item, locale) || 'Jewelry'}`)}
                          className="w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
                        >
                          <span lang={publicTextLanguage(localizedName(item, locale), locale)}>{localizedName(item, locale)}</span>
                        </button>
                      </h3>
                    </div>

                    {/* Footer: Price & Subtle Actions */}
                    <div className="catalog-card-footer">
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        {isSold ? null : discount !== null ? (
                          <>
                            <span className="text-base font-bold text-stone-900 tracking-tight" style={{ fontFamily: 'inherit' }}>
                              {hasShopPrice(item.price) ? formatEuro(item.price, locale) : '-'}
                            </span>
                            <span className="text-xs font-medium text-stone-600 line-through">
                              {formatEuro(item.originalPrice, locale)}
                            </span>
                          </>
                        ) : (
                          <span className="text-base font-semibold text-stone-900 tracking-tight" style={{ fontFamily: 'inherit' }}>
                            {!canPurchase && hasShopPrice(item.price) && Number(item.price) === 0 ? t('Μη διαθέσιμο', 'Unavailable') : hasShopPrice(item.price) ? formatEuro(item.price, locale) : '-'}
                          </span>
                        )}
                      </div>

                      <div className="catalog-card-actions">
                        {!isSold && <button
                          disabled={!canPurchase}
                          onClick={(e) => handleAdd(item, e)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                            !canPurchase
                              ? 'bg-stone-100 text-stone-400 border border-stone-200/80 cursor-not-allowed'
                              : isAdded
                              ? 'bg-emerald-700 text-white font-semibold'
                              : 'bg-stone-900 hover:bg-stone-800 active:scale-[0.98] text-white focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:outline-none'
                          }`}
                        >
                          {isAdded ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>{t("Μπήκε!", "Added!")}</span>
                            </>
                          ) : (
                            <>
                              <ShoppingBag className="w-3.5 h-3.5" />
                              <span>{!isAvailable ? (isSold ? t("Πουλήθηκε", "Sold") : t("Μη διαθέσιμο", "Unavailable")) : !canPurchase ? t("Τιμή μη διαθέσιμη", "Price unavailable") : t("Καλάθι", "Add to bag")}</span>
                            </>
                          )}
                        </button>}
                        {vintedLink && !isSold && (
                          <a
                            href={vintedLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="px-2 py-1.5 rounded-lg bg-white border border-stone-300 text-stone-800 text-[11px] font-semibold hover:bg-stone-100 transition-colors flex items-center gap-1"
                            aria-label={t("Αγορά στο Vinted (νέα καρτέλα)", "Buy on Vinted (new tab)")}
                          >
                            <span>Vinted</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </ContentCard>
              );
            }}
          </ShopCatalogGrid>
        )}
        {collections.length > 0 && (
          <section className="mt-8" aria-labelledby="shop-explore-collections">
            <h2 id="shop-explore-collections" className="mb-2 text-lg font-semibold">{t("Ανακαλύψτε τις συλλογές", "Explore collections")}</h2>
            <nav aria-labelledby="shop-explore-collections" className="catalog-landing-nav">
              {PUBLIC_SHOP_LANDINGS.map(landing => (
                <a key={landing.slug} href={publicCollectionPath(locale, landing.slug)} className="catalog-landing-link">
                  {locale === 'en' ? landing.labelEn : landing.labelEl}
                </a>
              ))}
            </nav>
          </section>
        )}
      </div>

      {/* Comprehensive Product Detail Modal with Full Media & Metrics Support */}
      {selectedItem && (
        <DetailView
          title={t('Λεπτομέρειες', 'Details') + ': ' + (localizedName(selectedItem, locale) || t('Κόσμημα', 'Jewelry'))}
          onClose={closeProductDetail}
          onPrevious={hasPrevModalItem ? handlePrevModalItem : undefined}
          onNext={hasNextModalItem ? handleNextModalItem : undefined}
          previousLabel={t("Προηγούμενο κόσμημα", "Previous product")}
          nextLabel={t("Επόμενο κόσμημα", "Next product")}
        >
            {/* LEFT COLUMN: Rich Media Stage (Images & Videos) */}
            <div className="shop-detail-media w-full shrink-0 border-b border-stone-200 bg-stone-100 p-4 sm:p-6 md:w-1/2 md:border-b-0 md:border-r">
              <MediaGallery
                media={selectedMediaList}
                activeIndex={activeMediaIndex}
                onActiveIndex={setActiveMediaIndex}
                title={localizedName(selectedItem, locale) || t("Κόσμημα", "Jewelry")}
                onOpen={activeMedia?.type === 'video' ? undefined : () => setIsLightboxOpen(true)}
              />
            </div>

            {/* RIGHT COLUMN: Product Details, Metrics, Materials & Actions */}
            <div className="w-full md:w-1/2 p-6 sm:p-8 flex flex-col justify-between overflow-y-auto">
              <div className="space-y-4">
                {/* Category & Collection */}
                <div className="flex items-center justify-between gap-3 border-b border-stone-100 pb-3 pr-14 sm:pr-16">
                  <span className="text-xs font-bold uppercase tracking-wider text-stone-500 min-w-0 flex-1 truncate">
                    {localizedTerm(selectedItem.category || '', locale)} {selectedItem.collection && `• ${localizedTerm(selectedItem.collection, locale)}`}
                  </span>

                  {/* Likes & Views Metrics Display - Clean Non-breaking Pill */}
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-stone-600 bg-stone-100/90 border border-stone-200/90 px-3 py-1 rounded-full shrink-0 whitespace-nowrap shadow-xs">
                    <button
                      onClick={(e) => toggleFavorite(selectedItem.id, e)}
                      aria-label={favoriteIds.includes(selectedItem.id) ? t("Αφαίρεση από τα αγαπημένα", "Remove from favorites") : t("Προσθήκη στα αγαπημένα", "Add to favorites")}
                      aria-pressed={favoriteIds.includes(selectedItem.id)}
                      className={`flex items-center gap-1 transition ${
                        favoriteIds.includes(selectedItem.id) ? 'text-rose-600 font-bold' : 'hover:text-stone-800'
                      }`}
                      title={t("Αγαπημένο", "Favorite")}
                    >
                      <Heart
                        className={`w-3.5 h-3.5 shrink-0 ${
                          favoriteIds.includes(selectedItem.id) ? 'fill-rose-500 text-rose-500' : 'text-stone-400'
                        }`}
                      />
                      {getItemLikes(selectedItem) >= 10 && <span>{getItemLikes(selectedItem)}</span>}
                    </button>
                  </div>
                </div>

                {/* Title & Price */}
                <div>
                  <h2 className="catalog-detail-title">
                    <span lang={publicTextLanguage(localizedName(selectedItem, locale), locale)}>{localizedName(selectedItem, locale)}</span>
                  </h2>
                  <div className="mt-2 flex items-baseline gap-3 flex-wrap">
                    {!isSoldItem(selectedItem) && <span className="text-lg sm:text-2xl font-semibold text-stone-900">
                      {!isOrderableForSale(selectedItem) && hasShopPrice(selectedItem.price) && Number(selectedItem.price) === 0 ? t('Μη διαθέσιμο', 'Unavailable') : hasShopPrice(selectedItem.price) ? formatEuro(selectedItem.price, locale) : '-'}
                    </span>}
                    {!isSoldItem(selectedItem) && selectedDiscount !== null && (
                      <>
                        <span className="text-lg text-stone-600 line-through font-medium">
                          {formatEuro(selectedItem.originalPrice, locale)}
                        </span>
                        <span className="text-xs font-black px-2 py-0.5 rounded-full bg-rose-600 text-white shadow-xs">
                          -{selectedDiscount}%
                        </span>
                      </>
                    )}
                    <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                      !isAvailableForSale(selectedItem)
                        ? isSoldItem(selectedItem)
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-900'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}>
                      {localizedTerm(inventoryLabel(selectedItem), locale)}
                    </span>
                  </div>
                  {isSoldItem(selectedItem) ? (
                    <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium leading-relaxed text-rose-900">{t("Αυτό το κομμάτι είναι μοναδικό και έχει ήδη πουληθεί. Αν θέλεις κάτι παρόμοιο, επικοινώνησε μαζί μας μέσω", "This one-of-a-kind piece has sold. If you’d like something similar, contact us on")}{' '}
                      {/^https:\/\//i.test(shopSettings.fallbackLinks?.Instagram || '') ? <a href={shopSettings.fallbackLinks.Instagram} target="_blank" rel="noopener noreferrer" className="font-bold underline">Instagram</a> : 'Instagram'}{t(" ή", " or")}{' '}
                      <a href="mailto:aristeaamnta@gmail.com" className="font-bold underline">email</a>.
                    </div>
                  ) : null}
                </div>

                {/* Description */}
                {localizedDescription(selectedItem, locale) && catalogLabelKey(localizedDescription(selectedItem, locale)) !== catalogLabelKey(localizedName(selectedItem, locale)) && (
                  <p className="text-xs sm:text-sm text-stone-600 leading-relaxed font-sans whitespace-pre-wrap pt-2">
                    <span lang={publicTextLanguage(localizedDescription(selectedItem, locale), locale)}>{localizedDescription(selectedItem, locale)}</span>
                  </p>
                )}

                {/* Materials list */}
                {selectedItem.materials && selectedItem.materials.length > 0 && (
                  <div className="pt-3 border-t border-stone-100">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 block mb-1.5">{t("Υλικά Κατασκευής", "Materials")}</span>
                    <div className="flex flex-wrap gap-1.5">
                      {uniqueCatalogLabels(selectedItem.materials, materialKey).map((mat, i) => (
                        <span
                          key={i}
                          className="bg-stone-100 text-stone-800 text-xs px-2.5 py-1 rounded-lg font-medium border border-stone-200"
                        >
                          {localizedTerm(mat, locale)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Colors */}
                {selectedItem.colors && selectedItem.colors.length > 0 && (
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-stone-600 block mb-1.5">{t("Χρώματα", "Colors")}</span>
                    <div className="flex flex-wrap gap-1.5">
                      {uniqueCatalogLabels(selectedItem.colors, colorKey).map((col, i) => (
                        <span
                          key={i}
                          className="text-stone-800 text-xs py-1 pr-3 font-medium"
                        >
                          <span className="inline-block w-2.5 h-2.5 rounded-full mr-1.5 border border-stone-200 align-middle" style={{ backgroundColor: catalogColorSwatch(col, shopSettings.colorPalette) }} aria-hidden="true" />
                          {localizedTerm(col, locale)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Dimensions / Weight */}
                {(selectedItem.dimensions || selectedItem.weight) && (
                  <div className="flex gap-6 text-xs text-stone-600 pt-2">
                    {selectedItem.dimensions && (
                      <div>
                        <span className="block text-[10px] uppercase font-bold text-stone-600">{t("Διαστάσεις", "Dimensions")}</span>
                        <span className="font-medium">{selectedItem.dimensions}</span>
                      </div>
                    )}
                    {selectedItem.weight && (
                      <div>
                        <span className="block text-[10px] uppercase font-bold text-stone-600">{t("Βάρος", "Weight")}</span>
                        <span className="font-medium">{selectedItem.weight}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <a href="#returns" className="text-sm font-medium text-stone-800 underline underline-offset-4">
                {t('Αποστολές και επιστροφές', 'Shipping and returns')}
              </a>

              {/* Purchase and Add to Bag Actions */}
              <div className="pt-6 border-t border-stone-100 space-y-2.5 mt-6">
                <button
                  disabled={!isOrderableForSale(selectedItem)}
                  onClick={() => {
                    handleAdd(selectedItem);
                    closeProductDetail();
                  }}
                  className={`w-full py-3.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-md ${
                    !isOrderableForSale(selectedItem)
                      ? 'bg-stone-200 text-stone-500 cursor-not-allowed'
                      : 'bg-stone-900 hover:bg-stone-800 text-white'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>
                    {!isAvailableForSale(selectedItem)
                      ? localizedTerm(inventoryLabel(selectedItem), locale)
                      : !isOrderableForSale(selectedItem)
                      ? t("Τιμή μη διαθέσιμη", "Price unavailable")
                      : t("Προσθήκη στο καλάθι", "Add to bag")}
                  </span>
                </button>

                {/* Vinted and External Purchase Links */}
                {!isSoldItem(selectedItem) && (selectedItem.purchaseLinks || []).map((link, idx) => {
                  const href = publicMarketplaceLink(link.url, locale, window.location.origin);
                  return href && (
                  <a
                    key={idx}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-3 rounded-xl bg-white hover:bg-stone-100 border border-stone-300 text-stone-900 font-bold text-xs flex items-center justify-center gap-2 transition"
                  >
                    <span>{t("Αγορά μέσω ", "Buy on ")}{link.site || new URL(href, window.location.origin).hostname || t('εξωτερικό σύνδεσμο', 'external link')}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  );
                })}
                {!isSoldItem(selectedItem) && (selectedItem.postedPlatforms || []).filter(link => link.showInShop === true).map((link, idx) => {
                  const href = publicMarketplaceLink(link.url, locale, window.location.origin);
                  if (!href || (selectedItem.purchaseLinks || []).some(purchase => publicMarketplaceLink(purchase.url, locale, window.location.origin) === href)) return null;
                  return (
                    <a key={idx} href={href} target="_blank" rel="noopener noreferrer"
                      className="w-full py-3 rounded-xl border border-stone-200 text-stone-800 font-bold text-xs flex items-center justify-center gap-2">
                      {t("Δείτε την ανάρτηση στο ", "View listing on ")}{link.site}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  );
                })}
              </div>
            </div>
        </DetailView>
      )}

      {isLightboxOpen && selectedItem && zoomImages.length > 0 && (
        <ImageLightbox images={zoomImages} title={localizedName(selectedItem, locale) || t("Κόσμημα", "Jewelry")}
          index={zoomImages.findIndex(media => media.mediaIndex === activeMediaIndex)}
          onIndexChange={index => setActiveMediaIndex(zoomImages[index].mediaIndex)}
          onClose={() => setIsLightboxOpen(false)} />
      )}

      <div className="px-4 pb-4 text-center"><a href="#customer-reviews" onClick={handleScrollToReviews} className="inline-flex items-center gap-1 text-sm underline underline-offset-4"><Star size={14} aria-hidden="true" />{t(" Αξιολογήσεις", " Reviews")}</a></div>

      {/* Official Customer Reviews & Social Proof */}
      <DeferredVintedReviewsSection
        theme={shopSettings.visualTheme}
      />
    </SectionShell>
  );
};
