import { CatalogPhoto } from './content/CatalogPhoto';
import { getItemMediaList } from '../lib/shop-media';
import { matchesShopCollectionShortcut, publicMarketplaceLink, type ShopCollectionShortcut } from '../lib/shop-discovery';
import { closeProductHistory, openProductHistory } from '../lib/shop-product-history';
import { catalogColorSwatch, catalogLabelKey, colorKey, materialKey, uniqueCatalogLabels } from '../lib/catalog-labels';
import { ARAM_BRAND_NAME, PRODUCT_CARE_EL, PRODUCT_CARE_EN, localizedName, localizedDescription, localizedTerm, publicTextLanguage } from '../lib/public-copy';
import { productIdFromPath, publicPath, shopProductDialogPath, storefrontLink } from '../lib/public-locale';
import { renderPublicProduct } from '../lib/public-seo';
import { usePublicLanguage } from "../lib/use-public-language";
import { CollectionHero } from './content/CollectionHero';
import { CollectionCircles } from './content/CollectionCircles';
import { ImageLightbox } from './ImageLightbox';
import { inventoryLabel, isAvailableForSale, isOrderableForSale, isSoldItem } from '../lib/stock-edit';
import { compareShopPrice, compareShopPurchasePriority, withinShopPriceLimit } from '../lib/shop-price-sort';
import { discountPercentage, formatEuro, hasChargeablePrice } from '../lib/money';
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
import { initialHeroSnapshot, cacheHeroSnapshot, pickHeroSnapshot } from '../lib/hero-media';
import { trackShopMetric } from '../lib/shop-metrics';
import {
  doc,
  onSnapshot
} from 'firebase/firestore';
import {
  ShoppingBag,
  LayoutGrid,
  List as ListIcon,
  ExternalLink,
  Heart,
  Check,
  Share2,
  Star
} from 'lucide-react';

const LazyVintedReviewsSection = React.lazy(() =>
  import('./VintedReviewsSection').then(module => ({ default: module.VintedReviewsSection }))
);

