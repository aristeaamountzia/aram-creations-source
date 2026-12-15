import { CategoryInfo, ArtItem } from './types';
import { WIX_MIGRATED_ART_ITEMS } from './wix_migrated_items';

export const CATEGORIES: CategoryInfo[] = [
  {
    id: 'jewelry',
    title: 'Jewelry',
    subtitle: 'Boutique & Wearable Creations',
    pillar: 'shop',
    pillarLabel: 'The Boutique (E-Shop)',
    description: 'Μοναδικά χειροποίητα κοσμήματα (σκουλαρίκια, κολιέ, βραχιόλια) με αληθινά άνθη, βότσαλα και ρητίνη.',
    itemCount: 8,
    coverImage: 'https://static.wixstatic.com/media/a497a5_a2b9c8e3dce5421a93c225998463eba3~mv2.jpg'
  },
  {
    id: 'sculptures',
    title: 'Sculptures',
    subtitle: 'Form, Texture & Materiality',
    pillar: 'physical',
    pillarLabel: 'Objects & Dimensional Art',
    description: 'Κυκλαδικό ειδώλιο (21x10cm) και Προτομή γυναίκας (17x20cm, 1.381g) από χαρτοπολτό, σύρμα, πηλό και χρώματα κιμωλίας.',
    itemCount: 2,
    coverImage: 'https://static.wixstatic.com/media/a497a5_3a89992d66cd42519defc49271c1f2d8~mv2.jpg'
  },
  {
    id: 'handcrafted-memories',
    title: 'Handcrafted Memories',
    subtitle: 'Keepsakes & Emotional Relics',
    pillar: 'physical',
    pillarLabel: 'Objects & Dimensional Art',
    description: 'Χειροποίητα ξύλινα μπρελόκ και ζωγραφισμένα βότσαλα από την Πάρο και τη Νάξο με 3D Mod Podge εφέ.',
    itemCount: 2,
    coverImage: 'https://static.wixstatic.com/media/a497a5_ef22ea2b5d1f43769587ab3b011c5915~mv2.png'
  },
  {
    id: 'custom-objects',
    title: 'Custom Objects',
    subtitle: 'Bespoke Artifacts & Spatial Accents',
    pillar: 'physical',
    pillarLabel: 'Objects & Dimensional Art',
    description: 'Ζωγραφισμένοι αναπτήρες, θήκες κινητών και custom κιθάρα στο χέρι με ακρυλικά και ειδικό βερνίκι.',
    itemCount: 3,
    coverImage: 'https://static.wixstatic.com/media/a497a5_e2487d2537134306977f93982fdf7a84~mv2.png'
  },
  {
    id: '3d-designs',
    title: '3D Designs',
    subtitle: 'Parametric & Digital Sculpting',
    pillar: 'digital',
    pillarLabel: 'Visual & Digital Media',
    description: 'Demon & Skull: 3D σχεδιασμός & εκτύπωση σε συνεργασία με το wood_laser_cut_gr, μελέτες με gouache & υγρό γυαλί.',
    itemCount: 2,
    coverImage: 'https://static.wixstatic.com/media/a497a5_6c225554dcee4e75bd88a5146198825c~mv2.png'
  },
  {
    id: 'drawings',
    title: 'Drawings',
    subtitle: 'Charcoal, Ink & Freehand Studies',
    pillar: 'fine-art',
    pillarLabel: 'Fine Art & Studies',
    description: 'Ελεύθερα σχέδια 50x70 σε χαρτί Schoeller (Angel, Ποσειδώνας με φύλλα χρυσού, Faces).',
    itemCount: 5,
    coverImage: 'https://static.wixstatic.com/media/a497a5_cdb716231b3845a48d4c2f5f14257e92~mv2.jpg'
  },
  {
    id: 'photography',
    title: 'Photography',
    subtitle: 'Light, Contrast & Documented Spaces',
    pillar: 'digital',
    pillarLabel: 'Visual & Digital Media',
    description: 'Φωτογραφικές σειρές: Trans (Performance art & ρευστότητα), Crime (Κόκκινο & μαύρο κοντράστ), Mysterious Girl.',
    itemCount: 3,
    coverImage: 'https://static.wixstatic.com/media/a497a5_af1160fc592444098d8b4992a25d9bcd~mv2.jpg'
  },
  {
    id: 'graphic-design',
    title: 'Graphic Design',
    subtitle: 'Identity, Typography & Editorial',
    pillar: 'digital',
    pillarLabel: 'Visual & Digital Media',
    description: 'i-Thea Αρχαία Θέατρα Ηπείρου, Human Traces, Radical Design, Branding Τμήματος Πολιτισμού, 100 Years Bauhaus, Fanzine.',
    itemCount: 6,
    coverImage: 'https://static.wixstatic.com/media/a497a5_4fd370bf36df4aa8b8937d6ec5e64c5b~mv2.jpg'
  },
  {
    id: 'art-projects',
    title: 'Art Projects',
    subtitle: 'Installations, Curated Series & Narratives',
    pillar: 'fine-art',
    pillarLabel: 'Fine Art & Studies',
    description: 'Κάτοψη Εαυτού (Γλυπτικός λαβύρινθος), Ημέρες Πανδημίας (Stop-motion installation), Παράξενη Φύση (E-waste εγκατάσταση).',
    itemCount: 3,
    coverImage: 'https://static.wixstatic.com/media/a497a5_66537e431cd6418aa7fbcdb8737ec9a0~mv2.png'
  }
];

// All precise projects migrated directly from Aristea Amountzia's Wix site
export const ART_ITEMS: ArtItem[] = WIX_MIGRATED_ART_ITEMS;
