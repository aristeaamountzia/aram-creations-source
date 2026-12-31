import { useEffect, useId, useState, type ReactNode } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { CatalogControlsProps } from '../CatalogControls';
import { usePublicLanguage } from '../../lib/use-public-language';
import { useDialogKeyboard } from '../../lib/use-dialog-keyboard';

type FilterBarProps = Pick<CatalogControlsProps,
  'label' | 'search' | 'onSearch' | 'placeholder' | 'categories' | 'selectedCategory' | 'onCategory' | 'actions' | 'children'> & {
  activeFilterCount?: number;
  sortControl?: ReactNode;
  onClear?: () => void;
};

export function FilterBar({
  label, search, onSearch, placeholder, categories, selectedCategory, onCategory, actions, children, activeFilterCount = 0, sortControl, onClear,
}: FilterBarProps) {
  const { t } = usePublicLanguage();
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const dialogRef = useDialogKeyboard(expanded, () => setExpanded(false));
  useEffect(() => {
    if (!expanded) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [expanded]);
  const categoryLabel = categories.find(category => category.id === selectedCategory)?.label;
  const hasCategory = selectedCategory !== categories[0]?.id;

  return (
    <section aria-label={label} className="public-filters">
      <div className="public-filter-toolbar">
        <div className="catalog-search">
          <Search aria-hidden="true" />
          <input type="search" aria-label={placeholder} placeholder={t('Αναζήτηση', 'Search')} value={search}
            onChange={event => onSearch(event.target.value)} />
          {search && <button type="button" aria-label={t('Καθαρισμός αναζήτησης', 'Clear search')}
            onClick={() => onSearch('')}><X aria-hidden="true" /></button>}
        </div>
        <button type="button" className="public-filter-toggle" aria-expanded={expanded} aria-controls={id}
          onClick={() => setExpanded(value => !value)}>
          <SlidersHorizontal size={16} aria-hidden="true" />
          {t('Φίλτρα', 'Filters')}
          {activeFilterCount + Number(hasCategory) > 0 && ` (${activeFilterCount + Number(hasCategory)})`}
        </button>
        {sortControl && <div className="public-filter-sort">{sortControl}</div>}
      </div>
      {categories.length > 1 && <div className="public-filter-category-row" role="group" aria-label={t('Κατηγορίες', 'Categories')}>
        {categories.map(category => <button key={category.id} type="button" aria-pressed={selectedCategory === category.id}
          onClick={() => onCategory(category.id)}>{category.label}</button>)}
      </div>}
      {expanded && <div className="public-filter-backdrop" onClick={() => setExpanded(false)}>
        <div id={id} ref={dialogRef} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}
          className="public-filter-fields" onClick={event => event.stopPropagation()}>
          <div className="public-filter-panel-heading">
            <h2>{t('Φίλτρα', 'Filters')}</h2>
            <div className="public-filter-heading-actions">
              {onClear && <button type="button" className="public-filter-clear" onClick={onClear}>{t('Καθαρισμός', 'Clear')}</button>}
              <button type="button" onClick={() => setExpanded(false)} aria-label={t('Κλείσιμο φίλτρων', 'Close filters')}>
                <X size={20} aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="public-filter-panel-content">
            {categories.length > 0 && <details className="public-filter-group" open>
              <summary>{t('Κατηγορία', 'Category')}</summary>
              <fieldset className="public-filter-categories">
                <legend className="sr-only">{t('Κατηγορία', 'Category')}</legend>
                {categories.map(category => <label key={category.id}>
                  <input type="radio" name={id} checked={selectedCategory === category.id}
                    onChange={() => onCategory(category.id)} />
                  <span>{category.label}{category.count === undefined ? '' : ` (${category.count})`}</span>
                </label>)}
              </fieldset>
            </details>}
            {actions && <details className="public-filter-group" open>
              <summary>{t('Περισσότερα φίλτρα', 'More filters')}</summary>
              <div className="public-filter-actions catalog-filter-actions">{actions}</div>
            </details>}
          </div>
          <button type="button" className="public-filter-done" onClick={() => setExpanded(false)}>
            {t('Προβολή αποτελεσμάτων', 'View results')}
          </button>
        </div>
      </div>}
      {!expanded && hasCategory && categoryLabel && <p className="public-filter-selection">{categoryLabel}</p>}
      {children}
    </section>
  );
}
