import { sanitizeVintedDescription } from './vinted-sanitizer';
import { publicProductDescription } from './catalog-labels';
import copy from './sites-english-copy.json';
import { isGreekText, PUBLIC_SHOP_LANDINGS, type PublicLocale } from './public-locale';

type Translation = { title?: string[]; description?: string[] };
const products: Record<string, Translation> = copy.products;
const terms: Record<string, string> = {
  ...copy.dictionary,
  'όλα': 'All',
  'διαθέσιμο': 'Available',
  'διαθέσιμο για έκθεση': 'Available for exhibition',
  'λεπτομέρεια μοτίβου': 'Pattern detail',
  'μη διαθέσιμο': 'Unavailable',
  'πουλήθηκε': 'Sold',
  'κρατημένο': 'Reserved',
  'δωρίστηκε': 'Gifted',
  'εποξική ρητίνη': 'Epoxy resin',
  'εκτός αποθέματος': 'Out of stock',
  'κατόπιν παραγγελίας': 'Made to order',
  'βραχιόλια': 'Bracelets',
  'δαχτυλίδια': 'Rings',
  'χειροποίητα κοσμήματα': 'Handmade jewelry',
  'νέα συλλογή': 'New collection',
  'καρφίτσες': 'Brooches',
  'θήκες κινητών': 'Phone cases',
  'αληθινά αποξηραμένα άνθη': 'Real dried flowers',
  'αλυσίδα από ανοξείδωτο ατσάλι': 'Stainless steel chain',
  'φύλλα χρυσού 24κ': '24K gold leaf',
  'υγρό γυαλί uv': 'UV resin',
  'υποαλλεργικό ατσάλι 316l': 'Hypoallergenic 316L steel',
  'βότσαλα πάρου': 'Paros pebbles',
  'γκρι': 'Gray',
  'τυρκουάζ': 'Turquoise',
  'τιρκουάζ': 'Turquoise',
  'ανθοδέσμες με κορδέλες': 'Ribbon Flower Bouquets',
  'ειδικές ανθοδέσμες με κορδέλες': 'Special Ribbon Flower Bouquets',
  'χρωστικές αλκοόλης': 'Alcohol inks',
  'ατσάλι': 'Steel',
  'βαθύ μπλε': 'Deep blue',
  'θήκη σιλικόνης tpu': 'TPU case',
  'υγρό γυαλί ανθεκτικό στις πτώσεις': 'Impact-resistant clear resin',
  'σε εξέλιξη': 'In progress',
  'ολοκληρωμένο': 'Completed',
  'πανεπιστημιακό έργο': 'University project',
  'ιδιωτική συλλογή': 'Private collection',
  'σε εξέλιξη (wip)': 'Work in progress',
  'έκθεση bauhaus': 'Bauhaus exhibition',
  'προσωπική συλλογή': 'Personal collection',
  'ξύλινες δημιουργίες (laser cut)': 'Laser-cut wooden pieces',
  'υπό κατασκευή': 'In production',
};

const canonical = (value: string) => value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('el');

const greekSavedCollectionLabels: Record<string, string> = {
  'collective items': 'Συλλογικά αντικείμενα',
  'japanese style': 'Ιαπωνικό στυλ',
  'single earrings': 'Μονά σκουλαρίκια',
  'ribbon flower bouquets': 'Ανθοδέσμες με κορδέλες',
  'turquoise': 'Τυρκουάζ',
  'special ribbon flower bouquets': 'Ειδικές ανθοδέσμες με κορδέλες',
};

export function textFingerprint(value: string) {
  let hash = 2166136261;
  for (const character of canonical(value)) hash = Math.imul(hash ^ character.codePointAt(0)!, 16777619);
  return (hash >>> 0).toString(36);
}

interface PublicCopy {
  id: string;
  name?: string;
  title?: string;
  titleEn?: string;
  description?: string;
  notes?: string;
  descriptionEn?: string;
}

// Translations are tied to the exact Greek source so a later catalog edit
// cannot silently reuse wording for a different product.
const verifiedProductTitles: Record<string, { original: string; english: string }> = {
  'vinted-11134548062': { original: 'Κολιέ με αληθινή ορχιδέα και πέρλες', english: 'Necklace with real orchid and pearls' },
  'vinted-11134633378': { original: 'Σκουλαρίκια με αληθινές ορχιδέες', english: 'Earrings with real orchids' },
};

export function englishProductName(item: PublicCopy): string | null {
  const original = item.name || item.title || '';
  const saved = products[item.id]?.title;
  const verified = verifiedProductTitles[item.id];
  const provided = item.titleEn?.trim();
  const translated = (provided && !isGreekText(provided) ? provided : '') || (saved?.[0] === textFingerprint(original) ? saved[1] : '')
    || (verified && textFingerprint(verified.original) === textFingerprint(original) ? verified.english : '');
  if (translated && !isGreekText(translated)) return translated;
  return original && !isGreekText(original) ? original : null;
}

export function localizedName(item: PublicCopy, locale: PublicLocale) {
  const original = item.name || item.title || '';
  if (locale === 'el') return original;
  return englishProductName(item) || 'Creation (translation pending)';
}

export function localizedDescription(item: PublicCopy, locale: PublicLocale) {
  const original = publicProductDescription(item);
  const saved = products[item.id]?.description;
  const description = locale === 'el'
    ? original
    : item.descriptionEn?.trim() || (saved?.[0] === textFingerprint(original) ? saved[1] : original);
  return sanitizeVintedDescription(description);
}

export function localizedTerm(term: string, locale: PublicLocale) {
  const key = canonical(term);
  const landing = PUBLIC_SHOP_LANDINGS.find(item => canonical(item.filterValue) === key);
  if (landing) return locale === 'el' ? landing.labelEl : landing.labelEn;
  if (locale === 'el') return greekSavedCollectionLabels[key] || term;
  return Object.hasOwn(terms, key) ? terms[key] : term;
}

/** Approved general presentation; jewelry is one part of the work, not the whole identity. */
export const ARAM_IDENTITY_EL = 'Δημιουργός πολλαπλών μέσων — γραφιστική, φωτογραφία, κατασκευή αντικειμένων και χειροποίητα κοσμήματα';
export const ARAM_IDENTITY_EN = 'Multidisciplinary creator — graphic design, photography, object making and handmade jewelry';
export const ARAM_BRAND_NAME = 'aram.creations';

/**
 * Generic care guidance only. It deliberately makes no claim about a specific
 * product's materials, durability or water resistance; product-specific facts
 * belong in that product's own description/materials data.
 */
export const PRODUCT_CARE_EL = 'Φύλαξε τη δημιουργία σε στεγνό μέρος και καθάρισέ την απαλά με στεγνό, μαλακό πανί. Απόφυγε την παρατεταμένη επαφή με νερό, αρώματα και έντονη θερμότητα, ώστε να διατηρηθεί η εμφάνισή της.';
export const PRODUCT_CARE_EN = 'Store the piece somewhere dry and clean it gently with a dry, soft cloth. Avoid prolonged contact with water, perfume and strong heat so its appearance is preserved.';

export const publicTextLanguage = (value: string, locale: PublicLocale) =>
  locale === 'en' && isGreekText(value) ? 'el' : undefined;
