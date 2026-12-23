import { getBuildHeroSnapshot, heroPosterFor, shopHeroPoster } from './hero-media';
import { DEFAULT_PORTFOLIO_DESIGN } from './portfolio-settings';
import { publicPath, type PublicLocale, type PublicSection } from './public-locale';

export const SITE_URL = 'https://aramcreationsofficial.netlify.app';
export const searchPages = {
  shop: {
    path: '/',
    title: 'Χειροποίητα κοσμήματα με αληθινά άνθη | Aram Creations',
    description: 'Χειροποίητα κολιέ, σκουλαρίκια και σετ με αληθινά άνθη σε ρητίνη. Ανακάλυψε τη συλλογή, τις κατά παραγγελία δημιουργίες και το portfolio του Aram Creations.',
    heading: 'Χειροποίητα κοσμήματα',
    // The packaged shop photo is synthetic; use the brand mark until the owner
    // chooses a real storefront image in Back Office.
    image: '/logo.png',
    imageAlt: 'Aram Creations logo',
  },
  portfolio: {
    path: '/portfolio/',
    title: 'Portfolio Χειροποίητων Κοσμημάτων & Έργων | Aram Creations',
    description: 'Δείτε έργα γλυπτικής, σχεδίου, φωτογραφίας και ψηφιακές δημιουργίες στο portfolio του Aram Creations.',
    heading: 'Portfolio',
    image: '/assets/hero/portfolio-hero-v1.jpg',
    imageAlt: 'Έργα από το portfolio Aram Creations',
  },
};

const englishPages = {
  shop: { title: 'Handmade Jewelry with Real Flowers | Aram Creations', heading: 'Handmade jewelry', description: 'Handmade necklaces, earrings and sets with real flowers preserved in clear resin. Explore the jewelry collection and custom-made pieces from Aram Creations.', imageAlt: 'Handmade jewelry by Aram Creations' },
  portfolio: { title: 'Handmade Jewelry & Art Portfolio | Aram Creations', heading: 'Portfolio', description: 'Explore sculpture, drawing, photography, and digital work in the Aram Creations portfolio.', imageAlt: 'Work from the Aram Creations portfolio' },
};

export function searchPage(section: PublicSection, locale: PublicLocale) {
  const page = searchPages[section];
  return locale === 'en' ? { ...page, ...englishPages[section], path: publicPath(locale, section) } : page;
}

export function searchStructuredData(page: typeof searchPages[keyof typeof searchPages], locale: PublicLocale = 'el') {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'OnlineStore', '@id': SITE_URL + '/#store', name: 'Aram Creations',
        url: SITE_URL + '/', logo: SITE_URL + '/logo.png', description: searchPage('shop', locale).description,
        sameAs: [
          'https://www.vinted.gr/member/231329281',
          'https://www.jamjar.gr/store/aRaM',
          'https://www.instagram.com/aram.creations/',
          'https://www.tiktok.com/@aram.creations',
          'https://www.facebook.com/share/1DmHHwXCMC/',
          'https://linktr.ee/aristeaamnt',
        ],
      },
      {
        '@type': 'WebSite', '@id': SITE_URL + '/#website', name: 'Aram Creations', url: SITE_URL + '/',
        inLanguage: ['el-GR', 'en'], publisher: { '@id': SITE_URL + '/#store' },
      },
      {
        '@type': 'CollectionPage', '@id': SITE_URL + page.path + '#page',
        url: SITE_URL + page.path, name: page.title, description: page.description, inLanguage: locale === 'el' ? 'el-GR' : 'en',
        isPartOf: { '@id': SITE_URL + '/#website' },
        primaryImageOfPage: { '@type': 'ImageObject', contentUrl: SITE_URL + page.image },
      },
    ],
  };
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));