interface ShopViewProps {
  onAddToCart: (item: JewelryItem) => void;
  onOpenReturns: () => void;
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

export function vintedFavoriteCount(item: { vintedFavorites?: number }): number | null {
  const count = item.vintedFavorites;
  return typeof count === 'number' && Number.isInteger(count) && count >= 0 ? count : null;
}

export const ShopView: React.FC<ShopViewProps> = ({ onAddToCart, onOpenReturns }) => {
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
  const [minimumPrice, setMinimumPrice] = useState('');
  const [layout, setLayout] = useState<'grid' | 'list'>(() => {
    try { return localStorage.getItem('aram-shop-layout') === 'list' ? 'list' : 'grid'; }
    catch { return 'grid'; }
  });
  const selectLayout = (next: 'grid' | 'list') => {
    setLayout(next);
    try { localStorage.setItem('aram-shop-layout', next); } catch { /* Optional preference. */ }
  };
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<string>('featured');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [collectionShortcut, setCollectionShortcut] = useState<ShopCollectionShortcut | null>(null);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState<boolean>(false);

  useEffect(() => {
    return onSnapshot(doc(db, 'settings', 'shop'), { includeMetadataChanges: true }, (snapshot) => {
      if (snapshot.metadata.fromCache && !snapshot.exists()) return;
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
  const directProductHandled = useRef('');
  const [activeMediaIndex, setActiveMediaIndex] = useState<number>(0);
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [shareFeedback, setShareFeedback] = useState('');

  // Close modals on Escape key
  // Public catalog via the cached endpoint, not a Firestore listener: a live
  // subscription re-read all ~171 shopCatalog documents on every page load
  // (no persistent client cache), which drove Firestore read billing. The
  // endpoint caches server-side/CDN for 5 minutes, so Back Office edits appear
  // within minutes; cart items still sync live per document in App, and
  // checkout re-validates stock/price server-side before charging.
  useEffect(() => {
    const controller = new AbortController();
    setIsCatalogLoading(true);
    fetch('/api/public-catalog', { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) })
      .then(async response => {
        if (!response.ok) throw new Error('Public catalog unavailable');
        const catalog: unknown = await response.json();
        if (!Array.isArray(catalog)) throw new Error('Invalid public catalog response');
        if (controller.signal.aborted) return;
        // Firestore remains the source of truth via the endpoint projection.
        // A deleted or missing record must not be resurrected by merging the
        // local seed catalog.
        setJewelryList((catalog as JewelryItem[]).filter((item: any) => item?.id && !item.isDeleted && !item.deletedAt));
        setCatalogOffline(false);
        setIsCatalogLoading(false);
      })
      .catch(err => {
        if (controller.signal.aborted) return;
        console.warn('Public catalog could not be loaded:', err);
        setCatalogOffline(true);
        setIsCatalogLoading(false);
      });
    return () => controller.abort();
  }, [catalogRetry]);

  // Open Detail Modal & Register View
  const handleOpenDetail = (item: JewelryItem, updateHistory = true) => {
    if (updateHistory) {
      if (productIdFromPath(window.location.pathname) && !window.history.state?.aramProductModal) {
        window.history.replaceState(window.history.state, '', `${locale === 'en' ? '/en' : ''}/product/${encodeURIComponent(item.id)}`);
      } else openProductHistory(window.history, locale, item.id);
      window.dispatchEvent(new Event('aram:locationchange'));
    }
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
    if (window.history.state?.aramProductModal) closeProductHistory(window.history);
    else if (productIdFromPath(window.location.pathname)) {
      let internalReturn = false;
      try {
        const referrer = new URL(document.referrer);
        internalReturn = referrer.origin === window.location.origin && /^\/(?:en\/)?(?:collection\/[^/]+|)?\/?$/.test(referrer.pathname);
      } catch { /* A direct external visit returns to the Shop. */ }
      if (internalReturn && window.history.length > 1) window.history.back();
      else {
        window.history.replaceState(window.history.state, '', publicPath(locale) + '#shop-catalog');
        window.dispatchEvent(new Event('aram:locationchange'));
        requestAnimationFrame(() => document.getElementById('shop-catalog')?.scrollIntoView({ block: 'start', behavior: 'instant' }));
      }
    }
  };

  // Product SEO pages can add an available item directly to the bag. A stale
  // availability signal falls back to the item's detail modal.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const addToBagId = params.get('addToBag');
    const productId = params.get('product');
    const pathId = productIdFromPath(window.location.pathname);
    const requestedId = addToBagId || productId || pathId;
    if (!requestedId || isCatalogLoading) return;
    if (pathId && directProductHandled.current === pathId) return;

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
    if (pathId) directProductHandled.current = pathId;
    handleOpenDetail(item, !pathId);
  }, [isCatalogLoading, jewelryList, onAddToCart]);

  useEffect(() => {
    if (!selectedItem || productIdFromPath(window.location.pathname) !== selectedItem.id) return;
    const page = renderPublicProduct(selectedItem, locale);
    // Parse only the metadata: parsing the fallback body can start duplicate
    // image and video requests in browsers even in a detached document.
    const head = page.slice(0, page.indexOf('</head>') + '</head>'.length)
      .replace('<link id="public-detail-style" rel="stylesheet" href="/assets/public-detail.css">', '')
      .replace('<script defer src="/assets/public-detail-media.js"></script>', '');
    const metadata = new DOMParser().parseFromString(head, 'text/html');
    document.title = metadata.title;
    for (const selector of ['meta[name="description"]', 'meta[property^="og:"]', 'meta[name^="twitter:"]', 'link[rel="canonical"]', 'link[rel="alternate"][hreflang]']) {
      for (const source of metadata.head.querySelectorAll(selector)) {
        const key = source.getAttribute('property') ? `[property="${source.getAttribute('property')}"]` : source.getAttribute('name') ? `[name="${source.getAttribute('name')}"]` : source.getAttribute('hreflang') ? `[rel="alternate"][hreflang="${source.getAttribute('hreflang')}"]` : '[rel="canonical"]';
        const target = document.head.querySelector(source.tagName.toLowerCase() + key);
        const attr = source.tagName === 'LINK' ? 'href' : 'content';
        if (target && source.hasAttribute(attr)) target.setAttribute(attr, source.getAttribute(attr)!);
      }
    }
    const schema = document.getElementById('aram-schema-jsonld');
    const sourceSchema = metadata.head.querySelector('script[type="application/ld+json"]');
    if (schema && sourceSchema) schema.textContent = sourceSchema.textContent;
  }, [selectedItem, locale]);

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
      if (!withinShopPriceLimit(item.price, maximumPrice, minimumPrice)) return false;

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
  }, [jewelryList, selectedCategory, selectedCollection, selectedColor, maximumPrice, minimumPrice, searchQuery, showFavoritesOnly, favoriteIds, availableOnly, collectionShortcut, sortBy, locale]);

