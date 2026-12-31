import React, { useEffect, useRef, useState } from 'react';
import { Grid2x2, DoorClosed, MapPin } from 'lucide-react';
import { boxNowSelection, lockerLabel, type Locker } from '../lib/locker';
import { usePublicLanguage } from '../lib/use-public-language';

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/ς/g,'σ');
const pickupAddress = (row: Locker) => `${row.address}, ${row.city} ${row.postalCode}`;
const button = 'locker-picker-button min-h-11 rounded-xl border border-stone-400 px-4 py-2 text-sm font-semibold';

export function LockerPicker({ method, value, onChange, errorId }: { method: string; value: Locker | null; onChange: (row: Locker) => void; errorId?: string }) {
  const { locale, t } = usePublicLanguage();
  const box = method === 'boxnow';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<Locker[]>([]);
  const [failed, setFailed] = useState(false);
  const mapDialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const select = (row: Locker) => { onChange(row); setOpen(false); trigger.current?.focus(); };
  useEffect(() => {
    if (!open || !box) return;
    mapDialog.current?.showModal();
    const receive = (e: MessageEvent) => {
      if (e.origin !== 'https://map.boxnow.gr' || e.source !== frame.current?.contentWindow) return;
      const row = boxNowSelection(e.data);
      if (row) select(row);
      else if (e.data?.boxnowClose === 'yes') setOpen(false);
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [open, box, onChange]);
  useEffect(() => {
    if (!open || box) return;
    let active = true;
    setFailed(false);
    import('../data/acs-lockers.json').then(m=>{if(active)setRows(m.default);}).catch(()=>{if(active)setFailed(true);});
    return () => {active=false;};
  }, [open,box]);
  const words = fold(query.trim()).replace(/(\d{3})\s+(\d{2})/g,'$1$2').split(/\s+/);
  const matches = rows.filter(row => words.every(w => fold(lockerLabel(row)).includes(w)));
  const carrier = box ? 'BOX NOW' : 'ACS Smart Locker';
  return <section className="locker-picker space-y-2" data-locker-method={box ? 'boxnow' : 'acs-locker'} aria-label={carrier}>
    <p className="locker-picker-heading flex items-center gap-2 text-sm font-semibold">
      {box ? <Grid2x2 aria-hidden="true" size={18} data-icon="boxnow-locker" /> : <DoorClosed aria-hidden="true" size={18} data-icon="acs-locker" />}
      <span>{carrier}</span>
    </p>
    {value && <div aria-live="polite" className="locker-selected flex items-start gap-2 rounded-xl border border-stone-300 bg-stone-50 p-3 text-sm">
      <MapPin aria-hidden="true" size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0">
        <p className="locker-selected-name font-semibold [overflow-wrap:anywhere]">{value.name}</p>
        <p className="locker-selected-address">{pickupAddress(value)}</p>
      </div>
    </div>}
    <button ref={trigger} type="button" aria-expanded={open} aria-describedby={errorId} className={button} onClick={()=>setOpen(!open)}>
      {value ? t('Αλλαγή θυρίδας','Change locker') : t('Επιλογή θυρίδας','Select locker')} {carrier}</button>
    {!value && !errorId && <p className="text-sm">{t('Επίλεξε θυρίδα για να συνεχίσεις στην πληρωμή.','Select a locker to continue to payment.')}</p>}
    {open && (box ? <dialog ref={mapDialog} role="dialog" aria-modal="true" aria-label="BOX NOW" onCancel={() => setOpen(false)}
      className="m-auto w-[min(100vw,75rem)] max-w-full rounded-xl border-0 bg-white p-2 backdrop:bg-black/50">
      <button className={button} type="button" onClick={() => setOpen(false)}>{t('Κλείσιμο χάρτη', 'Close map')}</button>
      <iframe ref={frame} title={t('Χάρτης θυρίδων BOX NOW','BOX NOW locker map')} className="w-full rounded-xl border"
      style={{height:'min(85dvh, 800px)'}} src={`https://map.boxnow.gr/popup.html?countryCode=gr&language=${locale==='en'?'en':'gr'}&autoselect=no&autoclose=yes`} /></dialog> :
      <div><label className="locker-search-label block text-sm">{t('Περιοχή, πόλη ή ΤΚ','Area, city or postal code')}<input autoFocus value={query} onChange={e=>setQuery(e.target.value)} className="locker-search-input checkout-field block w-full rounded-lg border p-2" /></label>
      <p role="status" className="text-xs">{failed ? t('Η λίστα δεν φορτώθηκε. Κλείσε και άνοιξε ξανά την επιλογή.','Could not load lockers. Close and reopen the selector.') : !rows.length ? t('Φόρτωση…','Loading…') : t(`Βρέθηκαν ${matches.length} θυρίδες.`,`${matches.length} lockers found.`)}</p>
      {matches.length>40 && <p className="text-xs">{t('Εμφανίζονται οι πρώτες 40. Περιόρισε την αναζήτηση.','Showing the first 40. Refine your search.')}</p>}
      <ul className="locker-options max-h-56 overflow-y-auto">{matches.slice(0,40).map(row=><li key={row.id}><button type="button" onClick={()=>select(row)} className="locker-option min-h-11 w-full border-b py-2 text-left text-sm"><span className="block font-semibold">{row.name}</span><span className="block">{pickupAddress(row)}</span></button></li>)}</ul></div>)}
  </section>;
}