function heroShell(portfolio: boolean, locale: PublicLocale) {
  const hero = getBuildHeroSnapshot();
  const collection = portfolio ? 'portfolio' : 'shop';
  const fallback = '/assets/hero/' + collection + '-hero-v1.jpg';
  const shopPoster = shopHeroPoster(hero.heroImageUrl);
  const poster = portfolio ? heroPosterFor(hero.portfolioHeroVideoUrl) || fallback : shopPoster.src;
  const page = searchPage(collection, locale);
  const title = escapeHtml(locale === 'en' ? page.heading : portfolio ? DEFAULT_PORTFOLIO_DESIGN.title : hero.heroTitle.trim() || page.heading);
  const description = escapeHtml(locale === 'en' ? page.description : portfolio ? DEFAULT_PORTFOLIO_DESIGN.subtitle : hero.heroSubtitle);
  const image = `<img src="${escapeHtml(poster)}" alt="" fetchpriority="high" decoding="async" />`;
  const scenePoster = portfolio ? '/aram-hero-scenes/portfolio/media/front.webp' : '/aram-hero-scenes/poster.webp';
  const desktopSource = !portfolio && shopPoster.mobile
    ? `<source media="(max-width: 767px)" srcset="${escapeHtml(shopPoster.mobile)}" />` : '';
  const posterMarkup = `<picture><source media="(max-width: 639px)" srcset="${scenePoster}" />${desktopSource}${image}</picture>`;
  const target = portfolio ? 'portfolio-catalog' : 'shop-catalog';
  const label = portfolio ? (locale === 'en' ? 'View the work' : 'Δες τα έργα')
    : (locale === 'en' ? 'Explore the collection' : 'Δες τη συλλογή');
  return `<section class="collection-hero gallery-hero gallery-hero--${collection} studio-loading-hero"><div class="collection-hero-copy"><h1 class="collection-title">${title}</h1>${description ? `<p class="collection-intro">${description}</p>` : ''}<a class="studio-primary studio-loading-action" href="#${target}">${label}</a></div><div class="collection-hero-media">${posterMarkup}</div></section>`;
}

export function initialContent(portfolio = false, locale: PublicLocale = 'el') {
  const english = locale === 'en';
  const alternate = english ? 'el' : 'en';
  const shop = publicPath(locale);
  const work = publicPath(locale, 'portfolio');
  return `<div id="root-loader"><header class="studio-loading-header"><a href="${shop}">aram.creations</a><nav aria-label="${english ? 'Main navigation' : 'Κύρια πλοήγηση'}"><a href="${shop}">Shop</a><a href="${work}">Portfolio</a><a href="${publicPath(alternate, portfolio ? 'portfolio' : 'shop')}" lang="${alternate}">${english ? 'Ελληνικά' : 'English'}</a></nav></header><main>${heroShell(portfolio, locale)}<noscript><p class="studio-noscript">${english ? 'Enable JavaScript to browse the catalog.' : 'Για τον κατάλογο ενεργοποιήστε τη JavaScript.'} <a href="mailto:aristeaamnta@gmail.com">${english ? 'Contact' : 'Επικοινωνία'}</a></p><nav class="studio-noscript-nav" aria-label="${english ? 'Site links' : 'Σύνδεσμοι ιστότοπου'}"><a href="${shop}#customer-reviews">${english ? 'Customer Reviews' : 'Αξιολογήσεις'}</a> | <a href="${shop}#artist-profile">${english ? 'About the creator' : 'Βιογραφικό'}</a> | <a href="${shop}#contact">${english ? 'Contact' : 'Επικοινωνία'}</a> | <a href="${shop}#terms">${english ? 'Terms of Use' : 'Όροι Χρήσης'}</a> | <a href="${shop}#privacy">${english ? 'Privacy Policy' : 'Πολιτική Απορρήτου'}</a> | <a href="${shop}#returns">${english ? 'Shipping and Returns' : 'Αποστολές και Επιστροφές'}</a></nav></noscript></main></div>`;
}
