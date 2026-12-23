# Αντίγραφα και επαναφορά

Τα αντίγραφα είναι δύο επιπέδων, ώστε να υπάρχει φρέσκο στιγμιότυπο κάθε 30 λεπτά χωρίς να ξαναδιαβάζεται όλο το ιστορικό αλλαγών 48 φορές την ημέρα (αυτό ήταν η κύρια αιτία κόστους Firestore reads):

- **Συχνό αντίγραφο κάθε 30 λεπτά** (`kind: frequent`, `includesHistory: false`): `jewelry`, `portfolio`, `settings`, `orders`, `orderNotifications` και το δημόσιο `artistProfiles/public`, μαζί με τα media που αναφέρονται σε αυτά. Δεν περιέχει `catalogHistory` ούτε τα τμήματά του, και δεν γράφει ποτέ σε ημερήσια θέση.
- **Πλήρες αντίγραφο μία φορά την ημέρα** (03:00 UTC, `kind: full`, `includesHistory: true`): όλα τα παραπάνω συν `catalogHistory` και `catalogHistory/*/parts/*`, και τα media που αναφέρονται μόνο στο ιστορικό.
- Το κουμπί **«Backup τώρα»** είναι πάντα πλήρες, με ιστορικό, για άμεσο στιγμιότυπο πριν από ριψοκίνδυνες αλλαγές.

Και οι δύο προγραμματισμένες εργασίες δημιουργούν αίτημα για το `catalog-backup-worker`, που εκτελεί την αντιγραφή στο παρασκήνιο και εμφανίζει πρόοδο, ολοκλήρωση ή συγκεκριμένο σφάλμα. Οι αλλαγές αυτές ενεργοποιούνται όταν δημοσιευτεί η αντίστοιχη έκδοση κώδικα. Αντίγραφα που γράφτηκαν πριν από τα δύο επίπεδα δεν έχουν πεδίο `kind` και αντιμετωπίζονται ως πλήρη.

Εκτίμηση αναγνώσεων συχνού επιπέδου: περίπου (169 προϊόντα + 25 έργα + λίγες ρυθμίσεις/προφίλ + παραγγελίες/ειδοποιήσεις) × 48/ημέρα. Με π.χ. 20 παραγγελίες/ειδοποιήσεις σύνολο είναι περίπου 10.500 αναγνώσεις/ημέρα, πολύ κάτω από το δωρεάν όριο των 50.000/ημέρα. Αν παραγγελίες και ειδοποιήσεις φτάσουν μαζί περίπου τις 800 εγγραφές, το συχνό επίπεδο θα χρειαστεί σταδιακή/μεταβολών ανάγνωση αντί για πλήρη.

Η επαναφορά συχνού αντιγράφου δεν αγγίζει το υπάρχον `catalogHistory`: δεν απαιτεί να είναι κενό και δεν το αντικαθιστά. Για πλήρη ανάκτηση ιστορικού χρησιμοποιείται ημερήσιο ή χειροκίνητο πλήρες αντίγραφο. Ένα συχνό αντίγραφο που περιέχει εγγραφές ιστορικού απορρίπτεται ως ασυνεπές.

## Περιεχόμενο

Το πλήρες `aram-catalog-v2` περιέχει συνεπές στιγμιότυπο Firestore των `jewelry`, `portfolio`, `settings`, `orders`, `orderNotifications` και `catalogHistory`, μαζί με τα τμήματα `catalogHistory/*/parts/*`. Το συχνό αντίγραφο περιέχει τα ίδια εκτός από το `catalogHistory` και τα τμήματά του. Περιλαμβάνει και την έκδοση των αρχικών έργων Portfolio ώστε να διατηρούνται seed δεδομένα, overrides και αρχειοθετήσεις κατά την ανάκτηση. Timestamps, bytes, GeoPoints και document references διατηρούν τον τύπο τους.

Αντιγράφονται τα αναφερόμενα δημόσια, ιδιωτικά και αρχικά media, καθώς και όσα αναφέρονται στο ιστορικό. Αρχεία των δύο project buckets αντιγράφονται με συγκεκριμένο generation. Υποστηριζόμενα εξωτερικά media αντιγράφονται με streaming, χωρίς προώθηση διαπιστευτηρίων ή redirects. Μη υποστηριζόμενος ή μη διαθέσιμος σύνδεσμος εμφανίζεται στις ελλείψεις. Τα αρχεία που ανήκουν στο Git/build παραμένουν μέρος του πηγαίου πακέτου.

