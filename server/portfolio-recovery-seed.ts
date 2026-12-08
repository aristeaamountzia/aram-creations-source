import { ART_ITEMS } from '../src/data';
import type { ArtItem } from '../src/types';

// Keep the legacy archived seed on the server for owner recovery.
export const ARCHIVED_PORTFOLIO_SEED: ArtItem = {
  "id": "drw-02",
  "title": "Architecture Design (Αρχιτεκτονικό Σχέδιο)",
  "category": "drawings",
  "categoryTitle": "Drawings",
  "year": "2024",
  "medium": "Μολύβι & γραμμική απόδοση σε χαρτί Schoeller",
  "dimensions": "50 x 70 cm",
  "description": "Ελεύθερα αρχιτεκτονικά σχέδια: Δημιουργημένα με μολύβι σε χαρτί Schoeller διαστάσεων 50x70 cm, αποτυπώνουν την καλλιτεχνική έμπνευση, την προοπτική και την ελευθερία της έκφρασης.",
  "image": "https://static.wixstatic.com/media/a497a5_545ff7e54cfd43e9932a8553109f6ccd~mv2.jpg",
  "mediaList": [
    {
      "url": "https://static.wixstatic.com/media/a497a5_545ff7e54cfd43e9932a8553109f6ccd~mv2.jpg",
      "type": "image",
      "title": "Αρχιτεκτονική προοπτική"
    },
    {
      "url": "https://static.wixstatic.com/media/a497a5_83504f80041843a48d7f82d6d7c05651~mv2.jpg",
      "type": "image",
      "title": "Λεπτομέρεια κτιριακών όγκων"
    },
    {
      "url": "https://static.wixstatic.com/media/a497a5_25b8e2446a0246a1a5fa3c9b2681844f~mv2.jpg",
      "type": "image",
      "title": "Γραμμές φυγής & βάθος"
    },
    {
      "url": "https://static.wixstatic.com/media/a497a5_bad6597a526e4492aea5fc22c1008e37~mv2.jpg",
      "type": "image",
      "title": "Σπουδή φωτισμού"
    }
  ],
  "inquiryOnly": true,
  "origin": "Aram Archive",
  "status": "Διαθέσιμο",
  "details": [
    "Χαρτί Schoeller 50x70 cm",
    "Προοπτική & Αρχιτεκτονικός χώρος",
    "Ακρίβεια γραμμής"
  ]
};

// Preserve the original seed order in catalog backups.
export const PORTFOLIO_RECOVERY_SEED = [
  ...ART_ITEMS.slice(0, 10),
  ARCHIVED_PORTFOLIO_SEED,
  ...ART_ITEMS.slice(10),
];
