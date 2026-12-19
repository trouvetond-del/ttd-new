import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeArticleHtml, extractFaq, faqJsonLd, isHtmlArticle, dropHomeFaq } from './blog-html.mjs';

const article = `<p>Réponse directe.</p><h2>Combien ça coûte ?</h2><p>Cela <strong>dépend</strong> du volume.</p><ul><li>Volume</li></ul>
<h2>Questions fréquentes</h2><h3>Faut-il un acompte ?</h3><p>Oui, il est sécurisé.</p><h3>Qui vérifie les pros ?</h3><p>La plateforme.</p><p>KBIS et assurance.</p>
<h2>Conclusion</h2><p><a href="/client/quote">demander vos devis gratuits</a></p>`;

test('headings, lists and internal links stay readable without JavaScript', () => {
  const out = sanitizeArticleHtml(article);
  assert.match(out, /<h2>Combien ça coûte \?<\/h2>/);
  assert.match(out, /<ul><li>Volume<\/li><\/ul>/);
  assert.match(out, /<a href="\/client\/quote">/);
});
test('scripts, event handlers and outside links are removed', () => {
  const out = sanitizeArticleHtml('<p onclick="x()">a</p><script>alert(1)</script><img src=x onerror=y><a href="javascript:alert(1)">b</a><a href="https://evil.example/x">c</a><a href="//evil.example">d</a>');
  assert.equal(out, '<p>a</p><a>b</a><a>c</a><a>d</a>');
});
test('frequent questions are read from the article, up to the next section', () => {
  const faq = extractFaq(article);
  assert.deepEqual(faq, [
    { question: 'Faut-il un acompte ?', answer: 'Oui, il est sécurisé.' },
    { question: 'Qui vérifie les pros ?', answer: 'La plateforme. KBIS et assurance.' },
  ]);
  assert.equal(faqJsonLd(faq).mainEntity.length, 2);
});
test('an article without that section gets no question data', () => {
  assert.deepEqual(extractFaq('<h2>Prix</h2><h3>Détail</h3><p>x</p>'), []);
  assert.equal(faqJsonLd([]), null);
});
test('older plain-text articles are recognised', () => {
  assert.equal(isHtmlArticle('## Titre\nTexte'), false);
  assert.equal(isHtmlArticle('<h2>Titre</h2>'), true);
});
test('the home page questions are removed from other pages, and only them', () => {
  const page = `<head>\n    <!-- Structured Data - FAQ -->\n    <script type="application/ld+json">\n{"@type":"FAQPage","mainEntity":[]}\n    </script>\n  <script id="schema-faq" type="application/ld+json">{"@type":"FAQPage","mainEntity":[1]}</script>\n</head>`;
  const out = dropHomeFaq(page);
  assert.equal((out.match(/FAQPage/g) || []).length, 1);
  assert.match(out, /id="schema-faq"/);
  assert.equal(dropHomeFaq('<head></head>'), '<head></head>');
});
