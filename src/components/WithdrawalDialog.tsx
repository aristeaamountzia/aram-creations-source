import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { useDialogKeyboard } from '../lib/use-dialog-keyboard';
import { usePublicLanguage } from '../lib/use-public-language';

export function WithdrawalDialog({ onClose }: { onClose: () => void }) {
  const { locale, t } = usePublicLanguage();
  const [details, setDetails] = useState({ name: '', orderReference: '', email: '' });
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [step, setStep] = useState<'details' | 'confirm' | 'done'>('details');
  const [receivedAt, setReceivedAt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const dismiss = () => { if (!busy) onClose(); };
  const dialog = useDialogKeyboard(true, dismiss);
  const title = t('Υπαναχώρηση από τη σύμβαση', 'Withdraw from contract');
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    if (step === 'details') {
      setStep('confirm');
      requestAnimationFrame(() => dialog.current?.focus());
      return;
    }
    setBusy(true);
    setError(false);
    try {
      const response = await fetch('/api/withdrawals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...details, requestId, locale }),
        signal: AbortSignal.timeout(20000),
      });
      const receipt = await response.json();
      if (!response.ok || receipt.ok !== true || receipt.requestId !== requestId || !Number.isFinite(Date.parse(receipt.receivedAt))) {
        throw new Error('Invalid receipt');
      }
      setReceivedAt(receipt.receivedAt);
      setStep('done');
      requestAnimationFrame(() => dialog.current?.focus());
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const downloadReceipt = () => {
    const content = [
      'Aram Creations', title,
      t('Δηλώνω ότι υπαναχωρώ από τη σύμβαση για την παρακάτω παραγγελία.', 'I hereby withdraw from the contract for the order identified below.'),
      details.name, details.orderReference, details.email,
      t('Κωδικός δήλωσης', 'Withdrawal reference') + ' ' + requestId,
      t('Παραλήφθηκε', 'Received at') + ' ' + receivedAt,
    ].join('\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'aram-withdrawal-' + requestId + '.txt';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const fieldClass = 'mt-1 block min-h-11 w-full rounded-lg border border-stone-400 bg-white p-2.5 text-stone-900';
  const actionClass = 'inline-flex min-h-11 items-center justify-center rounded-lg bg-stone-900 px-4 py-2.5 font-semibold text-white disabled:opacity-60';
  return (
    <div className="fixed inset-0 z-[160] grid place-items-center overflow-y-auto bg-black/55 p-3 sm:p-6">
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="withdrawal-title" tabIndex={-1}
        className="relative my-auto max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 text-sm text-stone-900 shadow-xl sm:p-7">
        <button type="button" className="absolute right-3 top-3 grid min-h-11 min-w-11 place-items-center rounded-lg p-2 hover:bg-stone-100"
          aria-label={t('Κλείσιμο', 'Close')} onClick={dismiss} disabled={busy}><X size={20} /></button>
        <h2 id="withdrawal-title" className="mb-4 pr-9 text-xl font-semibold">{title}</h2>
        {step === 'done' ? (
          <section className="space-y-3">
            <p role="status">{t('Παραλάβαμε τη δήλωση υπαναχώρησης.', 'We received your withdrawal declaration.')}</p>
            <p><time dateTime={receivedAt}>{new Date(receivedAt).toLocaleString(locale === 'el' ? 'el-GR' : 'en-GB')}</time></p>
            <p className="break-all">{requestId}</p>
            <button type="button" onClick={downloadReceipt} className={actionClass}>{t('Λήψη αποδεικτικού', 'Download confirmation')}</button>
          </section>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <p>{step === 'details' ? t('Βήμα 1 από 2 · Στοιχεία της σύμβασης', 'Step 1 of 2 · Identify the contract')
              : t('Βήμα 2 από 2 · Έλεγχος και επιβεβαίωση', 'Step 2 of 2 · Review and confirm')}</p>
            {step === 'details' ? <>
              <label className="block">{t('Ονοματεπώνυμο', 'Full name')}<input className={fieldClass} autoComplete="name" required maxLength={120}
                value={details.name} onChange={event => setDetails({ ...details, name: event.target.value })} /></label>
              <label className="block">{t('Αριθμός παραγγελίας ή στοιχεία που την προσδιορίζουν', 'Order number or details identifying the order')}
                <input className={fieldClass} required maxLength={250} value={details.orderReference}
                  onChange={event => setDetails({ ...details, orderReference: event.target.value })} /></label>
              <label className="block">{t('Email για το αποδεικτικό παραλαβής', 'Email for receipt of your declaration')}<input className={fieldClass}
                type="email" autoComplete="email" required maxLength={254} value={details.email}
                onChange={event => setDetails({ ...details, email: event.target.value })} /></label>
            </> : <>
              <p>{t('Δηλώνω ότι υπαναχωρώ από τη σύμβαση για την παρακάτω παραγγελία.', 'I hereby withdraw from the contract for the order identified below.')}</p>
              <ul className="space-y-1 break-words rounded-lg bg-stone-100 p-3"><li>{details.name}</li><li>{details.orderReference}</li><li>{details.email}</li></ul>
            </>}
            {error && <p role="alert" className="text-red-800">{t('Δεν μπορέσαμε να επιβεβαιώσουμε την παραλαβή. Δοκίμασε ξανά ή στείλε τη δήλωση στο aristeaamnta@gmail.com.', 'We could not confirm receipt. Try again or send the declaration to aristeaamnta@gmail.com.')}</p>}
            <div className="flex flex-wrap items-center gap-3">
              {step === 'confirm' && <button type="button" disabled={busy} className="min-h-11 rounded-lg border border-stone-400 px-4 py-2.5"
                onClick={() => { setStep('details'); if (error) setRequestId(crypto.randomUUID()); setError(false); }}>{t('Επεξεργασία', 'Edit')}</button>}
              <button type="submit" className={actionClass} disabled={busy}>
                {busy ? t('Αποστολή…', 'Sending…') : step === 'details' ? t('Έλεγχος στοιχείων', 'Review details') : t('Επιβεβαίωση υπαναχώρησης', 'Confirm withdrawal')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
