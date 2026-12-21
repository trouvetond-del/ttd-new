// scripts/prerender-city-pages.mjs
// Exécuté après `vite build`. Génère dist/demenagement/{slug}/index.html
// pour chaque ville publiée : une vraie page HTML statique, avec le
// contenu, le <title>, la meta description, la balise canonique et le
// JSON-LD schema.org déjà présents dans le fichier -- pas injectés
// après coup en JavaScript. C'est ce qui rend la page indexable même
// par un crawler qui n'exécute pas (ou mal) le JS.
//
// Volontairement indépendant de React/react-dom/server : ce script ne
// fait QUE générer une chaîne HTML statique à partir des mêmes données
// que le composant CityPage.tsx affiche, sans exécuter le composant
// lui-même. Ça évite tout risque de SSR (hydratation, DOM manquant en
// Node, etc.) sur un chantier déjà identifié comme le plus risqué de
// cette session (rendu + routage).
//
// Le fichier statique généré et le composant React CityPage.tsx sont
// deux choses distinctes qui affichent la même information : un
// visiteur qui charge directement l'URL voit d'abord le HTML statique
// (contenu déjà là), puis React (createRoot().render(), pas
// hydrateRoot()) remplace le contenu du <div id="root"> une fois le
// bundle chargé -- pas d'hydratation, donc pas de risque de mismatch.

import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';

const SITE_URL = 'https://www.trouvetondemenageur.fr';
const DIST_DIR = path.resolve(process.cwd(), 'dist');

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('[prerender-city-pages] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY manquantes -- prerendering ignoré (le build reste valide, seules les pages villes ne seront pas pré-générées).');
  process.exit(0);
}

if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  console.error('[prerender-city-pages] dist/index.html introuvable -- lancer ce script après `vite build`.');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);
const seoContent = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'src/data/seo-content.json'), 'utf-8'));
const baseTemplate = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf-8');

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cityFaq(n) {
  return [
    [`Combien coûte un déménagement à ${n} ?`, `Le prix dépend du volume à transporter, des étages, de l'accès (ascenseur, stationnement) et de la distance. En décrivant précisément votre logement, vous recevez des devis comparables de déménageurs vérifiés, gratuits et sans engagement.`],
    [`Comment trouver un déménageur pas cher à ${n} ?`, `Comparez plusieurs devis, choisissez si possible une date en semaine ou hors fin de mois, et indiquez si vos dates sont flexibles : certains déménageurs proposent des tarifs réduits sur leurs trajets retour.`],
    [`Les déménageurs à ${n} sont-ils vérifiés ?`, `Oui. Chaque déménageur inscrit sur TrouveTonDéménageur est contrôlé : KBIS, assurance RC Pro et attestation URSSAF.`],
    [`Que se passe-t-il en cas de casse pendant mon déménagement ?`, `Des photos sont prises avant et après le déménagement. En cas de litige, elles servent de preuve pour un arbitrage neutre.`],
  ];
}

