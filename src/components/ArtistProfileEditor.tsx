import { useEffect, useRef, useState } from 'react';
import { auth } from '../firebase-auth';
import { readProfile, type Profile } from './artist-profile-api';

export function ArtistProfileEditor() {
  const [profile, setProfile] = useState<Profile>({ biography: '', cvName: '', hasCv: false });
  const [loaded, setLoaded] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [remove, setRemove] = useState(false);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const load = async () => {
    setLoading(true); setError('');
    try { setProfile(await readProfile()); setLoaded(true); } catch (error: any) { setError(error.message); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const save = async () => {
    setBusy(true); setError(''); setMessage('');
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Συνδέσου ως διαχειριστής.');
      const form = new FormData(); form.set('biography', profile.biography); form.set('biographyEn', profile.biographyEn || ''); form.set('removeCv', String(remove)); if (file) form.set('cv', file);
      const response = await fetch('/api/artist-profile', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: form, signal: AbortSignal.timeout(45000) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Δεν αποθηκεύτηκε η παρουσίαση.');
      setProfile(data); setFile(null); setRemove(false); if (input.current) input.current.value = ''; setMessage('Η παρουσίαση αποθηκεύτηκε και είναι διαθέσιμη στο About me.');
    } catch (error: any) { setError(error.message); } finally { setBusy(false); }
  };
  return <section className="rounded-xl border border-stone-200 bg-white p-5 space-y-4">
    <h3 className="font-bold text-sm">About me · Παρουσίαση & Βιογραφικό</h3>
    <p className="text-xs text-stone-600">Εμφανίζεται από τον διακριτικό σύνδεσμο στο υποσέλιδο Shop και Portfolio. Η παρουσίαση αποθηκεύεται ξεχωριστά με το παρακάτω κουμπί.</p>
    {loading ? <p role="status" className="text-xs">Φόρτωση…</p> : <>
      <label className="block text-xs space-y-2"><span>Κείμενο παρουσίασης</span><textarea disabled={busy || !loaded} value={profile.biography} maxLength={12000} rows={6} onChange={event => setProfile({ ...profile, biography: event.target.value })} className="w-full border rounded-lg p-3" /></label>
      <label className="block text-xs space-y-2"><span>Κείμενο παρουσίασης στα αγγλικά</span><textarea disabled={busy || !loaded} value={profile.biographyEn || ''} maxLength={12000} rows={6} onChange={event => setProfile({ ...profile, biographyEn: event.target.value })} className="w-full border rounded-lg p-3" /></label>
      <label className="block text-xs space-y-2"><span>Βιογραφικό PDF (έως 3 MB, δημοσίως διαθέσιμο)</span><input ref={input} type="file" accept="application/pdf,.pdf" disabled={busy} onChange={event => { const next = event.target.files?.[0]; setMessage(''); if (next && next.size > 3 * 1024 * 1024) { setError('Το PDF πρέπει να είναι έως 3 MB.'); event.target.value = ''; setFile(null); return; } setError(''); setFile(next || null); setRemove(false); }} className="block w-full" /></label>
      {profile.hasCv && <div className="text-xs space-y-2"><a href="/api/artist-profile?cv=1" target="_blank" rel="noopener noreferrer" className="underline">Τρέχον βιογραφικό: {profile.cvName}</a><label className="flex gap-2 items-center"><input type="checkbox" disabled={busy || Boolean(file)} checked={remove} onChange={event => setRemove(event.target.checked)} />Αφαίρεση δημοσιευμένου βιογραφικού</label></div>}
      <p className="text-xs">Linktree: <a href="https://linktr.ee/aristeaamnt" target="_blank" rel="noopener noreferrer" className="underline">https://linktr.ee/aristeaamnt</a></p>
      <button type="button" disabled={busy || !loaded} onClick={save} className="rounded-lg px-4 py-2 bg-stone-900 text-white text-xs font-bold disabled:opacity-50">{busy ? 'Αποθήκευση…' : 'Αποθήκευση παρουσίασης'}</button>
    </>}
    {error && <div role="alert" className="text-xs text-rose-700">{error}<button type="button" onClick={load} className="underline ml-2">Επανάληψη φόρτωσης</button></div>}
    {message && <p role="status" className="text-xs text-emerald-800">{message}</p>}
  </section>;
}
