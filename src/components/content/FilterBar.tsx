import { useId, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { CatalogControlsProps } from '../CatalogControls';
import { usePublicLanguage } from '../../lib/use-public-language';

type FilterBarProps = Pick<CatalogControlsProps,
  'label' | 'search' | 'onSearch' | 'placeholder' | 'categories' | 'selectedCategory' | 'onCategory' | 'actions' | 'children'> & {
  activeFilters?: boolean;
};

export function FilterBar({
  label, search, onSearch, placeholder, categories, selectedCategory, onCategory, actions, children, activeFilters,
}: FilterBarProps) {
  const { t } = usePublicLanguage();
  const id = useId();
  const [expanded, setExpanded] = useState(false);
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
          {(hasCategory || activeFilters) && <span className="sr-only">{t(' ενεργά', ' active')}</span>}
          {(hasCategory || activeFilters) && <span className="public-filter-indicator" aria-hidden="true" />}
        </button>
      </div>
      <div id={id} className="public-filter-fields" hidden={!expanded}>
        {categories.length > 0 && (
          <label className="public-filter-category catalog-sort">
            <span>{t('Κατηγορία', 'Category')}</span>
            <select value={selectedCategory} onChange={event => onCategory(event.target.value)}>
              {categories.map(category => <option key={category.id} value={category.id}>
                {category.label}{category.count === undefined ? '' : ` (${category.count})`}
              </option>)}
            </select>
          </label>
        )}
        <div className="public-filter-actions catalog-filter-actions">{actions}</div>
      </div>
      {!expanded && hasCategory && categoryLabel && <p className="public-filter-selection">{categoryLabel}</p>}
      {children}
    </section>
  );
}
