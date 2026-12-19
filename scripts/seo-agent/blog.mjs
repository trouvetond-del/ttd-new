import { openaiRequest } from "../agents/ai.mjs";
// Agent SEO — articles de blog longs pour Google (table `articles`, visible sur /blog).
// Lancé par .github/workflows/seo-agent.yml. 4 articles / jour : 3 pour les clients (guide, question, trajet), 1 pour les déménageurs.
// Les sujets viennent de topics.mjs ; un sujet déjà traité n'est jamais repris.
import { createClient } from "@supabase/supabase-js";
import { pickTopic, dailyPlan } from "./topics.mjs";

const env = (k) => { const v = process.env[k]; if (!v) throw new Error(`${k} manquant`); return v; };
const sb = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const MODEL = process.env.OPENAI_MODEL || "gpt-4.1";

async function gpt(messages, json = true) {
  const result = await openaiRequest('/chat/completions', {model:MODEL,messages,temperature:0.7,...(json ? {response_format:{type:'json_object'}} : {})});
  return result.choices[0].message.content;
}

const slugify = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

export async function writeArticle(audience, lanes) {
  const { data: existing } = await sb.from("articles").select("mot_cle, titre");
  const { data: cities } = await sb.from("city_pages").select("slug, nom_ville").eq("statut", "published");
  const names = (cities || []).map((c) => c.nom_ville);
  const topic = pickTopic(lanes ?? dailyPlan(names).find((p) => p.audience === audience).lanes, (existing || []).map((a) => a.mot_cle));
  if (!topic) { console.log(`[seo-blog] Tous les sujets ${audience} sont déjà traités : rien à écrire.`); return null; }

  const cityLinks = (cities || []).slice(0, 50).map((c) => `${c.nom_ville}: /demenagement/${c.slug}`).join(", ");

  const system = `Tu es rédacteur SEO pour www.trouvetondemenageur.fr, plateforme française qui met en relation clients (particuliers et pros) et déménageurs professionnels vérifiés (KBIS, RC Pro, URSSAF).
Fonctionnement réel (n'invente rien d'autre) : le client crée un compte et décrit son déménagement (adresses, étages, volume, date) ; des déménageurs vérifiés envoient leurs devis ; acompte sécurisé ; contrat signé en ligne ; photos avant/après et arbitrage neutre en cas de casse. Inscription gratuite pour les déménageurs.
Règles : français simple, aucun chiffre inventé (pas de statistiques, pas de faux avis, pas de prix précis : donne des fourchettes seulement si elles sont prudentes et présentées comme indicatives), pas de promesse de résultat.`;
  const user = `Écris un article de blog de 900 à 1300 mots ciblant la recherche Google « ${topic} » (public : ${audience === "mover" ? "déménageurs professionnels" : "particuliers et entreprises qui déménagent"}).
Écris pour être compris et cité par Google comme par les assistants IA (ChatGPT, Perplexity, Gemini) : le premier paragraphe répond à la question en 2 ou 3 phrases complètes, compréhensibles seules ; chaque titre h2 est une question qu'une personne poserait vraiment ; chaque section commence par la réponse, puis les détails. Cite une seule fois « TrouveTonDemenageur (www.trouvetondemenageur.fr) » en décrivant factuellement ce que fait la plateforme. Pour toute règle légale ou démarche administrative, ne donne aucun délai ni montant dont tu n'es pas certain : renvoie vers service-public.fr.
Structure HTML (uniquement ces balises : h2, h3, p, ul, li, strong, a) : introduction qui répond directement à la question, 4 à 6 sections h2, une section « Questions fréquentes » avec 3 h3, une conclusion avec un lien <a href="${audience === "mover" ? "/mover/signup" : "/client/quote"}">${audience === "mover" ? "inscription gratuite déménageur" : "demander vos devis gratuits"}</a>.
Ajoute 2 ou 3 liens internes pertinents vers des pages ville parmi : ${cityLinks}.
Réponds en JSON : {"titre": "titre de 50 à 65 caractères contenant le mot-clé", "contenu": "<h2>...</h2>..."}`;

  const out = JSON.parse(await gpt([{ role: "system", content: system }, { role: "user", content: user }]));
  const titre = String(out.titre || "").trim().slice(0, 200);
  const contenu = String(out.contenu || "").replace(/```html?|```/g, "").trim();
  if (!titre || contenu.length < 3000) throw new Error(`Article trop court ou vide (${contenu.length} caractères)`);

  let slug = slugify(titre);
  if ((existing || []).some((a) => slugify(a.titre || "") === slug)) slug = `${slug}-${Date.now().toString(36)}`;

  const { error } = await sb.from("articles").upsert({
    titre, contenu, mot_cle: topic, ville: null,
    type_article: audience === "mover" ? "Guide" : (/prix|coût|cher/.test(topic) ? "Prix" : "Guide"),
    slug, statut: "publie",
  }, { onConflict: "slug" });
  if (error) throw new Error(`Insertion article : ${error.message}`);
  console.log(`[seo-blog] Publié : /blog/${slug} (« ${topic} »)`);
  return { slug, titre, topic };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  // FORCE_AUDIENCE (lancement manuel) : un seul article pour ce public. Sinon : les 4 articles du jour.
  const forced = process.env.FORCE_AUDIENCE;
  const { data: cities } = await sb.from("city_pages").select("nom_ville").eq("statut", "published");
  const plan = dailyPlan((cities || []).map((c) => c.nom_ville));
  const jobs = forced === "client" || forced === "mover" ? [plan.find((p) => p.audience === forced)] : plan;
  let published = 0, failed = 0;
  for (const job of jobs) {
    try { if (await writeArticle(job.audience, job.lanes)) published++; }
    catch (e) { failed++; console.error(`[seo-blog] Article ${job.audience} échoué :`, e?.message ?? e); }
  }
  console.log(`[seo-blog] ${published} article(s) publié(s), ${failed} échec(s).`);
  if (failed && !published) process.exit(1);
}
