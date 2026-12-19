// Mise en page des articles dans le HTML servi sans JavaScript (Google et robots des assistants IA).
// On garde les titres, listes et liens de l'article, et on en tire les questions fréquentes.
const ALLOWED = new Set(['h2', 'h3', 'p', 'ul', 'ol', 'li', 'strong', 'em', 'a']);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = (s) => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

export const isHtmlArticle = (content) => /<(h2|p)[\s>]/i.test(String(content || ''));

// Seuls les liens vers le site lui-même sont gardés ; tout autre attribut ou balise est retiré.
const safeHref = (href) => (/^\/(?!\/)[^\s"'<>]*$/.test(href) || /^https:\/\/www\.trouvetondemenageur\.fr(\/[^\s"'<>]*)?$/.test(href) ? href : null);

export function sanitizeArticleHtml(content) {
  return String(content || '')
    .replace(/<(script|style|iframe|object)[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g, (tag, name, attrs) => {
      const n = name.toLowerCase();
      if (!ALLOWED.has(n)) return '';
      if (tag.startsWith('</')) return `</${n}>`;
      if (n !== 'a') return `<${n}>`;
      const href = safeHref((attrs.match(/href\s*=\s*"([^"]*)"/i) || attrs.match(/href\s*=\s*'([^']*)'/i) || [])[1] || '');
      return href ? `<a href="${esc(href)}">` : '<a>';
    })
    .replace(/<(?![/a-z])/gi, '&lt;');
}

// Questions de la section « Questions fréquentes » : chaque h3 et le texte jusqu'au titre suivant.
export function extractFaq(content) {
  const html = String(content || '');
  const start = html.search(/<h2[^>]*>[^<]*(questions?\s+fr[ée]quentes?|faq)[^<]*<\/h2>/i);
  if (start < 0) return [];
  const after = html.slice(start).replace(/^<h2[\s\S]*?<\/h2>/i, '');
  const section = after.split(/<h2[\s>]/i)[0];
  const out = [];
  const re = /<h3[^>]*>([\s\S]*?)<\/h3>([\s\S]*?)(?=<h3[\s>]|$)/gi;
  let m;
  while ((m = re.exec(section))) {
    const question = plain(m[1]), answer = plain(m[2]);
    if (question && answer) out.push({ question, answer });
  }
  return out;
}

export function faqJsonLd(faq) {
  if (!faq.length) return null;
  return { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })) };
}

// Le modèle de page porte les questions fréquentes de l'accueil : on les retire des autres pages,
// qui ne les affichent pas (ou déclarent déjà les leurs).
export function dropHomeFaq(html) {
  return String(html).replace(/[ \t]*<!-- Structured Data - FAQ -->\s*<script type="application\/ld\+json">[\s\S]*?<\/script>\n?/, '');
}
