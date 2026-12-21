import { ImageOff } from 'lucide-react';
import { usePublicLanguage } from '../../lib/use-public-language';

export function CatalogPhotoPlaceholder({ decorative = false }: { decorative?: boolean } = {}) {
  const { t } = usePublicLanguage();
  return <div className="catalog-photo-placeholder" aria-hidden={decorative || undefined}>
    <ImageOff size={20} aria-hidden="true" />
    {!decorative && t('Δεν υπάρχει φωτογραφία', 'No photo available')}
  </div>;
}
