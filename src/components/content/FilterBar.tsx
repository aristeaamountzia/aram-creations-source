import {
  Children, Fragment, isValidElement, useEffect, useId, useState,
  type ReactElement, type ReactNode,
} from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { CatalogControlsProps } from '../CatalogControls';
import { usePublicLanguage } from '../../lib/use-public-language';
import { useDialogKeyboard } from '../../lib/use-dialog-keyboard';

export interface PublicFilterGroup {
  id: string;
  label: string;
  content: ReactNode;
  defaultOpen?: boolean;
}

type FilterBarProps = Pick<CatalogControlsProps,
  'label' | 'search' | 'onSearch' | 'placeholder' | 'categories' | 'selectedCategory' | 'onCategory' | 'actions' | 'children'> & {
  activeFilterCount?: number;
  sortControl?: ReactNode;
  /** Grid/list view switch, rendered inside the toolbar beside sort. */
  layoutControl?: ReactNode;
  /**
   * Separated, collapsible filter groups (availability, collection, colour,
   * price…). When omitted, the legacy `actions` node is split into one group
   * per top-level control so filters never collapse into a single
   * "More filters" bucket.
   */
  filterGroups?: readonly PublicFilterGroup[];
  onClear?: () => void;
  /** Viewport width from which the panel is a static left column. */
  desktopBreakpoint?: number;
};

function nodeText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join('');
  if (isValidElement(node)) return nodeText((node.props as { children?: ReactNode }).children);
  return '';
}

/** Flatten a fragment of controls into its top-level elements. */
function topLevelControls(actions: ReactNode): ReactElement[] {
  if (isValidElement(actions) && actions.type === Fragment) {
    return Children.toArray((actions.props as { children?: ReactNode }).children)
      .filter(isValidElement) as ReactElement[];
  }
  return isValidElement(actions) ? [actions] : [];
}

/**
 * Derive a group label from a control's own existing label: a fieldset
 * legend, or the label text beside its input/select. Trailing counts are
 * stripped so the summary never repeats a counter.
 */
function controlLabel(element: ReactElement): string {
  const children = Children.toArray((element.props as { children?: ReactNode }).children);
  const legend = children.find(child => isValidElement(child) && child.type === 'legend');
  const labelled = legend ?? children.find(child => isValidElement(child) && child.type === 'span');
  const text = nodeText(labelled ?? children.filter(child => typeof child === 'string'))
    .replace(/\s+/g, ' ')
    .trim();
  return text;
}

