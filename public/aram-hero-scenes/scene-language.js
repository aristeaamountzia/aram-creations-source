(() => {
globalThis.aramGuitarInstruction = (locale, muted, alternate, fallback) => {
  if (muted) return locale === 'en' ? 'Enable sound and touch the strings.' : 'Ενεργοποίησε τον ήχο και άγγιξε τις χορδές.';
  if (alternate) return locale === 'en' ? 'Flowers, trees and a snow-covered mountain appear around them.' : 'Γύρω τους εμφανίζονται άνθη, δέντρα κι ένα χιονισμένο βουνό.';
  if (locale === 'en' && fallback === 'Πέρασε το δάχτυλό σου πάνω από τις χορδές για να τις ακούσεις.') return 'Move your finger over the strings to hear them.';
  return fallback;
};
globalThis.aramSceneProgress = (locale, kind, index, seconds, total, greek) => {
  if (locale !== 'en') return greek;
  const stages = kind === 'guitar'
    ? ['Colour on the strings', 'White primer', 'The sketch', 'Red and blue', 'Raised gold', 'Varnish', 'The guitar']
    : ['The natural flower', 'Drying', 'Clear resin', 'Under UV light', 'Drops and pearls', 'The orchid'];
  return `${stages[index] || ''} · ${Math.floor(seconds)}${kind === 'guitar' ? ` of ${total}` : ''} seconds`;
};
if(document.documentElement.lang !== "en" && new URLSearchParams(location.search).get("lang") !== "en")return;
const isGuitar = Boolean(document.getElementById('guitar'));
const discover = document.querySelector('.discover');
if (discover) discover.href = isGuitar ? '/en/portfolio/#portfolio-catalog' : '/en/#shop-catalog';
document.documentElement.lang="en";
document.title = isGuitar ? 'Painted guitar · ARAM Creations' : 'Orchid · ARAM Creations';
const canvas = document.querySelector('canvas');
if(canvas) canvas.setAttribute('aria-label', isGuitar ? 'Painted guitar. Drag or use arrow keys to rotate; use keys 1 to 6 for the strings, 0 to reset and space to pause.' : 'Interactive orchid. Drag or use arrow keys to rotate; press Enter to touch a petal and space to pause.');
const stagesNav = document.querySelector('.timeline nav'); if(stagesNav) stagesNav.setAttribute('aria-label','Creation stages');
const labels={"Το φυσικό άνθος":"The natural flower","Άγγιξε ένα πέταλο για να το δεις να λυγίζει.":"Touch a petal to see it bend.","Η αποξήρανση":"Drying","Οι κόκκοι του silica gel στηρίζουν τα εύθραυστα πέταλα.":"Silica gel supports the delicate petals.","Υγρό γυαλί":"Clear resin","Η διάφανη ρητίνη απλώνεται πάνω στις νευρώσεις.":"Clear resin is applied over the petals.","Στο φως UV":"Under UV light","Η ρητίνη σκληραίνει και το άνθος κρατά το σχήμα του.":"The resin cures and the flower keeps its shape.","Σταγόνες και πέρλες":"Drops and pearls","Σταγόνες ρητίνης στερεώνονται σε λεπτές πετονιές.":"Resin drops are attached to fine lines.","Η ορχιδέα":"The orchid","Ένα αληθινό άνθος γίνεται κολιέ.":"A real flower becomes a necklace.","Άνθος":"Flower","Ρητίνη":"Resin","Πέρλες":"Pearls","Κολιέ":"Necklace","Χρώμα στις χορδές":"Colour on the strings","Ζωγραφική στο χέρι σε κλασική κιθάρα.":"Hand painting on a classical guitar.","Λευκό αστάρι":"White primer","Το λευκό primer απλώνεται πάνω στο ξύλο.":"White primer is applied before sketching.","Το σκίτσο":"The sketch","Στη λευκή βάση, το μολύβι σκιαγραφεί πρόσωπα και άνθη.":"Faces and flowers are sketched on the white base.","Κόκκινο και μπλε":"Red and blue","Τα δύο πρόσωπα παίρνουν μορφή με ακρυλικά χρώματα.":"The two faces take shape in acrylic paint.","Ανάγλυφο χρυσό":"Raised gold","Οι χρυσές γραμμές προεξέχουν ελάχιστα και πιάνουν το φως.":"Subtly raised gold lines catch the light.","Το βερνίκι":"Varnish","Ένα διάφανο πέρασμα προστατεύει τη ζωγραφική.":"A clear coat protects the painting.","Η κιθάρα":"The guitar","Πέρασε το δάχτυλό σου πάνω από τις χορδές για να τις ακούσεις.":"Move your finger over the strings to hear them.","Αρχή":"Start","Αστάρι":"Primer","Σκίτσο":"Sketch","Χρώμα":"Colour","Χρυσό":"Gold","Βερνίκι":"Varnish","Κιθάρα":"Guitar","ΑΝΑΚΑΛΥΨΤΕ":"DISCOVER","ΔΕΙΤΕ ΤΗ ΣΥΛΛΟΓΗ":"VIEW THE COLLECTION","ΔΕΙΤΕ ΤΑ ΕΡΓΑ":"VIEW THE WORK","Επαναφορά":"Reset","Κοντινό":"Close-up","Συνέχεια":"Play","Παύση":"Pause","Επανάληψη":"Replay","Ενεργοποίηση ήχου":"Enable sound","Σίγαση":"Mute","Πορεία της δημιουργίας":"Creation progress","Προβολή ολόκληρης της κιθάρας":"Show the whole guitar","Ολόκληρη η κιθάρα":"Whole guitar","Κοντινό στο σώμα":"Close-up of the body"};
function translate(){for(const el of document.querySelectorAll("#caption,#line,[data-step],.discover,#reset,#zoom,#play,#sound,#sound-label,#fit,#time")){for(const n of el.childNodes){if(n.nodeType===3){const v=n.nodeValue.trim();if(labels[v])n.nodeValue=n.nodeValue.replace(v,labels[v]);}}for(const a of ["aria-label","title"]){const v=el.getAttribute(a);if(labels[v])el.setAttribute(a,labels[v]);}}}
new MutationObserver(translate).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["aria-label","title"]});translate();
})();