  const catalogKey = JSON.stringify([locale, selectedCategory, selectedCollection, selectedColor, maximumPrice, minimumPrice, searchQuery, sortBy, availableOnly, showFavoritesOnly, collectionShortcut]);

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
    setMinimumPrice('');
    setSearchQuery('');
    setAvailableOnly(false);
    setSortBy('featured');
    setCollectionShortcut(null);
    setShowFavoritesOnly(false);
  };
  useEffect(() => {
    const showFavorites = () => {
      clearCatalogFilters();
      setShowFavoritesOnly(true);
      requestAnimationFrame(() => {
        const catalog = document.getElementById('shop-catalog');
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

  const announcementHref = storefrontLink(shopSettings.announcementLink, locale, window.location.origin);

  const shippingPriceNote = t('Τα μεταφορικά προστίθενται στο ταμείο.', 'Shipping is added at checkout.');
  const handleShareProduct = async () => {
    if (!selectedItem) return;
    const url = new URL(shopProductDialogPath(locale, selectedItem.id), window.location.origin).toString();
    setShareFeedback('');
    try {
      if (navigator.share) await navigator.share({ title: `${localizedName(selectedItem, locale)} • ${ARAM_BRAND_NAME}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setShareFeedback(t('Ο σύνδεσμος αντιγράφηκε.', 'Link copied.'));
      }
    } catch (error) {
      if ((error as DOMException)?.name !== 'AbortError') setShareFeedback(t('Δεν ήταν δυνατή η κοινοποίηση.', 'Could not share this product.'));
    }
  };

  const selectedPurchase = selectedItem && (
    <div className="shop-buy-summary">
      <div className="min-w-0">
      <div className="shop-buy-price product-detail-price-row flex items-baseline gap-x-3 gap-y-1 flex-wrap">
        {!isSoldItem(selectedItem) && hasChargeablePrice(selectedItem.price) && <span className="product-detail-price text-base sm:text-xl font-semibold text-stone-900">
          {formatEuro(selectedItem.price, locale)}
        </span>}
        {!isSoldItem(selectedItem) && selectedDiscount !== null && (
          <>
            <span className="product-detail-price-original text-sm text-stone-600 line-through font-medium">
              {formatEuro(selectedItem.originalPrice, locale)}
            </span>
            <span className="text-xs font-black px-2 py-0.5 rounded-full bg-rose-600 text-white shadow-xs">
              -{selectedDiscount}%
            </span>
          </>
        )}
        {!isOrderableForSale(selectedItem) && (
          <span className={`product-detail-status text-xs font-bold px-2.5 py-0.5 rounded-full ${
            isSoldItem(selectedItem) ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-900'
          }`}>
            {isAvailableForSale(selectedItem)
              ? t('Τιμή μη διαθέσιμη', 'Price unavailable')
              : localizedTerm(inventoryLabel(selectedItem), locale)}
          </span>
        )}
      </div>
      </div>
      {isOrderableForSale(selectedItem) && (
        <button type="button" className="shop-buy-action" onClick={() => {
          handleAdd(selectedItem);
          closeProductDetail();
        }}>
          <ShoppingBag size={16} aria-hidden="true" />
          {t('Προσθήκη στο καλάθι', 'Add to bag')}
        </button>
      )}
      {isOrderableForSale(selectedItem) && <p className="shop-buy-note text-xs text-stone-600">{shippingPriceNote}</p>}
    </div>
  );

  return (
    <SectionShell section="shop" className="catalog-view">
      <CollectionHero collection="shop" posterUrl={shopSettings.heroImageUrl}
        title={t(shopSettings.heroTitle.trim() || "Κοσμήματα με αληθινά άνθη", "Jewelry with real flowers")}
        description={t(shopSettings.heroSubtitle.trim(), "Handmade necklaces, earrings and sets with real flowers preserved in clear resin.")} appearance={shopSettings.heroAppearance} />

      {shopSettings.announcementEnabled && shopSettings.announcementText && (
        <div className="bg-stone-900 px-4 py-3 text-center text-sm font-semibold text-white">
          <span lang={publicTextLanguage(shopSettings.announcementText, locale)}>{announcementHref ? <a href={announcementHref} className="underline underline-offset-2">{shopSettings.announcementText}</a> : shopSettings.announcementText}</span>
        </div>
      )}

      <CollectionCircles id="shop-collections" catalogId="shop-catalog" selected={selectedCollection}
        items={collections.slice().sort((a, b) => {
          const featured = ['Real Flowers Collection', 'Butterflies Collection', 'Vintage Collection', '3D Printed Collection'].map(catalogLabelKey);
          const rank = (name: string) => {
            const index = featured.indexOf(catalogLabelKey(name));
            return index < 0 ? featured.length : index;
          };
          return rank(a) - rank(b);
        }).flatMap(collection => {
          const item = jewelryList.find(product => catalogLabelKey(product.collection || '') === catalogLabelKey(collection)
            && getItemMediaList(product).some(media => media.type === 'image' && media.url));
          const image = item && getItemMediaList(item).find(media => media.type === 'image')?.url;
          return image ? [{ id: collection, label: localizedTerm(collection, locale), image }] : [];
        }).slice(0, 4)}
        onSelect={collection => {
          setSelectedCollection(collection);
          setSelectedCategory('Όλα');
        }} />

      {/* Main Content Area */}
      <div id="shop-catalog" tabIndex={-1} className="catalog-content public-catalog portfolio-gallery shop-portfolio-template" data-layout={layout}>
        <div className="gallery-catalog-heading">
          <h2 className="catalog-heading">{t("Η συλλογή", "The collection")}</h2>
        </div>
        <FilterBar label={t("Φίλτρα Shop", "Shop filters")} search={searchQuery} onSearch={setSearchQuery}
          placeholder={t("Αναζήτηση προϊόντων", "Search products")}
          activeFilterCount={[availableOnly, collectionShortcut, selectedCollection, selectedColor, minimumPrice || maximumPrice, showFavoritesOnly].filter(Boolean).length}
          categories={visibleCategories.map(category => ({ id: category, label: localizedTerm(category, locale) }))}
          selectedCategory={selectedCategory} onCategory={setSelectedCategory} onClear={clearCatalogFilters}
          sortControl={<select id="catalog-sort-select" aria-label={t("Ταξινόμηση δημιουργιών", "Sort products")}
            value={sortBy} onChange={event => setSortBy(event.target.value)}>
            <option value="featured">{t("Προτάσεις", "Featured")}</option>
            <option value="price-asc">{t("Τιμή ↑", "Price ↑")}</option>
            <option value="price-desc">{t("Τιμή ↓", "Price ↓")}</option>
          </select>}
          actions={<>
            <label className="public-filter-choice">
              <input type="checkbox" checked={showFavoritesOnly} onChange={event => setShowFavoritesOnly(event.target.checked)} />
              <span>{t("Αγαπημένα", "Favorites")} ({favoriteIds.length})</span>
            </label>
            <fieldset className="shop-filter-options">
              <legend>{t("Γρήγορα φίλτρα", "Quick filters")}</legend>
              <label><input type="checkbox" checked={availableOnly} onChange={event => setAvailableOnly(event.target.checked)} />{t("Διαθέσιμα", "Available")}</label>
              <label><input type="checkbox" checked={collectionShortcut === 'orchids'} onChange={event => setCollectionShortcut(event.target.checked ? 'orchids' : null)} />{t("Ορχιδέες", "Orchids")}</label>
              <label><input type="checkbox" checked={collectionShortcut === 'gifts'} onChange={event => setCollectionShortcut(event.target.checked ? 'gifts' : null)}
                aria-label={t('Δημιουργίες που αναφέρουν τη λέξη δώρο', 'Products mentioning the word gift')} />{t('Δώρο', 'Gift')}</label>
            </fieldset>
            {collections.length > 0 && <label className="catalog-sort"><span>{t('Συλλογή', 'Collection')}</span>
              <select value={selectedCollection} onChange={event => setSelectedCollection(event.target.value)}>
                <option value="">{t('Όλες οι συλλογές', 'All collections')}</option>
                {selectedCollection && !collections.includes(selectedCollection) && <option value={selectedCollection}>{localizedTerm(selectedCollection, locale)}</option>}
                {collections.map(collection => <option key={collection} value={collection}>{localizedTerm(collection, locale)}</option>)}
              </select>
            </label>}
            {colors.length > 0 && <fieldset className="shop-color-options">
              <legend>{t('Χρώμα', 'Colour')}</legend>
              <label><input type="radio" name="shop-color" checked={!selectedColor} onChange={() => setSelectedColor('')} />{t('Όλα τα χρώματα', 'All colours')}</label>
              {colors.map(color => <label key={color}>
                <input type="radio" name="shop-color" checked={selectedColor === color} onChange={() => setSelectedColor(color)} />
                <span className="shop-color-swatch" style={{ backgroundColor: catalogColorSwatch(color, shopSettings.colorPalette) }} aria-hidden="true" />
                <span>{localizedTerm(colorKey(color) === 'μωβ' ? 'Μωβ' : colorKey(color) === 'χαλκινο' ? 'Χάλκινο' : color, locale)}</span>
              </label>)}
            </fieldset>}
            <label className="catalog-sort"><span>{t('Από (€)', 'From (€)')}</span>
              <input type="text" inputMode="decimal" value={minimumPrice} onChange={event => setMinimumPrice(event.target.value)} className="w-16 bg-transparent" />
            </label>
            <label className="catalog-sort"><span>{t('Έως (€)', 'Up to (€)')}</span>
              <input type="text" inputMode="decimal" value={maximumPrice} onChange={event => setMaximumPrice(event.target.value)} className="w-20 bg-transparent" />
            </label>
          </>} />

        {/* Catalog Results Header */}
        <div className="gallery-results flex items-center justify-between text-xs font-bold text-stone-500 px-1">
          <span aria-live="polite">{catalogOffline || isCatalogLoading ? '' : `${selectedCategory === 'Όλα' ? '' : `${localizedTerm(selectedCategory, locale)} · `}${t(`${filteredItems.length} δημιουργίες βρέθηκαν`, `${filteredItems.length} ${filteredItems.length === 1 ? 'product' : 'products'} found`)}`}</span>
          <div className="portfolio-layout" role="group" aria-label={t('Προβολή προϊόντων', 'Product layout')}>
            <button type="button" aria-label={t('Προβολή πλέγματος', 'Grid view')} title={t('Πλέγμα', 'Grid')} aria-pressed={layout === 'grid'} onClick={() => selectLayout('grid')}><LayoutGrid size={18} aria-hidden="true" /></button>
            <button type="button" aria-label={t('Προβολή λίστας', 'List view')} title={t('Λίστα', 'List')} aria-pressed={layout === 'list'} onClick={() => selectLayout('list')}><ListIcon size={18} aria-hidden="true" /></button>
          </div>
          {(selectedCategory !== 'Όλα' || selectedCollection || selectedColor || maximumPrice || minimumPrice || searchQuery || availableOnly || collectionShortcut || showFavoritesOnly || sortBy !== 'featured') && (
            <button
              onClick={clearCatalogFilters}
              className="text-stone-800 hover:underline font-bold"
            >{t("Καθαρισμός φίλτρων", "Clear filters")}</button>
          )}
        </div>

        {/* Products Grid */}
        {isCatalogLoading ? (
          <div role="status" aria-busy="true" className="catalog-loading" data-state="loading">
            <p className="sr-only">{t("Φόρτωση καταλόγου…", "Loading catalog…")}</p>
            <div aria-hidden="true" className="catalog-skeleton studio-product-grid grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4" data-density={shopSettings.catalogDensity}>
              {Array.from({ length: 8 }, (_, index) => <div key={index} className="catalog-skeleton-card space-y-3 pb-6 motion-safe:animate-pulse">
                <div className="catalog-skeleton-media aspect-[4/5] rounded-xl bg-stone-100" />
                <div className="catalog-skeleton-title h-4 w-4/5 rounded bg-stone-100" />
                <div className="catalog-skeleton-price h-4 w-1/3 rounded bg-stone-100" />
              </div>)}
            </div>
          </div>
        ) : catalogOffline ? (
          <div className="catalog-unavailable-state rounded-2xl border border-stone-200 bg-white px-5 py-10 text-center" data-state="unavailable">
            <p role="status" className="text-sm text-stone-800">{t("Η συλλογή δεν είναι προσωρινά διαθέσιμη.", "The collection is temporarily unavailable.")}</p>
            <button type="button" className="studio-primary mt-4 border border-stone-300" onClick={() => {
              setCatalogOffline(false);
              setIsCatalogLoading(true);
              setCatalogRetry(attempt => attempt + 1);
            }}>{t("Δοκιμάστε ξανά", "Try again")}</button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="catalog-empty-state py-24 text-center bg-white border border-stone-200/90 rounded-2xl p-8 space-y-3" data-state="empty">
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
              const cardLikes = vintedFavoriteCount(item);
              const isAvailable = isAvailableForSale(item);
              const canPurchase = isOrderableForSale(item);
              const discount = discountPercentage(item.price, item.originalPrice);
              const isSold = isSoldItem(item);
              const isAdded = !!addedIds[item.id];

              // Media list & active media index on card
              const mediaList = getItemMediaList(item);
              const activeCardMedia = mediaList[0];
              const hasVideo = mediaList.some((m) => m.type === 'video');


              return (
                <ContentCard
                  key={item.id}
                  onClick={() => handleOpenDetail(item)}
                  role="group"
                  aria-label={localizedName(item, locale) || t('Κόσμημα', 'Jewelry')}
                  muted={!isAvailable && !isSold}
                  className="border-stone-200/80 hover:border-stone-400/80"
                >
                  {/* Media Container (Clean 4:5 Luxury Jewelry Aspect) */}
                  <div className="catalog-product-media relative aspect-[3/4] overflow-hidden bg-stone-100">
                    {activeCardMedia.type === 'video' ? (
                      <ShopCardVideo
                        url={activeCardMedia.url}
                        poster={mediaList.find(media => media.type === 'image')?.url}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <CatalogPhoto source={activeCardMedia.url}
                        preview={catalogImagePreview(activeCardMedia.url, layout === 'list' ? 'clamp(100px, 26vw, 208px)' : '(max-width: 1023px) calc(50vw - 1.5rem), 30vw')}
                        alt={localizedName(item, locale) || t(`Δημιουργία ${ARAM_BRAND_NAME}`, `${ARAM_BRAND_NAME} creation`)}
                        referrerPolicy="no-referrer"
                        fit="cover" focalPoint={(activeCardMedia as any).focalPoint} objectPosition={(activeCardMedia as any).objectPosition}
                        className="w-full h-full object-cover"
                        loading="lazy"
                        decoding="async"
                      />
                    )}

                    {/* Discreet Luxury Sold Overlay */}
                    {isSold && (
                      <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none">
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
                      aria-label={isFav ? t(`Αφαίρεση ${localizedName(item, locale)} από τα αγαπημένα. ${cardLikes === null ? '' : `${cardLikes} αγαπημένα στο Vinted`}`, `Remove ${localizedName(item, locale)} from favorites. ${cardLikes === null ? '' : `${cardLikes} Vinted favorites`}`) : t(`Προσθήκη ${localizedName(item, locale)} στα αγαπημένα. ${cardLikes === null ? '' : `${cardLikes} αγαπημένα στο Vinted`}`, `Save ${localizedName(item, locale)} to favorites. ${cardLikes === null ? '' : `${cardLikes} Vinted favorites`}`)}
                      aria-pressed={isFav}
                      className={`catalog-card-favorite absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full backdrop-blur-xs transition-transform active:scale-90 flex items-center justify-center border shadow-xs ${
                        isFav
                          ? 'bg-rose-50/95 border-rose-200 text-rose-600'
                          : 'bg-white/80 hover:bg-white border-stone-200/80 text-stone-600 hover:text-stone-900'
                      }`}
                      title={isFav ? t("Αφαίρεση από τα αγαπημένα", "Remove from favorites") : t("Προσθήκη στα αγαπημένα", "Add to favorites")}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
                      {cardLikes !== null && <span aria-hidden="true">{cardLikes}</span>}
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

                      </div>

                      {/* Clean Product Title */}
                      <h3 className="catalog-card-title">
                        <button
                          type="button"
                          aria-label={t(`Προβολή λεπτομερειών για ${localizedName(item, locale) || 'Κόσμημα'}`, `View details for ${localizedName(item, locale) || 'Jewelry'}`)}
                          className="min-h-11 w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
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
                            <span className="catalog-card-price text-base font-bold text-stone-900 tracking-tight" style={{ fontFamily: 'inherit' }}>
                              {formatEuro(item.price, locale)}
                            </span>
                            <span className="catalog-card-price-original text-xs font-medium text-stone-600 line-through">
                              {formatEuro(item.originalPrice, locale)}
                            </span>
                          </>
                        ) : (
                          <span className="catalog-card-price text-base font-semibold text-stone-900 tracking-tight" style={{ fontFamily: 'inherit' }}>
                            {hasChargeablePrice(item.price) ? formatEuro(item.price, locale) : t('Τιμή μη διαθέσιμη', 'Price unavailable')}
                          </span>
                        )}
                      </div>

                      <div className="catalog-card-actions">
                        {canPurchase && <button
                          type="button"
                          onClick={(event) => handleAdd(item, event)}
                          aria-label={isAdded ? t('Προστέθηκε στο καλάθι', 'Added to bag') : t('Προσθήκη στο καλάθι', 'Add to bag')}
                          className={`shop-card-buy ${isAdded ? 'bg-emerald-700 text-white' : 'bg-stone-900 text-white hover:bg-stone-800'}`}
                        >
                          {isAdded ? <Check size={16} aria-hidden="true" /> : <ShoppingBag size={16} aria-hidden="true" />}
                          <span>{isAdded ? t('Μπήκε!', 'Added!') : t('Καλάθι', 'Add to bag')}</span>
                        </button>}

                      </div>
                    </div>
                  </div>
                </ContentCard>
              );
            }}
          </ShopCatalogGrid>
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
          className="detail-view-panel--sheet"
          overlayActions={<>
            <button type="button" className="detail-glass-action" onClick={(e) => toggleFavorite(selectedItem.id, e)}
              aria-label={favoriteIds.includes(selectedItem.id) ? t("Αφαίρεση από τα αγαπημένα", "Remove from favorites") : t("Προσθήκη στα αγαπημένα", "Add to favorites")}
              aria-pressed={favoriteIds.includes(selectedItem.id)} title={t("Αγαπημένο", "Favorite")}>
              <Heart className={favoriteIds.includes(selectedItem.id) ? 'fill-rose-500 text-rose-500' : ''} aria-hidden="true" />
            </button>
            <button type="button" className="detail-glass-action" onClick={handleShareProduct}
              aria-label={t("Κοινοποίηση", "Share")} title={t("Κοινοποίηση", "Share")}>
              <Share2 aria-hidden="true" />
            </button>
          </>}
          footer={<div className="shop-buy-mobile detail-sticky-action">{selectedPurchase}</div>}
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
            <div className="shop-detail-copy w-full md:w-1/2 p-5 sm:p-8">
              <div className="space-y-4">
                {/* Category & Collection */}
                <div className="shop-detail-meta flex items-center justify-between gap-3 border-b border-stone-100 pb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-stone-500 min-w-0 flex-1 break-words">
                    {localizedTerm(selectedItem.category || '', locale)} {selectedItem.collection && `• ${localizedTerm(selectedItem.collection, locale)}`}
                  </span>

                  {vintedFavoriteCount(selectedItem) !== null && (
                    <span className="shop-detail-favorite-count"><Heart aria-hidden="true" />{vintedFavoriteCount(selectedItem)} {t('αγαπημένο', 'favorites')}</span>
                  )}
                </div>

                {/* Title & Price */}
                <div>
                  <h2 className="catalog-detail-title product-detail-title">
                    <span lang={publicTextLanguage(localizedName(selectedItem, locale), locale)}>{localizedName(selectedItem, locale)}</span>
                  </h2>
                  <div className="shop-buy-desktop">{selectedPurchase}</div>
                  {isSoldItem(selectedItem) ? (
                    <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium leading-relaxed text-rose-900">{t("Αυτό το κομμάτι είναι μοναδικό και έχει ήδη πουληθεί. Αν θέλεις κάτι παρόμοιο, επικοινώνησε μαζί μας μέσω", "This one-of-a-kind piece has sold. If you’d like something similar, contact us on")}{' '}
                      {/^https:\/\//i.test(shopSettings.fallbackLinks?.Instagram || '') ? <a href={shopSettings.fallbackLinks.Instagram} target="_blank" rel="noopener noreferrer" className="font-bold underline">Instagram</a> : 'Instagram'}{t(" ή", " or")}{' '}
                      <a href="mailto:aristeaamnta@gmail.com" className="font-bold underline">email</a>.
                    </div>
                  ) : null}
                </div>


                {shareFeedback && <p role="status" className="detail-share-feedback">{shareFeedback}</p>}
                {/* Description, materials, care and delivery as accordions.
                    Care wording is generic (see PRODUCT_CARE_*); no product-specific
                    facts are invented here. */}
                <div className="product-detail-accordions">
                  {localizedDescription(selectedItem, locale) && catalogLabelKey(localizedDescription(selectedItem, locale)) !== catalogLabelKey(localizedName(selectedItem, locale)) && (
                    <details className="product-accordion" data-accordion="description" open>
                      <summary className="product-accordion-summary">{t("Περιγραφή", "Description")}</summary>
                      <p className="product-accordion-body text-xs sm:text-sm text-stone-600 leading-relaxed font-sans whitespace-pre-wrap">
                        <span lang={publicTextLanguage(localizedDescription(selectedItem, locale), locale)}>{localizedDescription(selectedItem, locale)}</span>
                      </p>
                    </details>
                  )}

                  {((selectedItem.materials && selectedItem.materials.length > 0) ||
                    (selectedItem.colors && selectedItem.colors.length > 0) ||
                    selectedItem.dimensions || selectedItem.weight) && (
                    <details className="product-accordion" data-accordion="materials">
                      <summary className="product-accordion-summary">{t("Υλικά κατασκευής", "Materials")}</summary>
                      <div className="product-accordion-body">
                        {selectedItem.materials && selectedItem.materials.length > 0 && (
                          <ul className="catalog-detail-facts product-materials-list">
                            {uniqueCatalogLabels(selectedItem.materials, materialKey).map((mat, i) => (
                              <li key={i}>{localizedTerm(mat, locale)}</li>
                            ))}
                          </ul>
                        )}
                        {selectedItem.colors && selectedItem.colors.length > 0 && (
                          <div className="product-colors">
                            <span className="product-accordion-label">{t("Χρώματα", "Colors")}</span>
                            <div className="flex flex-wrap gap-1.5">
                              {uniqueCatalogLabels(selectedItem.colors, colorKey).map((col, i) => (
                                <span key={i} className="text-stone-800 text-xs py-1 pr-3 font-medium">
                                  <span className="inline-block w-2.5 h-2.5 rounded-full mr-1.5 border border-stone-200 align-middle" style={{ backgroundColor: catalogColorSwatch(col, shopSettings.colorPalette, 'transparent') }} aria-hidden="true" />
                                  {localizedTerm(col, locale)}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                        {(selectedItem.dimensions || selectedItem.weight) && (
                          <dl className="product-measurements flex gap-6 text-xs text-stone-600">
                            {selectedItem.dimensions && (
                              <div>
                                <dt className="product-accordion-label">{t("Διαστάσεις", "Dimensions")}</dt>
                                <dd className="font-medium">{selectedItem.dimensions}</dd>
                              </div>
                            )}
                            {selectedItem.weight && (
                              <div>
                                <dt className="product-accordion-label">{t("Βάρος", "Weight")}</dt>
                                <dd className="font-medium">{selectedItem.weight}</dd>
                              </div>
                            )}
                          </dl>
                        )}
                      </div>
                    </details>
                  )}

                  <details className="product-accordion" data-accordion="care">
                    <summary className="product-accordion-summary">{t("Φροντίδα", "Care")}</summary>
                    <p className="product-accordion-body text-xs sm:text-sm text-stone-600 leading-relaxed">
                      {t(PRODUCT_CARE_EL, PRODUCT_CARE_EN)}
                    </p>
                  </details>

                  <details className="product-accordion" data-accordion="shipping">
                    <summary className="product-accordion-summary">{t("Αποστολές και επιστροφές", "Shipping and returns")}</summary>
                    <div className="product-accordion-body text-xs sm:text-sm text-stone-600 leading-relaxed">
                      <p>{t("Η παράδοση γίνεται μόνο σε θυρίδα BOX NOW ή ACS Smart Locker, την οποία επιλέγεις στο ταμείο. Τα μεταφορικά προστίθενται στο ταμείο.", "Delivery is to a BOX NOW or ACS Smart Locker only, which you select at checkout. Shipping is added at checkout.")}</p>
                      <button type="button" onClick={onOpenReturns} className="product-accordion-link mt-2 inline-flex min-h-11 items-center text-sm font-medium text-stone-800 underline underline-offset-4">
                        {t('Δείτε την πολιτική αποστολών και επιστροφών', 'Read the shipping and returns policy')}
                      </button>
                    </div>
                  </details>
                </div>
              </div>

              <div className="mt-4 space-y-2.5">
                {/* Vinted and External Purchase Links */}
                {!isSoldItem(selectedItem) && (selectedItem.purchaseLinks || []).map((link, idx) => {
                  const href = publicMarketplaceLink(link.url, locale, window.location.origin);
                  return href && (
                  <a
                    key={idx}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="product-external-link w-full py-3 rounded-xl bg-white hover:bg-stone-100 border border-stone-300 text-stone-900 font-medium text-xs flex items-center justify-center gap-2 transition" data-external-purchase="true"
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
                      className="product-external-link w-full py-3 rounded-xl border border-stone-200 text-stone-800 font-medium text-xs flex items-center justify-center gap-2" data-external-purchase="true">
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

      {/* Official Customer Reviews & Social Proof */}
      <DeferredVintedReviewsSection
        theme={shopSettings.visualTheme}
      />
    </SectionShell>
  );
};
