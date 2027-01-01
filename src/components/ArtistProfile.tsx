import { publicTextLanguage } from '../lib/public-copy';
import { usePublicLanguage } from "../lib/use-public-language";
import { useEffect, useRef, useState } from 'react';
import { X, ExternalLink, FileText } from 'lucide-react';
const linktree = 'https://linktr.ee/aristeaamnt';
import { readProfile, type Profile } from './artist-profile-api';

export function ArtistProfileDialog({ onClose }: { onClose: () => void }) {
  const { locale, t } = usePublicLanguage();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  const biography = profile && (locale === 'en'
    ? profile.biographyEn || (publicTextLanguage(profile.biography, locale) ? '' : profile.biography) || 'Aristea Amountzia is a multidisciplinary creator working in graphic design, photography, objects and handmade jewelry.'
    : profile.biography);
  useEffect(() => {
    const controller = new AbortController();
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    readProfile(controller.signal).then(setProfile).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'Tab') {
        const elements = panel.current?.querySelectorAll<HTMLElement>('button,a[href]');
        if (!elements?.length) return;
        const first = elements[0], last = elements[elements.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', key);
    return () => { controller.abort(); document.body.style.overflow = overflow; document.removeEventListener('keydown', key); previous?.focus(); };
  }, [onClose]);
  return <div className="fixed inset-0 z-[90] bg-stone-950/70 p-4 flex items-center justify-center" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="artist-profile-title" className="studio-dialog max-w-2xl w-full max-h-[85svh] overflow-y-auto border p-6 sm:p-10 bg-white text-stone-900 shadow-xl">
      <div className="flex justify-between items-start gap-4 border-b pb-5 mb-6"><div><p className="text-sm text-stone-600 mb-2">Aristea Amountzia</p><h2 id="artist-profile-title" className="studio-dialog-title">{t("Βιογραφικό", "About the creator")}</h2><p className="mt-2 text-sm text-stone-600">{t("Δημιουργός πολλαπλών μέσων — γραφιστική, φωτογραφία, κατασκευή αντικειμένων και χειροποίητα κοσμήματα", "Multidisciplinary creator — graphic design, photography, object making and handmade jewelry")}</p></div><button type="button" onClick={onClose} aria-label={t("Κλείσιμο παρουσίασης", "Close creator profile")} className="min-h-11 min-w-11 flex items-center justify-center"><X className="w-5 h-5" /></button></div>
      {!profile && !error && <p role="status" className="animate-pulse text-sm">{t("Φόρτωση παρουσίασης…", "Loading creator profile…")}</p>}
      {error && <p role="alert" className="text-sm text-amber-800">{t(error, 'The creator profile could not be loaded.')}</p>}
      {biography && <p lang={publicTextLanguage(biography, locale)} className="whitespace-pre-wrap leading-relaxed text-sm sm:text-base">{biography}</p>}
      <div className="mt-8 flex flex-wrap gap-5 border-t pt-5 text-sm">
        {profile?.hasCv && <a href="/api/artist-profile?cv=1" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4"><FileText className="w-4 h-4" />{t("Βιογραφικό (PDF)", "CV (PDF)")}</a>}
        <a href={linktree} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4">{t("Όλοι οι σύνδεσμοί μου", "All my links")}<ExternalLink className="w-4 h-4" /></a>
      </div>
    </div>
  </div>;
}