Το στιγμιότυπο δεδομένων αποθηκεύεται πριν από την αντιγραφή media, ώστε να παραμένει διαθέσιμο ακόμη και αν διακοπεί η μεταφορά. Μόνο όταν αντιγραφούν όλα τα εντοπισμένα media καταγράφεται `mediaIncluded: true` και η ένδειξη «Πλήρες». Αλλιώς το αντίγραφο εμφανίζεται ως «Μερικό», με λίστα ελλείψεων. Τα παλιά `aram-catalog-v1` παραμένουν διαθέσιμα ως «Δεδομένα μόνο».

## Αποθήκευση και διατήρηση

- Τα δεδομένα εναλλάσσονται στις υπάρχουσες 48 θέσεις μισάωρου και 7 ημερήσιες θέσεις στο `backups/catalog/`. Οι θέσεις μισάωρου κρατούν το πιο πρόσφατο συχνό ή πλήρες στιγμιότυπο· οι ημερήσιες θέσεις γράφονται μόνο από πλήρη αντίγραφα, ώστε να υπάρχει πάντα ημερήσιο στιγμιότυπο με ιστορικό για 7 ημέρες.
- Τα bytes φυλάσσονται ανεξάρτητα στο `backups/media/`. Ίδιο αρχείο/generation δεν αντιγράφεται ξανά. Υπάρχει προστατευμένο ευρετήριο για αρχεία που αντιγράφηκαν ήδη και αργότερα διαγράφηκαν από τον αρχικό φάκελο.
- Τα αντίγραφα media διατηρούνται ανεξάρτητα από την εναλλαγή των δεδομένων. Δεν διαγράφονται αυτόματα από αυτόν τον κώδικα. Ο αποθηκευτικός χώρος αυξάνεται με τις νέες εκδόσεις αρχείων, όχι με κάθε επανάληψη backup.
- Δεν κληρονομούν δημόσια Firebase download tokens. Η πρόσβαση και οι σύνδεσμοι λήψης του ευρετηρίου απαιτούν admin. Οι υπογεγραμμένοι σύνδεσμοι λήξης πέντε λεπτών αποφεύγουν τα όρια μεγάλων αποκρίσεων Functions.

Η λήψη `.json.gz` περιέχει δεδομένα και ευρετήριο, όχι ενσωματωμένα όλα τα bytes. Η επαναφορά χρειάζεται πρόσβαση και στα ιδιωτικά αντίγραφα Storage. Είναι προστασία από διαγραφή/αλλαγή εγγραφών ή αρχικών media στον ίδιο project bucket· δεν είναι ανεξάρτητο αντίγραφο άλλου παρόχου ή προστασία από διαγραφή ολόκληρου του bucket.

## Έλεγχος επαναφοράς

Το CLI χρησιμοποιεί το υπάρχον server credential `FIREBASE_SERVICE_ACCOUNT` για το `aramcreations-e1529`. Δεν αποθηκεύονται credentials σε αρχεία του repository. Οι ακόλουθες εντολές είναι οδηγίες χρήσης· δεν εκτελούνται από το build ή τα offline tests.

Πρώτα γίνεται μόνο έλεγχος, χωρίς εγγραφές:

```sh
npm run backup:restore -- --file aram-slot-1.json.gz --prefix recovery_drill_
```

Αφού ελεγχθεί το αποτέλεσμα, εφαρμογή σε κενές απομονωμένες συλλογές:

```sh
npm run backup:restore -- --file aram-slot-1.json.gz --prefix recovery_drill_ --apply
```

Αντί τοπικού αρχείου υποστηρίζεται `--backup slot-1.json.gz`. Χωρίς prefix επιλέγεται μοναδικό `recovery_<timestamp>_`. Το CLI ελέγχει όλα τα δεδομένα και τα checksum/generations των αντιγράφων πριν γράψει. Δεν αντικαθιστά υπάρχοντα διαφορετικά media ή μη κενές συλλογές. Οι νέες εγγραφές χρησιμοποιούν create preconditions και διατηρούν ιστορικό, timestamps και κλειδιά idempotency. Τα εξωτερικά media αποκαθίστανται σε διαχειριζόμενο φάκελο και οι αντίστοιχες αναφορές ενημερώνονται συνεκτικά, ακόμη και μέσα σε κατατμημένο ιστορικό.

Για αποκατάσταση μόνο αρχείων υπάρχει `--media-only`. Η εφαρμογή με ελλείψεις απαιτεί ρητά `--allow-partial`. Τα παλιά v1 δεν περνούν ως πλήρης επαναφορά.

