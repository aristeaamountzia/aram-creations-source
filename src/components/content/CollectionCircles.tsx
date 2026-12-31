import { useEffect, useMemo, useRef } from 'react';
import { usePublicLanguage } from '../../lib/use-public-language';
import { CatalogPhoto, normalizeObjectPosition, type PhotoFocalPoint } from './CatalogPhoto';

/**
 * One real photo that may represent a collection circle. Candidates must come
 * from the collection's own existing catalog photos — never stock, generated
 * or another collection's imagery.
 */
export interface CollectionCircleCandidate {
  /** Stable id of the real item the photo belongs to, when known. */
  id?: string;
  image: string;
  focalPoint?: PhotoFocalPoint;
  objectPosition?: string;
  /** Explicitly curated as the representative photo for this collection. */
  curated?: boolean;
  /**
   * Existing real signal for ranking representatives (for example recorded
   * favourites/views). Only pass values that already exist in the data.
   */
  representativeScore?: number;
}

export interface CollectionCircle {
  id: string;
  label: string;
  /** Representative real photo, used when no candidates are supplied. */
  image?: string;
  focalPoint?: PhotoFocalPoint;
  objectPosition?: string;
  /** Marks this collection as one of the selected 3–4 circles. */
  selected?: boolean;
  candidates?: readonly CollectionCircleCandidate[];
}

interface CollectionCirclesProps {
  id: string;
  items: readonly CollectionCircle[];
  selected: string;
  onSelect: (id: string) => void;
  catalogId: string;
  /**
   * The explicitly selected circle ids, in display order. When supplied,
   * exactly these collections are shown (maximum four): a missing or
   * imageless selection is reported through onMissingSelected and is never
   * silently replaced by another collection.
   */
  selectedIds?: readonly string[];
  onMissingSelected?: (missingIds: string[]) => void;
}

export const MAX_COLLECTION_CIRCLES = 4;

/**
 * Deterministic representative choice from a collection's own real photos:
 * curated first, then the highest existing representative score, then a
 * stable id/image tie-break so the same data always picks the same photo —
 * instead of whichever product happened to be first in the catalog list.
 */
export function chooseRepresentativeImage(item: CollectionCircle): CollectionCircleCandidate | undefined {
  const candidates = (item.candidates ?? []).filter(candidate => candidate.image?.trim());
  if (candidates.length) {
    return [...candidates].sort((a, b) =>
      Number(b.curated ?? false) - Number(a.curated ?? false)
      || (b.representativeScore ?? 0) - (a.representativeScore ?? 0)
      || (a.id ?? a.image).localeCompare(b.id ?? b.image)
      || a.image.localeCompare(b.image))[0];
  }
  return item.image?.trim()
    ? { image: item.image, focalPoint: item.focalPoint, objectPosition: item.objectPosition }
    : undefined;
}

export interface SelectedCollectionCircles {
  circles: { item: CollectionCircle; representative: CollectionCircleCandidate }[];
  /** Selected ids with no matching collection or no real photo. */
  missingIds: string[];
}

/**
 * Resolve the circles to render. With selectedIds (or items flagged
 * `selected`) only those collections render, capped at four, with no silent
 * substitutes. Without either, the caller's list is taken as already curated
 * and is still de-duplicated and capped at four.
 */
export function selectCollectionCircles(
  items: readonly CollectionCircle[],
  selectedIds?: readonly string[],
): SelectedCollectionCircles {
  const byId = new Map(items.map(item => [item.id, item]));
  const flagged = items.filter(item => item.selected).map(item => item.id);
  const requested = selectedIds?.length ? [...selectedIds] : flagged.length ? flagged : items.map(item => item.id);
  const circles: SelectedCollectionCircles['circles'] = [];
  const missingIds: string[] = [];
  for (const id of [...new Set(requested)].slice(0, MAX_COLLECTION_CIRCLES)) {
    const item = byId.get(id);
    const representative = item && chooseRepresentativeImage(item);
    if (item && representative) circles.push({ item, representative });
    else if (selectedIds?.length || flagged.length) missingIds.push(id);
  }
  return { circles, missingIds };
}

export function CollectionCircles({ id, items, selected, onSelect, catalogId, selectedIds, onMissingSelected }: CollectionCirclesProps) {
  const { t } = usePublicLanguage();
  const { circles, missingIds } = useMemo(
    () => selectCollectionCircles(items, selectedIds),
    [items, selectedIds],
  );
  const reportedMissing = useRef('');
  useEffect(() => {
    const key = missingIds.join('\n');
    if (!missingIds.length || reportedMissing.current === key) return;
    reportedMissing.current = key;
    onMissingSelected?.(missingIds);
  }, [missingIds, onMissingSelected]);

  if (!circles.length) return null;
  const count = circles.length;
  return (
    <section id={id} className="collection-circles" aria-labelledby={`${id}-heading`}
      data-count={count} data-missing-count={missingIds.length || undefined}>
      <div className="collection-circles-inner">
        <h2 id={`${id}-heading`}>{t('Συλλογές', 'Collections')}</h2>
        {/* Balanced hooks: 4 circles form a 2×2 mobile grid, never 3+1. */}
        <div className={`collection-circles-grid collection-circles-grid--count-${count}${count === 4 ? ' collection-circles-grid--balanced' : ''}`}>
          {circles.map(({ item, representative }) => (
            <button type="button" className="collection-circle" key={item.id}
              aria-pressed={selected === item.id}
              data-selected={selected === item.id || undefined}
              onClick={event => {
                const moveFocus = event.detail === 0;
                onSelect(item.id);
                requestAnimationFrame(() => {
                  const catalog = document.getElementById(catalogId);
                  catalog?.scrollIntoView({ block: 'start', behavior: 'instant' });
                  if (moveFocus) catalog?.focus({ preventScroll: true });
                });
              }}>
              <span className="collection-circle-photo">
                <CatalogPhoto source={representative.image} alt="" decorativePlaceholder
                  className="collection-circle-image" fit="cover"
                  focalPoint={representative.focalPoint} objectPosition={representative.objectPosition}
                  data-representative-id={representative.id}
                  data-focal-point={normalizeObjectPosition(representative.objectPosition)
                    ?? normalizeObjectPosition(representative.focalPoint)} />
              </span>
              <span className="collection-circle-label">{item.label}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