const PRICE_BOUND = /^(από|έως|from|up to)(?=\s|\(|$)/i;

/** Split legacy actions into separated groups, merging min/max into Price. */
function groupsFromActions(actions: ReactNode, priceLabel: string, fallbackLabel: string): PublicFilterGroup[] {
  const groups: PublicFilterGroup[] = [];
  for (const [index, element] of topLevelControls(actions).entries()) {
    const label = controlLabel(element);
    if (PRICE_BOUND.test(label)) {
      const price = groups.find(group => group.id === 'price');
      if (price) {
        price.content = <>{price.content}{element}</>;
        continue;
      }
      groups.push({ id: 'price', label: priceLabel, content: element });
      continue;
    }
    groups.push({ id: `filter-${index}`, label: label || fallbackLabel, content: element });
  }
  return groups;
}

/**
 * Public catalog filters. One panel serves both layouts: a static left
 * column on desktop and a modal drawer/sheet on mobile (the coordinator's
 * CSS positions `.public-filter-panel`; `data-layout="sidebar-drawer"`).
 * Categories exist exactly once, inside the panel — there is no separate
 * category row duplicating them. The toolbar holds search, the filter
 * toggle with its active count, sort and the grid/list switch.
 */
export function FilterBar({
  label, search, onSearch, placeholder, categories, selectedCategory, onCategory,
  actions, children, activeFilterCount = 0, sortControl, layoutControl, filterGroups,
  onClear, desktopBreakpoint = 1024,
}: FilterBarProps) {
  const { t } = usePublicLanguage();
  const id = useId();
  const headingId = useId();
  const [expanded, setExpanded] = useState(false);
  const desktopQuery = `(min-width: ${desktopBreakpoint}px)`;
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(desktopQuery).matches,
  );
  const drawerOpen = expanded && !isDesktop;
  const panelVisible = isDesktop || expanded;
  const dialogRef = useDialogKeyboard(drawerOpen, () => setExpanded(false));

  useEffect(() => {
    const query = window.matchMedia(desktopQuery);
    const update = () => setIsDesktop(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, [desktopQuery]);

  useEffect(() => {
    if (!drawerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [drawerOpen]);

  const hasCategory = categories.length > 0 && selectedCategory !== categories[0]?.id;
  const totalActive = activeFilterCount + Number(hasCategory);
  const groups = (filterGroups?.length
    ? [...filterGroups]
    : groupsFromActions(actions, t('Τιμή', 'Price'), t('Φίλτρα', 'Filters')))
    .filter(group => group.content !== null && group.content !== undefined && group.content !== false);

  const panel = (
    <aside id={id} ref={drawerOpen ? dialogRef : undefined}
      role={drawerOpen ? 'dialog' : undefined}
      aria-modal={drawerOpen || undefined}
      aria-labelledby={headingId}
      tabIndex={drawerOpen ? -1 : undefined}
      hidden={!panelVisible}
      data-state={drawerOpen ? 'drawer-open' : isDesktop ? 'sidebar' : 'drawer-closed'}
      className="public-filter-panel public-filter-fields"
      onClick={event => event.stopPropagation()}>
      <div className="public-filter-panel-heading">
        <h2 id={headingId}>{t('Φίλτρα', 'Filters')}</h2>
        <div className="public-filter-heading-actions">
          {onClear && (
            <button type="button" className="public-filter-clear" onClick={onClear}>
              {t('Καθαρισμός', 'Clear')}
            </button>
          )}
          {!isDesktop && (
            <button type="button" className="public-filter-close" onClick={() => setExpanded(false)}
              aria-label={t('Κλείσιμο φίλτρων', 'Close filters')}>
              <X size={20} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <div className="public-filter-panel-content">
        {categories.length > 0 && (
          <details key={`category-${isDesktop}`} className="public-filter-group public-filter-group--category" open>
            <summary>{t('Κατηγορία', 'Category')}</summary>
            <fieldset className="public-filter-categories">
              <legend className="sr-only">{t('Κατηγορία', 'Category')}</legend>
              {categories.map(category => (
                <label key={category.id} className="public-filter-category-option"
                  data-selected={selectedCategory === category.id || undefined}>
                  <input type="radio" name={`${id}-category`} checked={selectedCategory === category.id}
                    onChange={() => onCategory(category.id)} />
                  <span>{category.label}</span>
                </label>
              ))}
            </fieldset>
          </details>
        )}
        {groups.map(group => (
          <details key={`${group.id}-${isDesktop}`}
            className={`public-filter-group public-filter-group--${group.id}${filterGroups?.length ? '' : ' public-filter-group--auto'}`}
            data-filter-group={group.id}
            open={isDesktop || group.defaultOpen}>
            <summary>{group.label}</summary>
            <div className="public-filter-group-content public-filter-actions catalog-filter-actions">
              {group.content}
            </div>
          </details>
        ))}
      </div>
      {!isDesktop && (
        <button type="button" className="public-filter-done" onClick={() => setExpanded(false)}>
          {t('Προβολή αποτελεσμάτων', 'View results')}
        </button>
      )}
    </aside>
  );

  return (
    <section aria-label={label} className="public-filters" data-layout="sidebar-drawer"
      data-active-filter-count={totalActive}>
      <div className="public-filter-toolbar">
        <div className="catalog-search public-filter-search">
          <Search aria-hidden="true" />
          <input type="search" aria-label={placeholder} placeholder={t('Αναζήτηση', 'Search')} value={search}
            onChange={event => onSearch(event.target.value)} />
          {search && (
            <button type="button" className="public-filter-search-clear"
              aria-label={t('Καθαρισμός αναζήτησης', 'Clear search')}
              onClick={() => onSearch('')}><X aria-hidden="true" /></button>
          )}
        </div>
        <button type="button" className="public-filter-toggle" aria-expanded={panelVisible} aria-controls={id}
          data-active-count={totalActive}
          onClick={() => setExpanded(value => !value)}>
          <SlidersHorizontal size={18} aria-hidden="true" />
          {t('Φίλτρα', 'Filters')}
          {totalActive > 0 && <span className="public-filter-count">({totalActive})</span>}
        </button>
        {sortControl && <div className="public-filter-sort">{sortControl}</div>}
        {layoutControl && (
          <div className="public-filter-layout" role="group" aria-label={t('Προβολή', 'Layout')}>
            {layoutControl}
          </div>
        )}
      </div>
      {drawerOpen
        ? <div className="public-filter-backdrop" onClick={() => setExpanded(false)}>{panel}</div>
        : panel}
      {children && <div className="public-filter-note">{children}</div>}
    </section>
  );
}