function buildHtml(city, counts, allCities = []) {
  const title = city.slug==='grenoble' ? 'Déménageur Grenoble : prix et devis gratuit' : `Déménageur à ${city.nom_ville} : devis gratuits, pros vérifiés`;
  const description = `Trouvez un déménageur vérifié à ${city.nom_ville}. ${city.intro_locale.split('.')[0]}. Devis gratuit et sans engagement en 2 minutes.`;
  const url = `${SITE_URL}/demenagement/${city.slug}`;

  const availability = `Demandez des devis pour un déménagement à ${escapeHtml(city.nom_ville)} et sa région`;
  const communeSlug = (name) => String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const communeHtml = (name) => {
    const linked = allCities.find((c) => c.slug !== city.slug && c.slug === communeSlug(name));
    return linked ? `<a href="/demenagement/${escapeHtml(linked.slug)}">${escapeHtml(name)}</a>` : escapeHtml(name);
  };

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    serviceType: 'Déménagement',
    provider: {
      '@type': 'LocalBusiness',
      name: 'TrouveTonDéménageur',
      url: SITE_URL,
      image: `${SITE_URL}/ttd-logo.png`,
    },
    areaServed: {
      '@type': 'City',
      name: city.nom_ville,
    },
    description: city.intro_locale,
  };
  const faq = cityFaq(city.nom_ville);
  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
  const faqHtml = `<div><h2>Questions fréquentes sur le déménagement à ${escapeHtml(city.nom_ville)}</h2>${faq.map(([q, a]) => `<h3>${escapeHtml(q)}</h3><p>${escapeHtml(a)}</p>`).join('')}</div>`;
  const stepsHtml = `<div><h2>Comment trouver votre déménageur à ${escapeHtml(city.nom_ville)}</h2><ol><li>Créez votre compte et décrivez votre déménagement : adresses, étages, volume.</li><li>Recevez des devis de déménageurs vérifiés de votre région.</li><li>Comparez, réservez : acompte sécurisé et contrat signé en ligne.</li></ol></div>`;
  const others = allCities.filter((c) => c.slug !== city.slug);
  const linksHtml = others.length ? `<div><h2>Déménageurs dans d'autres villes</h2><ul>${others.map((c) => `<li><a href="/demenagement/${c.slug}">Déménageur ${escapeHtml(c.nom_ville)}</a></li>`).join('')}</ul></div>` : '';

  const guide = seoContent.villes[city.slug];
  const localSeoHtml = (guide?.referencement_local || []).map((section) =>
    `<section><h2>${escapeHtml(section.titre)}</h2>${section.paragraphes.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('')}<a href="/client/quote">${escapeHtml(section.lien)}</a></section>`
  ).join('');
  const guideHtml = guide ? `<div><h2>Prix indicatifs d'un déménagement à ${escapeHtml(city.nom_ville)}</h2><table><thead><tr><th>Logement</th><th>Volume</th><th>Formule économique</th><th>Formule standard</th></tr></thead><tbody>${seoContent.prix.lignes.map((l) => `<tr><td>${escapeHtml(l.logement)}</td><td>${escapeHtml(l.volume)}</td><td>${escapeHtml(l.eco)}</td><td>${escapeHtml(l.standard)}</td></tr>`).join('')}</tbody></table><p>${escapeHtml(seoContent.prix.note)} <a href="/tarifs-demenagement-2026">Voir tous les tarifs 2026</a> · <a href="/calculateur-prix-demenagement">Calculer mon prix</a></p><h2>Préparer les accès dans les quartiers de ${escapeHtml(city.nom_ville)}</h2><ul>${guide.quartiers.map((q) => `<li>${communeHtml(q)}</li>`).join('')}</ul><h3>Conseils pour déménager à ${escapeHtml(city.nom_ville)}</h3><ul>${guide.conseils.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul></div>` : '';
  const zonesHtml = (city.zones_desservies || []).length > 0
    ? `<div><h2>Zones desservies près de ${escapeHtml(city.nom_ville)}</h2><ul>${city.zones_desservies.map((z) => `<li>${communeHtml(z)}</li>`).join('')}</ul></div>`
    : '';

  // Contenu statique minimal mais réel (pas juste des balises meta) :
  // c'est ce que verra un crawler qui n'exécute pas le JS. Le rendu
  // visuel définitif reste géré par CityPage.tsx une fois React monté.
  const staticContent = `
    <div id="root">
      <div style="max-width:56rem;margin:0 auto;padding:3rem 1.5rem;font-family:system-ui,sans-serif;">
        <h1 style="font-size:2.5rem;font-weight:800;color:#111827;margin-bottom:1.5rem;">Déménageur à ${escapeHtml(city.nom_ville)} : comparez des devis gratuits</h1>
        <p style="font-size:1.125rem;color:#4B5563;line-height:1.7;max-width:48rem;margin-bottom:2rem;">${escapeHtml(city.intro_locale)}</p>
        <p style="font-weight:600;color:#1F2937;margin-bottom:2rem;">${availability}</p>
        <a href="/client/quote" style="display:inline-block;background:#2563EB;color:white;padding:1rem 2rem;border-radius:1rem;font-weight:700;text-decoration:none;">Obtenir mon devis pour ${escapeHtml(city.nom_ville)}</a>
        ${localSeoHtml}
        ${guideHtml}
        ${stepsHtml}
        ${zonesHtml}
        ${faqHtml}
        ${linksHtml}
      </div>
    </div>`;

  let html = baseTemplate;

  // Title
  html = html.replace(/<title>.*?<\/title>/s, `<title>${escapeHtml(title)}</title>`);
  // Meta description (peut être sur plusieurs lignes dans index.html)
  html = html.replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/>/s, `<meta name="description" content="${escapeHtml(description)}" />`);
  // Canonical
  html = html.replace(/<link rel="canonical" href="[^"]*"\s*\/>/, `<link rel="canonical" href="${url}" />`);
  // Open Graph principaux
  html = html.replace(/<meta property="og:url" content="[^"]*"\s*\/>/, `<meta property="og:url" content="${url}" />`);
  html = html.replace(/<meta property="og:title" content="[^"]*"\s*\/>/, `<meta property="og:title" content="${escapeHtml(title)}" />`);
  html = html.replace(/<meta property="og:description" content="[^"]*"\s*\/>/, `<meta property="og:description" content="${escapeHtml(description)}" />`);

  // JSON-LD ajouté juste avant </head>
  html = html.replace('</head>', `  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>\n  <script type="application/ld+json">${JSON.stringify(faqLd)}</script>\n  </head>`);

  // Contenu statique : remplace le <div id="root"></div> vide
  html = html.replace('<div id="root"></div>', staticContent);

  return html;
}

async function main() {
  const { data: cities, error } = await supabase
    .from('city_pages')
    .select('slug, nom_ville, departement, intro_locale, zones_desservies')
    .eq('statut', 'published');

  if (error) {
    console.error('[prerender-city-pages] Erreur chargement city_pages:', error.message);
    process.exit(1);
  }
  if (!cities || cities.length === 0) {
    console.log('[prerender-city-pages] Aucune ville publiée, rien à générer.');
    return;
  }

  const { data: movers } = await supabase
    .from('movers_with_privacy')
    .select('city, coverage_type, activity_departments')
    .eq('verification_status', 'verified')
    .eq('is_active', true);

  let generated = 0;
  for (const city of cities) {
    const local = (movers || []).filter(
      (m) => (m.city || '').trim().toLowerCase() === city.nom_ville.trim().toLowerCase()
    ).length;
    const regional = (movers || []).filter(
      (m) =>
        m.coverage_type === 'all_france' ||
        (Array.isArray(m.activity_departments) && city.departement && m.activity_departments.includes(city.departement))
    ).length;

    const html = buildHtml(city, { local, regional }, cities);
    const outDir = path.join(DIST_DIR, 'demenagement', city.slug);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf-8');
    generated++;
    console.log(`[prerender-city-pages] Généré: /demenagement/${city.slug} (local=${local}, régional=${regional})`);
  }

  console.log(`[prerender-city-pages] ${generated} page(s) ville générée(s).`);
}

main().catch((err) => {
  // Ne fait jamais échouer le build global pour ça : le prerendering
  // est une amélioration SEO, pas une dépendance critique du parcours
  // applicatif. Si Supabase est injoignable au moment du build, le
  // reste du site continue de se déployer normalement.
  console.error('[prerender-city-pages] Erreur non bloquante, build principal non affecté:', err.message);
});
