import { usePublicLanguage } from '../../lib/use-public-language';

interface CollectionCircle {
  id: string;
  label: string;
  image: string;
}

interface CollectionCirclesProps {
  id: string;
  items: CollectionCircle[];
  selected: string;
  onSelect: (id: string) => void;
  catalogId: string;
}

export function CollectionCircles({ id, items, selected, onSelect, catalogId }: CollectionCirclesProps) {
  const { t } = usePublicLanguage();
  if (!items.length) return null;
  return (
    <section id={id} className="collection-circles" aria-labelledby={`${id}-heading`}>
      <div className="collection-circles-inner">
        <h2 id={`${id}-heading`}>{t('Συλλογές', 'Collections')}</h2>
        <div className="collection-circles-grid">
          {items.map(item => (
            <button type="button" className="collection-circle" key={item.id}
              aria-pressed={selected === item.id}
              onClick={event => {
                const moveFocus = event.detail === 0;
                onSelect(item.id);
                requestAnimationFrame(() => {
                  const catalog = document.getElementById(catalogId);
                  catalog?.scrollIntoView({ block: 'start', behavior: 'instant' });
                  if (moveFocus) catalog?.focus({ preventScroll: true });
                });
              }}>
              <span className="collection-circle-photo"><img src={item.image} alt="" decoding="async" referrerPolicy="no-referrer" /></span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
