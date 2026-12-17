import { usePublicLanguage } from "../lib/use-public-language";
import React from 'react';
import { Search, X } from 'lucide-react';

export interface CatalogControlsProps {
  label: string;
  search: string;
  onSearch: (value: string) => void;
  placeholder: string;
  categories: { id: string; label: string; count?: number }[];
  selectedCategory: string;
  onCategory: (id: string) => void;
  actions: React.ReactNode;
  children?: React.ReactNode;
  accent?: string;
  compactCategories?: boolean;
  hideSearch?: boolean;
}

/** The same layout and controls serve both public catalogs and their editors. */
export function CatalogControls({ label, search, onSearch, placeholder, categories, selectedCategory, onCategory, actions, children, accent, compactCategories, hideSearch }: CatalogControlsProps) {
  const { t } = usePublicLanguage();
  return <section aria-label={label} className="catalog-controls" style={accent ? { '--ui-accent': accent } as React.CSSProperties : undefined}>
    {categories.length > 0 && (
      <div className="relative min-w-0">
        {compactCategories && (
          <select className="catalog-category-select sm:hidden" aria-label={t("Κατηγορία", "Category")} value={selectedCategory} onChange={event => onCategory(event.target.value)}>
            {categories.map(category => <option key={category.id} value={category.id}>{category.label}{category.count !== undefined ? ` (${category.count})` : ''}</option>)}
          </select>
        )}
        <nav aria-label={t(`${label} — κατηγορίες`, `${label} categories`)} className={`catalog-categories horizontal-scrollbar${compactCategories ? ' catalog-categories--compact' : ''}`}>
          {categories.map(category => (
            <button
              key={category.id}
              type="button"
              aria-pressed={selectedCategory === category.id}
              onClick={() => onCategory(category.id)}
              className="transition active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-stone-800 focus-visible:outline-none"
            >
              {category.label}
              {category.count !== undefined && <span className="catalog-count">{category.count}</span>}
            </button>
          ))}
        </nav>
        {!compactCategories && <div aria-hidden="true" className="pointer-events-none absolute right-0 top-0 bottom-4 w-6 bg-gradient-to-l from-white/90 to-transparent sm:hidden" />}
      </div>
    )}
    <div className="catalog-filter-panel">
      {!hideSearch && <div className="catalog-search">
        <Search aria-hidden="true" />
        <input role="searchbox" aria-label={placeholder} type="text" value={search} onChange={event => onSearch(event.target.value)} placeholder={placeholder} />
        {search && <button type="button" aria-label={t("Καθαρισμός αναζήτησης", "Clear search")} onClick={() => onSearch('')}><X aria-hidden="true" /></button>}
      </div>}
      <div className="catalog-filter-actions">{actions}</div>
    </div>
    {children}
  </section>;
}
