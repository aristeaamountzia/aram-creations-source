import { usePublicLanguage } from "../lib/use-public-language";
import React from 'react';
import { useDialogKeyboard } from '../lib/use-dialog-keyboard';
import { normalizeShippingSettings, type ShippingSettings } from '../lib/shipping';
import { X, ShieldCheck, FileText, RotateCcw, Truck } from 'lucide-react';

export type LegalPolicyType = 'terms' | 'privacy' | 'returns' | null;

interface LegalModalProps {
  type: LegalPolicyType;
  onClose: () => void;
  onSelectType?: (type: LegalPolicyType) => void;
  shippingSettings?: Partial<ShippingSettings>;
}

export const LegalModal: React.FC<LegalModalProps> = ({
  type,
  onClose,
  onSelectType,
  shippingSettings,
}) => {
  const { locale, t } = usePublicLanguage();
  const shipping = normalizeShippingSettings(shippingSettings);
  const formatPrice = (value: number) => new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'el-GR', { style: 'currency', currency: 'EUR' }).format(value);
  const dialog = useDialogKeyboard(Boolean(type), onClose);
  if (!type) return null;

  return (
    <div 
      role="dialog"
      aria-modal="true" ref={dialog} aria-labelledby="legal-title" tabIndex={-1}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="studio-dialog w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col max-h-[88vh] animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-stone-200 flex items-center justify-between bg-stone-50/70">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-stone-900 text-white flex items-center justify-center shrink-0">
              {type === 'terms' && <FileText className="w-4 h-4" />}
              {type === 'privacy' && <ShieldCheck className="w-4 h-4" />}
              {type === 'returns' && <RotateCcw className="w-4 h-4" />}
            </div>
            <div>
              <h3 id="legal-title" className="studio-dialog-title">
                {type === 'terms' && t("Όροι Χρήσης & Συναλλαγών", "Terms of Use and Sale")}
                {type === 'privacy' && t("Πολιτική Απορρήτου & Δεδομένων (GDPR)", "Privacy and Data Policy (GDPR)")}
                {type === 'returns' && t("Πολιτική Αποστολών & Επιστροφών", "Shipping and Returns Policy")}
              </h3>
              <p className="text-[11px] text-stone-500 font-sans">
                Aram Creations
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label={t("Κλείσιμο παραθύρου", "Close dialog")}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-900 hover:bg-stone-200/60 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation for quick switching */}
        {onSelectType && (
          <div className="policy-navigation grid grid-cols-3 sm:flex border-b border-stone-200 bg-white px-2 sm:px-6 gap-1 sm:gap-2 pt-2 text-xs font-medium">
            <button
              onClick={() => onSelectType('terms')}
              aria-pressed={type === 'terms'}
              className={`pb-2.5 px-2 border-b-2 transition flex items-center gap-1.5 ${
                type === 'terms'
                  ? 'border-stone-900 text-stone-900 font-bold'
                  : 'border-transparent text-stone-500 hover:text-stone-800'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{t("Όροι Χρήσης", "Terms of Use")}</span>
            </button>
            <button
              onClick={() => onSelectType('privacy')}
              aria-pressed={type === 'privacy'}
              className={`pb-2.5 px-2 border-b-2 transition flex items-center gap-1.5 ${
                type === 'privacy'
                  ? 'border-stone-900 text-stone-900 font-bold'
                  : 'border-transparent text-stone-500 hover:text-stone-800'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t("Πολιτική Απορρήτου", "Privacy Policy")}</span>
            </button>
            <button
              onClick={() => onSelectType('returns')}
              aria-pressed={type === 'returns'}
              className={`pb-2.5 px-2 border-b-2 transition flex items-center gap-1.5 ${
                type === 'returns'
                  ? 'border-stone-900 text-stone-900 font-bold'
                  : 'border-transparent text-stone-500 hover:text-stone-800'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t("Αποστολές & Επιστροφές", "Shipping and Returns")}</span>
            </button>
          </div>
        )}

        {/* Modal Scrollable Body */}
        <div key={type} className="p-5 sm:p-6 overflow-y-auto space-y-6 text-sm text-stone-700 leading-relaxed font-sans">
          
          {/* CONTENT: TERMS */}
          {type === 'terms' && (
            <div className="space-y-5">
              <section className="space-y-2">
                <h4 className="font-semibold text-stone-900">{t("Επικοινωνία με το κατάστημα", "Contact the shop")}</h4>
                <p>{t("Το Aram Creations διαθέτει χειροποίητα κοσμήματα. Για πληροφορίες πριν από την αγορά, παράπονα ή θέματα παραγγελίας, γράψτε μας στο email του καταστήματος.", "Aram Creations sells handmade jewelry. Email the shop with questions before you buy, complaints or queries about an order.")}</p>
                <a className="font-medium underline underline-offset-2" href="mailto:aristeaamnta@gmail.com">{t("aristeaamnta@gmail.com", "aristeaamnta@gmail.com")}</a>
              </section>

              <section className="space-y-2">
                <h4 className="font-bold text-stone-900 uppercase tracking-wider text-[11px]">{t("Χειροποίητος & Μοναδικός Χαρακτήρας Προϊόντων", "Handmade and one-of-a-kind products")}</h4>
                <p>{t("Οι δημιουργίες κατασκευάζονται στο χέρι με υλικά όπως αποξηραμένα άνθη, υγρό γυαλί / ρητίνη, πέρλες, χάντρες και μεταλλικά στοιχεία.", "The creations are handmade using materials such as dried flowers, clear resin, pearls, beads and metal findings.")}</p>
                <p className="bg-stone-50 p-3 rounded-xl border border-stone-200 text-stone-600">{t("Λόγω της φυσικής προέλευσης των υλικών και της χειροποίητης φύσης της διαδικασίας, κάθε κομμάτι είναι μοναδικό. Ενδέχεται να υφίστανται ανεπαίσθητες φυσικές διαφοροποιήσεις σε σχέση με τη φωτογραφία του καταλόγου, στοιχείο που υπογραμμίζει την αυθεντικότητά του.", "Natural materials and handcrafting make each piece unique. The piece you receive may differ slightly from its catalog photograph.")}</p>
              </section>

              <section className="space-y-2">
                <h4 className="font-bold text-stone-900 uppercase tracking-wider text-[11px]">{t("Πνευματική Ιδιοκτησία & Προστασία Σχεδίων", "Intellectual property and designs")}</h4>
                <p>{t("Όλα τα πρωτότυπα σχέδια κοσμημάτων, τα γλυπτά, οι φωτογραφίες, τα γραφικά, τα κείμενα και τα λογότυπα που εμφανίζονται στο Aram Creations αποτελούν πνευματική ιδιοκτησία της Aram Creations και προστατεύονται από τις ελληνικές και διεθνείς διατάξεις περί πνευματικής ιδιοκτησίας. Απαγορεύεται αυστηρά οποιαδήποτε αντιγραφή, αναπαραγωγή ή εμπορική χρήση χωρίς προηγούμενη έγγραφη άδεια.", "The original jewelry designs, sculptures, photographs, graphics, text, and logos shown on Aram Creations are the intellectual property of Aram Creations and are protected by Greek and international intellectual property law. Copying, reproduction, or commercial use requires prior written permission.")}</p>
              </section>

              <section className="space-y-2">
                <h4 className="font-semibold text-stone-900">{t("Τιμή και πληρωμή", "Price and payment")}</h4>
                <p>{t("Στο καλάθι εμφανίζονται η τιμή των προϊόντων, τα μεταφορικά και το τελικό ποσό σε ευρώ. Αφού ελέγξετε τα στοιχεία, συνεχίζετε στη σελίδα της Stripe. Εκεί εμφανίζονται οι διαθέσιμες μέθοδοι πληρωμής για τη συσκευή και τη συναλλαγή σας. Τα στοιχεία κάρτας εισάγονται στη Stripe.", "Your bag shows the item prices, delivery charge and total in euros. After reviewing your details, continue to Stripe. Its payment page shows the payment methods available for your device and transaction. Card details are entered on Stripe.")}</p>
              </section>

              <section className="space-y-2">
                <h4 className="font-semibold text-stone-900">{t("Όροι της αγοράς", "Terms of your purchase")}</h4>
                <p>{t("Για κάθε αγορά ισχύουν η τιμή και οι όροι που εμφανίστηκαν κατά την παραγγελία. Μεταγενέστερες αλλαγές ισχύουν για νέες παραγγελίες.", "Each purchase is subject to the price and terms shown when the order was placed. Later changes apply to new orders.")}</p>
              </section>
            </div>
          )}

          {/* CONTENT: PRIVACY */}
          {type === 'privacy' && (
            <div className="space-y-5">
              <section className="space-y-2">
                <h4 className="font-semibold text-stone-900">{t("Ποιος επεξεργάζεται τα δεδομένα σας", "Who handles your information")}</h4>
                <p>{t("Για ερωτήσεις ή αιτήματα σχετικά με τα δεδομένα σας στο κατάστημα Aram Creations, χρησιμοποιήστε το παρακάτω email.", "For questions or requests about your personal information at the Aram Creations shop, use the email below.")}</p>
                <a className="font-medium underline underline-offset-2" href="mailto:aristeaamnta@gmail.com">{t("aristeaamnta@gmail.com", "aristeaamnta@gmail.com")}</a>
              </section>

              <section className="space-y-2">
                <h4 className="font-semibold text-stone-900">{t("Παραγγελίες και επικοινωνία", "Orders and messages")}</h4>
                <p>{t("Για να απαντήσουμε σε αίτημα αγοράς ή να εκτελέσουμε παραγγελία, χρησιμοποιούμε το όνομα, το email, το τηλέφωνο, τη διεύθυνση ή τη θυρίδα, τα προϊόντα, τις προαιρετικές οδηγίες και την κατάσταση πληρωμής. Τα υποχρεωτικά πεδία χρειάζονται για την ολοκλήρωση της παραγγελίας. Για μήνυμα επικοινωνίας χρησιμοποιούμε τα στοιχεία που επιλέγετε να μας στείλετε και τη διεύθυνση απάντησης.", "We use your name, email, phone number, delivery address or locker, selected items, optional instructions and payment status to respond to purchase enquiries and perform the sales contract. The required checkout fields are needed to complete the order. When you contact us, we use the information in your message and your reply address.")}</p>
                <p>{t("Τηρούμε τα στοιχεία συναλλαγών που απαιτούν οι φορολογικές και λογιστικές υποχρεώσεις μας. Όπου είναι αναγκαίο, χρησιμοποιούμε στοιχεία για την ασφάλεια του καταστήματος και τη διαχείριση αξιώσεων βάσει του έννομου συμφέροντός μας. Ο χρόνος τήρησης εξαρτάται από την εκπλήρωση της παραγγελίας ή του αιτήματος, τις νόμιμες περιόδους τήρησης και τυχόν εκκρεμή αξίωση.", "We retain transaction records to meet tax and accounting obligations. Where necessary, our legitimate interests in protecting the shop and handling claims also require use of records. Retention depends on completion of the order or enquiry, statutory recordkeeping periods and any outstanding claim.")}</p>
              </section>

              <section className="space-y-2">
                <h4 className="font-semibold text-stone-900">{t("Πάροχοι που συμμετέχουν", "Service providers")}</h4>
                <p>{t("Η φιλοξενία και η αποθήκευση υποστηρίζονται από Netlify και Google Firebase. Η Stripe διεκπεραιώνει την πληρωμή. Οι υπηρεσίες Resend και Google χρησιμοποιούνται για μηνύματα σχετικά με παραγγελίες και αιτήματα. Ο μεταφορέας που έχετε επιλέξει λαμβάνει τα στοιχεία που χρειάζεται για την παράδοση. Το άνοιγμα του χάρτη θυρίδων συνδέει τον περιηγητή σας με τη BOX NOW.", "Netlify and Google Firebase provide hosting and data storage. Stripe processes payment. Resend and Google handle messages about orders and enquiries. The selected delivery operator receives the details needed to deliver your parcel. Opening the locker map connects your browser to BOX NOW.")}</p>
              </section>

              <section className="space-y-2">
                <h4 className="font-semibold text-stone-900">{t("Αποθήκευση στον περιηγητή", "Browser storage")}</h4>
                <p>{t("Το κατάστημα χρησιμοποιεί τοπική αποθήκευση για το καλάθι, την επαναφορά της προσπάθειας πληρωμής, τα αγαπημένα που επιλέγετε και την προσωρινή αποθήκευση εμφάνισης. Μπορείτε να διαγράψετε τα δεδομένα αυτού του ιστοτόπου στις ρυθμίσεις του περιηγητή σας. Αυτό μπορεί να αδειάσει το καλάθι και τα αγαπημένα αυτής της συσκευής.", "The shop uses browser storage for your bag, checkout recovery, favorites you select and cached display settings. You can clear this site’s data in your browser settings. This may remove your bag and favorites from this device.")}</p>
                <p>{t("Αν ενεργοποιήσετε τα προαιρετικά στατιστικά στο υποσέλιδο, αποθηκεύεται ένα τυχαίο αναγνωριστικό στον περιηγητή και αποστέλλεται μαζί με το προϊόν όταν το προβάλλετε ή αλλάζετε την επιλογή αγαπημένου. Μπορείτε να τα απενεργοποιήσετε από το ίδιο σημείο. Τα προσωπικά αγαπημένα σας παραμένουν διαθέσιμα στη συσκευή σας.", "If you enable optional statistics in the footer, a random identifier is saved in your browser and sent with the product when you view it or change its favourite status. You can turn statistics off in the same place. Your personal favourites remain available on your device.")}</p>
              </section>

              <section className="space-y-2">
                <h4 className="font-semibold text-stone-900">{t("Τα δικαιώματά σας", "Your rights")}</h4>
                <p>{t("Μπορείτε να ζητήσετε πρόσβαση, διόρθωση, διαγραφή ή περιορισμό της επεξεργασίας, καθώς και φορητότητα όπου εφαρμόζεται. Μπορείτε να αντιταχθείτε σε επεξεργασία με βάση έννομο συμφέρον ή να ανακαλέσετε συγκατάθεση για το μέλλον. Η διαγραφή υπόκειται, μεταξύ άλλων, στις νόμιμες υποχρεώσεις τήρησης. Για να ασκήσετε δικαίωμα, γράψτε στο email του καταστήματος. Μπορείτε επίσης να υποβάλετε καταγγελία στην αρμόδια εποπτική αρχή.", "You can request access, correction, erasure or restriction of processing, and portability where it applies. You can object to processing based on legitimate interests or withdraw consent for future processing. Erasure is subject to applicable recordkeeping obligations. Email the shop to exercise your rights. You may also complain to the competent supervisory authority.")}</p>
                <a className="font-medium underline underline-offset-2" href="https://www.dpa.gr/">{t("Αρχή Προστασίας Δεδομένων Προσωπικού Χαρακτήρα", "Hellenic Data Protection Authority")}</a>
              </section>
            </div>
          )}

          {/* CONTENT: RETURNS & SHIPPING */}
          {type === 'returns' && (
            <div className="space-y-5">
              <section className="space-y-2">
                <h4 className="font-bold text-stone-900 uppercase tracking-wider text-[11px]">{t("Προετοιμασία & Αποστολή Δημιουργιών", "Preparing and shipping your order")}</h4>
                <p>{t("Κάθε δημιουργία και αντικείμενο κατασκευάζεται και προετοιμάζεται με τη μέγιστη προσοχή και συσκευάζεται σε ασφαλή συσκευασία δώρου:", "Each piece is made and prepared with care, then packed securely in gift packaging.")}</p>
                <p>{t("Τα ετοιμοπαράδοτα προϊόντα αποστέλλονται εντός 1–5 ημερών.", "Ready-to-ship items are dispatched within 1–5 days.")}</p>
                <p className="text-stone-600">{t("Οι παραγγελίες δρομολογούνται προς αποστολή άμεσα μόλις ολοκληρωθεί η προετοιμασία τους. Μόλις παραδοθεί το δέμα στη συνεργαζόμενη υπηρεσία ταχυμεταφορών, λαμβάνετε άμεσα τον αριθμό εντοπισμού ή τον κωδικό θυρίδας.", "Orders are sent as soon as they are ready. You’ll receive your tracking number or locker code when the parcel is handed to the delivery provider.")}</p>
              </section>

              <section className="space-y-2">
                <h4 className="font-bold text-stone-900 uppercase tracking-wider text-[11px]">{t("Τρόποι Παράδοσης & Κόστη", "Delivery methods and costs")}</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-1">
                    <div className="flex items-center gap-2 font-bold text-stone-900 text-[11px]">
                      <Truck className="w-3.5 h-3.5 text-stone-800" />
                      <span>BOX NOW Locker 24/7</span>
                    </div>
                    <p className="text-[11px] text-stone-600">{shipping.boxnowPrice === 0 ? t("Δωρεάν αποστολή • Παραλαβή 24/7 σε θυρίδα της επιλογής σας σε όλη την Ελλάδα.", "Free delivery · Pick up 24/7 at a locker of your choice in Greece.") : t(`Βασικό κόστος ${formatPrice(shipping.boxnowPrice)} • Παραλαβή 24/7 σε θυρίδα της επιλογής σας σε όλη την Ελλάδα.`, `Base rate ${formatPrice(shipping.boxnowPrice)} · Pick up 24/7 at a locker of your choice in Greece.`)}</p>
                    {shipping.boxnowFreeThreshold > 0 && <p className="text-[11px] font-bold text-emerald-700">{t(`Δωρεάν για παραγγελίες από ${formatPrice(shipping.boxnowFreeThreshold)} και άνω.`, `Free for orders of ${formatPrice(shipping.boxnowFreeThreshold)} or more.`)}</p>}
                  </div>

                  <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-1">
                    <div className="flex items-center gap-2 font-bold text-stone-900 text-[11px]">
                      <Truck className="w-3.5 h-3.5 text-stone-800" />
                      <span>Courier (ACS / Speedex) · ACS Smartpoint Locker</span>
                    </div>
                    <p className="text-[11px] text-stone-600">{shipping.courierPrice === 0 ? t("Δωρεάν παράδοση στη διεύθυνση ή στη θυρίδα ACS που επιλέγετε.", "Free delivery to your address or selected ACS locker.") : t(`Βασικό κόστος ${formatPrice(shipping.courierPrice)} • Παράδοση στη διεύθυνση ή στη θυρίδα ACS που επιλέγετε.`, `Base rate ${formatPrice(shipping.courierPrice)} · Delivery to your address or selected ACS locker.`)}</p>
                    {shipping.courierFreeThreshold > 0 && <p className="text-[11px] font-bold text-emerald-700">{t(`Δωρεάν για παραγγελίες από ${formatPrice(shipping.courierFreeThreshold)} και άνω.`, `Free for orders of ${formatPrice(shipping.courierFreeThreshold)} or more.`)}</p>}
                  </div>
                </div>
                <p>{t("Πριν από την πληρωμή βλέπετε το τελικό ποσό για την επιλογή σας. Κάθε πρόσθετη χρέωση απαιτεί προηγούμενη συμφωνία.", "Your delivery charge is shown before payment. Any additional charge requires your prior agreement.")}</p>
              </section>

              <section className="space-y-2">
                <h4 className="font-semibold text-stone-900">{t("Πώς να υπαναχωρήσετε", "How to withdraw")}</h4>
                <p>{t("Μπορείτε να υπαναχωρήσετε από ηλεκτρονική αγορά χωρίς αιτιολογία. Στείλτε τη δήλωσή σας μέσα σε 14 ημερολογιακές ημέρες από την επομένη της παραλαβής από εσάς ή από τρίτο πρόσωπο που ορίσατε, εκτός του μεταφορέα. Για προϊόντα μίας παραγγελίας που παραδίδονται χωριστά, η προθεσμία υπολογίζεται από την παραλαβή του τελευταίου.", "You can withdraw from an online purchase without giving a reason. Send your notice within 14 calendar days, counting from the day after you or your nominated recipient, other than the carrier, receives the goods. For one order delivered in separate shipments, count from receipt of the last item.")}</p>
                <a className="font-medium underline underline-offset-2" href="#withdrawal">{t("Υπαναχώρηση από τη σύμβαση εδώ", "Withdraw from the contract here")}</a>
                <p>{t("Μπορείτε επίσης να στείλετε σαφή δήλωση στο email του καταστήματος. Αναφέρετε ποια αγορά αφορά. Στείλτε τα προϊόντα πίσω εντός 14 ημερών από τη δήλωση. Επικοινωνήστε μαζί μας για τη διεύθυνση επιστροφής.", "Alternatively, email a clear statement identifying the purchase. Send the goods back within 14 days of giving notice. Contact the shop for the return address.")}</p>
                <a className="font-medium underline underline-offset-2" href="mailto:aristeaamnta@gmail.com">{t("aristeaamnta@gmail.com", "aristeaamnta@gmail.com")}</a>
                <p>{t("Υπόδειγμα για email ή επιστολή: «Προς Aram Creations. Δηλώνω ότι υπαναχωρώ από την αγορά των [προϊόντα], που παρήγγειλα στις [ημερομηνία] και παρέλαβα στις [ημερομηνία]. [Όνομα, διεύθυνση, ημερομηνία δήλωσης].» Σε έντυπη επιστολή προσθέστε υπογραφή.", "Sample email or letter: “To Aram Creations. I withdraw from my purchase of [items], ordered on [date] and received on [date]. [Name, address and date of notice].” Add your signature if sending a paper letter.")}</p>
              </section>

              <section className="space-y-2">
                <h4 className="font-semibold text-stone-900">{t("Έλεγχος του προϊόντος και εξαιρέσεις", "Inspection and exceptions")}</h4>
                <p>{t("Μπορείτε να εξετάσετε το προϊόν όπως θα το εξετάζατε σε κατάστημα. Μπορεί να ευθύνεστε για μείωση αξίας που προκύπτει από περισσότερο χειρισμό. Συσκευάστε το με ασφάλεια για την επιστροφή.", "You may inspect the item as you would in a shop. Handling beyond what is needed to check its nature, characteristics or function may make you liable for diminished value. Pack it securely for return.")}</p>
                <p>{t("Η υπαναχώρηση εξαιρείται για προϊόν που κατασκευάστηκε στις δικές σας προδιαγραφές ή είναι σαφώς εξατομικευμένο, όπως κόσμημα με προσωπική χάραξη. Για λόγους υγιεινής, εξαίρεση ισχύει μόνο αν το προϊόν παραδόθηκε σφραγισμένο, είναι πράγματι ακατάλληλο για επιστροφή για λόγους υγείας ή υγιεινής και αποσφραγίστηκε μετά την παράδοση. Το άνοιγμα του ταχυδρομικού κουτιού αρκεί για να εξετάσετε τη συσκευασία του προϊόντος και δεν συνιστά από μόνο του αποσφράγιση υγιεινής.", "The withdrawal right excludes goods made to your specifications or clearly personalized, such as a piece engraved for you. The hygiene exception applies only to genuinely unsuitable goods for health or hygiene reasons supplied under seal and unsealed after delivery. Opening the shipping box to inspect the product packaging does not by itself break a hygiene seal.")}</p>
              </section>

              <section className="space-y-2">
                <h4 className="font-semibold text-stone-900">{t("Έξοδα και επιστροφή χρημάτων", "Costs and refunds")}</h4>
                <p>{t("Σε υπαναχώρηση για αλλαγή γνώμης, πληρώνετε το άμεσο κόστος επιστροφής εφόσον ενημερωθήκατε πριν από την αγορά. Σε πλήρη υπαναχώρηση επιστρέφουμε το τίμημα και τα αρχικά έξοδα της φθηνότερης συνήθους παράδοσης που προσφέραμε. Η επιπλέον χρέωση για ακριβότερη παράδοση που επιλέξατε δεν περιλαμβάνεται.", "For a change-of-mind return, you pay the direct return cost if informed before purchase. When you withdraw from the whole order, we refund the price and the cost of the least expensive standard delivery offered. An upgrade you chose above that amount is excluded.")}</p>
                <p>{t("Η επιστροφή γίνεται εντός 14 ημερών από την ενημέρωσή μας, με το ίδιο μέσο πληρωμής, χωρίς επιβάρυνση, εκτός αν συμφωνήσετε ρητά σε άλλο μέσο. Μπορούμε να περιμένουμε μέχρι να παραλάβουμε τα αγαθά ή να προσκομίσετε απόδειξη αποστολής, όποιο συμβεί πρώτο, εκτός αν προσφερθήκαμε να τα παραλάβουμε εμείς.", "We refund within 14 days of your notice, using the original payment method without a fee unless you expressly agree otherwise. Unless we offered to collect, we may wait until we receive the goods or evidence that you sent them, whichever comes first.")}</p>
              </section>

              <section className="space-y-2">
                <h4 className="font-semibold text-stone-900">{t("Ελάττωμα, ζημιά ή απόκλιση από την περιγραφή", "Faults, damage or goods that do not match the description")}</h4>
                <a href={`/legal/legal-guarantee-${locale}.jpg`} target="_blank" rel="noopener noreferrer" className="block">
                  <img src={`/legal/legal-guarantee-${locale}.jpg`} loading="lazy" className="mx-auto h-auto w-full max-w-sm" alt={t("Επίσημη ανακοίνωση της ΕΕ για τη νόμιμη εγγύηση. Άνοιγμα σε πλήρες μέγεθος.", "EU legal guarantee notice. Open at full size.")} />
                </a>
                <p>{t("Η νόμιμη εγγύηση για τα αγαθά είναι διετής από την παράδοση και ισχύει και για εξατομικευμένα είδη. Απευθυνθείτε στο κατάστημα για δωρεάν διόρθωση ή αντικατάσταση, εκτός αν ο τρόπος που επιλέξατε είναι αδύνατος ή δυσανάλογος. Στις περιπτώσεις που προβλέπει ο νόμος δικαιούστε μείωση τιμής ή λύση της σύμβασης. Η νόμιμη αποκατάσταση, μαζί με τα αναγκαία μεταφορικά, παρέχεται χωρίς χρέωση.", "Goods carry a two-year legal guarantee from delivery, including personalized items. Contact the shop for free repair or replacement unless your chosen remedy is impossible or disproportionate. You may be entitled to a price reduction or to end the contract in the circumstances set out by law. Remedies, including necessary shipping, are free of charge.")}</p>
                <p>{t("Αν επιλέξετε διόρθωση ως τρόπο αποκατάστασης, ο ελληνικός νόμος προβλέπει για τα κινητά αγαθά τριετή παραγραφή των δικαιωμάτων του αγοραστή. Για ζημιά κατά τη μεταφορά, ενημερώστε μας μόλις τη διαπιστώσετε. Φωτογραφίες βοηθούν στην εξέταση του αιτήματος. Τα νόμιμα δικαιώματά σας ισχύουν ανεξάρτητα από το 14ήμερο υπαναχώρησης.", "If you choose repair as the remedy, Greek law provides a three-year limitation period for buyers’ rights concerning movable goods. Tell us as soon as you notice transit damage. Photos help us assess the claim. Your legal remedies for faulty goods apply independently of the 14-day change-of-mind period.")}</p>
                <a className="font-medium underline underline-offset-2" href="mailto:aristeaamnta@gmail.com">{t("aristeaamnta@gmail.com", "aristeaamnta@gmail.com")}</a>
              </section>
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-stone-200 bg-stone-50 flex items-center justify-between">
          <div className="text-[11px] text-stone-500 font-sans">{t("Επικοινωνία: aristeaamnta@gmail.com • Ελλάδα", "Contact: aristeaamnta@gmail.com · Greece")}</div>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs transition"
          >
            {t("Εντάξει, κατάλαβα", "OK, got it")}
          </button>
        </div>
      </div>
    </div>
  );
};

