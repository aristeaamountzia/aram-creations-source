import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';

const CARDS_PER_BATCH = 16;

interface ShopCatalogGridProps<Item> {
  items: readonly Item[];
  density: string;
  showAll: boolean;
  loadMoreLabel: string;
  children: (item: Item) => ReactNode;
}

/** Keep the full sorted list in the Shop, but mount only cards close to the user's scroll position. */
export function ShopCatalogGrid<Item>({ items, density, showAll, loadMoreLabel, children }: ShopCatalogGridProps<Item>) {
  const [limit, setLimit] = useState(CARDS_PER_BATCH);
  const grid = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const focusIndex = useRef<number | null>(null);
  const hasMore = !showAll && items.length > limit;

  useEffect(() => {
    const button = more.current;
    if (!button || !hasMore || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      setLimit(current => current + CARDS_PER_BATCH);
    }, { rootMargin: '0px 0px 550px 0px' });
    observer.observe(button);
    return () => observer.disconnect();
  }, [hasMore, limit]);

  const loadNextBatch = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.detail === 0) focusIndex.current = limit;
    setLimit(current => current + CARDS_PER_BATCH);
  };

  useLayoutEffect(() => {
    if (focusIndex.current === null) return;
    const firstNewCard = grid.current?.children[focusIndex.current];
    focusIndex.current = null;
    const link = firstNewCard?.querySelector<HTMLElement>('h3 button, h3 a');
    (link || grid.current)?.focus();
  }, [limit]);

  return (
    <>
      <div ref={grid} tabIndex={-1} className="studio-product-grid shop-catalog-grid catalog-grid grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-4" data-density={density} data-batch-size={CARDS_PER_BATCH}>
        {(showAll ? items : items.slice(0, limit)).map(children)}
      </div>
      {hasMore && (
        <div className="catalog-grid-load-more flex justify-center py-6">
          <button ref={more} type="button" className="studio-primary catalog-grid-load-more-button min-h-11" onClick={loadNextBatch}>{loadMoreLabel}</button>
        </div>
      )}
    </>
  );
}