Η επιλογή `--production-empty` στοχεύει τις αρχικές συλλογές και πάλι μόνο εφόσον είναι κενές. Σε πραγματική ανάκτηση παραγωγής πρέπει να έχουν σταματήσει checkout και αποστολές ειδοποιήσεων. Πριν ξανανοίξουν, χρειάζεται αντιπαραβολή παραγγελιών με Stripe: ένα παλιότερο στιγμιότυπο δεν ανακαλεί πληρωμές ή emails που έγιναν μετά τη λήψη του. Δεν υπάρχει κοινή ατομική συναλλαγή Firestore/Storage ή όλης της ανάκτησης πολλών batches.

## Ρύθμιση και επαλήθευση

Η υπογραφή αιτημάτων του worker παράγεται από το ήδη διαθέσιμο server credential, χωρίς νέο μυστικό. Το worker δέχεται μόνο υπογεγραμμένη εργασία, ελέγχει λήξη και διπλή εκτέλεση. Για τοπικό Netlify Dev μπορεί να οριστεί `CATALOG_BACKUP_WORKER_URL` στη διεύθυνση της τοπικής background function. Στην παραγωγή χρησιμοποιείται η διεύθυνση του deploy/site. Τα runtime credentials παραμένουν στις ρυθμίσεις της υπηρεσίας.

Οι δοκιμές `server/catalog-backups.test.ts` χρησιμοποιούν απομονωμένο Firestore/Storage και πραγματικά bytes. Ελέγχουν ιδιωτικότητα αντιγράφων, επαναχρησιμοποίηση generations, πλήρες/μερικό αποτέλεσμα, ιστορικό, απώλεια αρχικού, επαναφορά, συγκρούσεις και αλλοίωση. Δεν εκτελούν επαναφορά ή εγγραφές παραγωγής.

Οι έλεγχοι generation και η αντιγραφή βασίζονται στο [Cloud Storage Objects: rewrite](https://cloud.google.com/storage/docs/json_api/v1/objects/rewrite).

## Public artist profile and CV (local patch, not yet validated)

Future backups also capture the optional `artistProfiles/public` document in the
same read-only Firestore transaction as the catalog. Other documents in
`artistProfiles` are excluded. The document retains the biography, English
biography, CV display name and Storage key. A valid `cvKey` under
`artist-profile/cv/` is discovered as owned media and copied through the existing
private, generation-specific media archive flow; no public CV URL or download
token is introduced.

The format remains `aram-catalog-v2`. Use the updated restore code for backups
containing the new document: older restore code rejects that path. The updated
reader still accepts existing v2 backups. An absent profile document creates no
placeholder and never deletes or replaces a destination profile. A present
profile is subject to the existing create-only restore preflight and batch
preconditions, including when a recovery prefix is used. `--media-only` continues
to leave documents untouched. Existing v1 limitations are unchanged.

A missing/unreadable referenced CV makes the backup partial rather than complete;
ordinary apply remains blocked unless the operator explicitly allows partial
recovery. Such a partial restore can leave a CV reference without its file.
Recovery restores a missing archived CV to its original Storage key and retains
its private cache metadata; an existing different file is not overwritten.
Recovery prefixes scope Firestore documents, not Storage objects. These are the
existing recovery semantics, not a new mechanism for replacing a live profile.

This does not recover profiles omitted from older backups, unreferenced/deleted
CVs never archived, or lost backup objects. Concurrent CV replacement/deletion
between the document snapshot and media copy may still produce a partial backup.

### Validation pending explicit execution approval

No application server, build, real backup or restore was executed. Static review
and `git diff --check` passed. The first combined test attempt was interrupted.
A later bounded offline check passed eight selected backup/recovery regressions
(including the six profile/CV regressions), one sender regression, three
Portfolio/legal regressions and three state/wiring checks. It used synthetic
Firestore value classes, injected in-memory services and a transpile-only test
harness, not the real Firebase SDK. Type/build and isolated integration checks
remain pending; no production behavior is inferred from those synthetic tests.

1. In a credential-free shell, run the focused in-memory regression file:
   `node --import tsx --test server/catalog-backups.test.ts server/artist-profile.test.ts`. It injects fake
   Firestore, Storage and fetch services, with synthetic profile/PDF content.
2. Run the existing type check (`npm run lint`), followed by the offline test
   suite (`npm test`) to check compatibility with the shared profile path/key
   validation. Do not run the restore CLI against production as a test.
3. If integration validation is later authorized, use disposable Firestore and
   Storage emulators or an isolated test project with synthetic data only. Verify
   capture, missing-CV partial status, byte/content-type/cache-control recovery,
   prefixed document creation and refusal to overwrite existing targets. Review
   Storage targeting first: the current backup/media code uses the existing
   project bucket allowlist, and a Firestore recovery prefix does not isolate
   Storage. No production credential or live backup is needed for steps 1–2.
