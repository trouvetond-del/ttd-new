// api/sitemap.ts - Vercel Serverless Function
// Place ce fichier dans /api/sitemap.ts à la racine du projet

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.VITE_SUPABASE_URL!,
  process.env.VITE_SUPABASE_ANON_KEY!
);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const { data: articles } = await supabase
    .from('articles')
    .select('slug, created_at')
    .eq('statut', 'publie')
    .order('created_at', { ascending: false });

  const { data: cityPages } = await supabase
    .from('city_pages')
    .select('slug, updated_at')
    .eq('statut', 'published');

  const baseUrl = 'https://www.trouvetondemenageur.fr';

  const staticPages = [
    { url:'/legal/mentions',priority:'0.3',changefreq:'yearly' },
    { url:'/legal/sales-terms',priority:'0.3',changefreq:'yearly' },
    { url: '/', priority: '1.0', changefreq: 'weekly' },
    { url: '/devis-rapide', priority: '0.95', changefreq: 'weekly' },
    { url: '/blog', priority: '0.9', changefreq: 'daily' },
    { url: '/guide-demenagement', priority: '0.7', changefreq: 'monthly' },
    { url: '/tarifs-demenagement-2026', priority: '0.85', changefreq: 'monthly' },
    { url: '/calculateur-prix-demenagement', priority: '0.85', changefreq: 'monthly' },
    { url: '/calculateur-volume', priority: '0.8', changefreq: 'monthly' },
    { url: '/faq', priority: '0.6', changefreq: 'monthly' },
    { url: '/pricing', priority: '0.6', changefreq: 'monthly' },
    { url: '/about', priority: '0.5', changefreq: 'monthly' },
    { url: '/contact', priority: '0.5', changefreq: 'monthly' },
    { url: '/technology', priority: '0.4', changefreq: 'monthly' },
    { url: '/mover/signup', priority: '0.6', changefreq: 'monthly' },
  ];
  const validSlug = (s: unknown): s is string =>
    typeof s === 'string' && s.trim() !== '' && s !== 'null' && s !== 'undefined';

  const cityPageEntries = (cityPages || []).filter(c => validSlug(c.slug)).map(c => ({
    url: `/demenagement/${c.slug}`,
    priority: '0.9',
    changefreq: 'weekly',
    lastmod: c.updated_at?.split('T')[0],
  }));

  const articlePages = (articles || []).filter(a => validSlug(a.slug) && a.slug!=='demenagement-petit-volume-solutions-conseils-et-devis-en-ligne').map(a => ({
    url: `/blog/${a.slug}`,
    priority: '0.8',
    changefreq: 'monthly',
    lastmod: a.created_at?.split('T')[0],
  }));

  const allPages = [...staticPages, ...cityPageEntries, ...articlePages];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allPages.map(page => `  <url>
    <loc>${baseUrl}${page.url}</loc>
    ${page.lastmod ? `<lastmod>${page.lastmod}</lastmod>` : ''}
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>
  </url>`).join('\n')}
</urlset>`;

  res.setHeader('Content-Type', 'application/xml');
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate');
  res.status(200).send(xml);
}
