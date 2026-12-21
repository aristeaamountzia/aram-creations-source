import { ImageOff } from 'lucide-react';
import { usePublicLanguage } from '../../lib/use-public-language';

export function CatalogPhotoPlaceholder() {
  const { t } = usePublicLanguage();
  return <div className="catalog-photo-placeholder">
    <ImageOff size={20} aria-hidden="true" />
    {t('Δεν υπάρχει φωτογραφία', 'No photo available')}
  </div>;
}
