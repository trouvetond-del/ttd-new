// Sujets de l'agent SEO/GEO. Quatre articles par jour : 3 pour les clients (un guide, une question, un trajet)
// et 1 pour les déménageurs. Un sujet déjà traité n'est jamais repris : quand tout est épuisé, l'agent n'écrit rien.
export const CLIENT_TOPICS = [
  // Priorité (rapport SEO du 8 décembre 2026) : Nice et Angers sont en 2e page Google.
  "déménagement nice", "déménagement angers",
  "trouver un déménageur pas cher", "prix d'un déménagement", "devis déménagement gratuit",
  "comment choisir son déménageur", "déménagement petit volume", "calculer le volume de son déménagement",
  "déménagement longue distance prix", "aide au déménagement CAF", "check-list déménagement",
  "déménagement étudiant pas cher", "assurance déménagement casse", "autorisation de stationnement déménagement",
  "déménager un piano", "déménagement en hiver", "meilleure période pour déménager",
  "déménagement d'entreprise", "garde-meuble pendant un déménagement", "arnaque déménageur comment l'éviter",
  "monte-meuble déménagement prix", "déménagement sans ascenseur",
  // Plan de contenu mois 4 à 6 (ajouté le 2026-10-30)
  "déménagement Paris pas cher", "déménagement Lille devis", "déménagement Lyon prix", "déménagement Marseille devis",
  "déménagement Toulouse pas cher", "déménagement Bordeaux prix", "combien coûte un déménagement de T2",
  "combien coûte un déménagement de T3", "déménagement maison prix", "cartons de déménagement où les trouver",
  "résilier ses contrats avant de déménager", "changement d'adresse démarches", "déménagement avec des enfants",
  "déménager avec un chat ou un chien",
];

// Questions posées telles quelles aux moteurs de recherche et aux assistants IA (GEO).
export const CLIENT_QUESTIONS = [
  "comment trouver un déménageur fiable", "quel site pour comparer des devis de déménagement",
  "combien de devis demander pour un déménagement", "combien de temps à l'avance réserver un déménageur",
  "que doit contenir un devis de déménagement", "comment vérifier qu'un déménageur est déclaré",
  "quelle différence entre formule économique et formule standard de déménagement",
  "à quoi sert la lettre de voiture de déménagement", "comment remplir une déclaration de valeur de déménagement",
  "que faire si un meuble est abîmé pendant le déménagement", "faut-il verser un acompte à un déménageur",
  "comment estimer le volume en m3 d'un appartement", "combien de cartons pour un déménagement",
  "comment déménager un frigo ou une machine à laver", "comment protéger ses meubles pendant un déménagement",
  "comment déménager quand on habite au 5e étage sans ascenseur", "quand faut-il un monte-meuble pour déménager",
  "comment réduire le prix de son déménagement", "déménager en semaine ou le week-end quel est le moins cher",
  "déménager seul ou avec un déménageur que choisir", "comment déménager une personne âgée",
  "comment organiser un déménagement en un mois", "comment déménager dans une autre région",
  "qui prévenir quand on déménage", "comment déménager pour une mutation professionnelle",
  "que faire de ses meubles entre deux logements", "comment déménager un studio", "comment déménager une maison entière",
  "comment préparer ses cartons de déménagement", "comment déménager des objets fragiles",
  "que faire si le déménageur annule au dernier moment", "que faire si le prix change le jour du déménagement",
  "comment se passe un déménagement en groupage", "qu'est-ce qu'un déménagement en groupage",
  "comment déménager un bureau ou un commerce", "faut-il être présent pendant son déménagement",
  "comment déménager un aquarium ou des plantes", "comment déménager un canapé qui ne passe pas dans l'escalier",
  "comment faire un débarras avant de déménager", "comment faire démonter et remonter ses meubles par le déménageur",
];

export const MOVER_TOPICS = [
  "trouver des clients déménagement", "éviter les retours à vide", "développer son entreprise de déménagement",
  "devis déménagement comment le calculer", "plateforme pour déménageurs professionnels", "acompte déménagement sécurisé",
  "litige client déménagement", "assurance RC Pro déménageur", "rentabilité d'un camion de déménagement",
  "trouver des chantiers de déménagement", "fidéliser ses clients déménagement", "avis clients déménageur",
  // Plan de contenu mois 4 à 6
  "groupage déménagement rentabilité", "prix d'un déménageur à l'heure", "obtenir sa capacité de transport",
  "recruter des déménageurs", "assurance marchandises transportées", "basse saison déménagement trouver du travail",
  // Questions de professionnels
  "comment trouver des déménagements disponibles près de chez soi", "comment remplir son camion au retour d'un déménagement",
  "comment se protéger d'un client qui conteste une casse", "comment éviter les impayés dans le déménagement",
  "comment estimer un déménagement sans visite", "comment répondre vite à une demande de devis de déménagement",
  "comment créer une entreprise de déménagement", "quels documents un déménageur doit fournir à ses clients",
  "comment obtenir plus d'avis clients quand on est déménageur", "comment gérer une annulation de dernière minute",
  "comment louer son monte-meuble à d'autres déménageurs", "comment organiser ses chauffeurs sur plusieurs missions",
];

// Trajets entre grandes villes : recherche réelle (« déménagement paris lyon » ≈ 260 recherches/mois en France, Semrush, déc. 2026).
const ROUTE_CITIES = ["Paris", "Lyon", "Marseille", "Toulouse", "Bordeaux", "Nantes", "Lille", "Nice", "Strasbourg", "Montpellier", "Rennes"];
export const ROUTE_TOPICS = ROUTE_CITIES.flatMap((a, i) => ROUTE_CITIES.slice(i + 1).map((b) => `déménagement ${a} ${b}`));

const norm = (s) => String(s || "").trim().toLowerCase();

// Renvoie le premier sujet jamais traité, en suivant l'ordre des listes ; null quand tout est épuisé.
export function pickTopic(lists, done) {
  const seen = new Set([...done].map(norm));
  for (const list of lists) { const t = list.find((x) => !seen.has(norm(x))); if (t) return t; }
  return null;
}

// Les 4 articles du jour. `lanes` donne l'ordre de préférence des listes pour chaque article.
export function dailyPlan(cityNames = []) {
  const localClient = cityNames.map((v) => `déménageur pas cher ${v}`);
  const localMover = cityNames.map((v) => `trouver des clients déménagement ${v}`);
  return [
    { audience: "client", lanes: [CLIENT_TOPICS, CLIENT_QUESTIONS, ROUTE_TOPICS, localClient] },
    { audience: "client", lanes: [CLIENT_QUESTIONS, ROUTE_TOPICS, CLIENT_TOPICS, localClient] },
    { audience: "client", lanes: [ROUTE_TOPICS, CLIENT_QUESTIONS, CLIENT_TOPICS, localClient] },
    { audience: "mover", lanes: [MOVER_TOPICS, localMover] },
  ];
}
