import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowRight, MapPin, Shield, Star, CheckCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import seoContent from '../data/seo-content.json';

type CityGuide = { quartiers: string[]; conseils: string[]; referencement_local?: { titre: string; paragraphes: string[]; lien: string }[] };
const cityGuides = seoContent.villes as Record<string, CityGuide>;

interface CityPageData {
  slug: string;
  nom_ville: string;
  departement: string | null;
  intro_locale: string;
  zones_desservies: string[];
}

function cityFaq(n: string): [string, string][] {
  return [
    [`Combien coûte un déménagement à ${n} ?`, `Le prix dépend du volume à transporter, des étages, de l'accès (ascenseur, stationnement) et de la distance. En décrivant précisément votre logement, vous recevez des devis comparables de déménageurs vérifiés, gratuits et sans engagement.`],
    [`Comment trouver un déménageur pas cher à ${n} ?`, `Comparez plusieurs devis, choisissez si possible une date en semaine ou hors fin de mois, et indiquez si vos dates sont flexibles : certains déménageurs proposent des tarifs réduits sur leurs trajets retour.`],
    [`Les déménageurs à ${n} sont-ils vérifiés ?`, `Oui. Chaque déménageur inscrit sur TrouveTonDéménageur est contrôlé : KBIS, assurance RC Pro et attestation URSSAF.`],
    [`Que se passe-t-il en cas de casse pendant mon déménagement ?`, `Des photos sont prises avant et après le déménagement. En cas de litige, elles servent de preuve pour un arbitrage neutre.`],
  ];
}

export default function CityPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [city, setCity] = useState<CityPageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [otherCities, setOtherCities] = useState<{ slug: string; nom_ville: string }[]>([]);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (!slug) return;
    load(slug);
  }, [slug]);

  async function load(citySlug: string) {
    setLoading(true);
    const { data, error } = await supabase
      .from('city_pages')
      .select('slug, nom_ville, departement, intro_locale, zones_desservies')
      .eq('slug', citySlug)
      .eq('statut', 'published')
      .single();

    if (error || !data) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setCity(data);
    document.title = citySlug==='grenoble' ? 'Déménageur Grenoble : prix et devis gratuit' : `Déménageur à ${data.nom_ville} : devis gratuits, pros vérifiés`;
    const canonicalUrl=`https://www.trouvetondemenageur.fr/demenagement/${citySlug}`;
    let canonical=document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if(!canonical){canonical=document.createElement('link');canonical.rel='canonical';document.head.appendChild(canonical)}
    canonical.href=canonicalUrl;
    const description=`Préparez votre déménagement à ${data.nom_ville} : accès, stationnement et volume. Décrivez votre projet pour comparer les devis disponibles.`.slice(0,160);
    for(const [attr,key,value] of [['name','description',description],['property','og:title',document.title],['property','og:description',description],['property','og:url',canonicalUrl],['name','twitter:title',document.title],['name','twitter:description',description]]){
      let meta=document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);if(!meta){meta=document.createElement('meta');meta.setAttribute(attr,key);document.head.appendChild(meta)}meta.content=value;
    }
    supabase.from('city_pages').select('slug, nom_ville').eq('statut', 'published').order('nom_ville')
      .then(({ data: list }) => setOtherCities((list || []).filter((c) => c.slug !== citySlug)));

    setLoading(false);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-blue-50">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (notFound || !city) {
    navigate('/', { replace: true });
    return null;
  }

  const localSections = cityGuides[city.slug]?.referencement_local ?? [];

  const communeSlug = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const communeLink = (name: string) => otherCities.find((c) => c.slug === communeSlug(name))?.slug;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50">
      <header className="border-b border-gray-100 bg-white/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <button onClick={() => navigate('/')} className="flex items-center gap-2">
            <img src="/logo.png" alt="TrouveTonDéménageur" className="h-8 w-auto" />
            <span className="font-bold text-gray-900 hidden sm:inline">TrouveTonDéménageur</span>
          </button>
          <button
            onClick={() => navigate('/client/quote')}
            className="bg-blue-600 text-white px-5 py-2.5 rounded-xl font-semibold text-sm hover:bg-blue-700 transition-colors"
          >
            Obtenir un devis
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex items-center gap-2 text-blue-600 text-sm font-semibold mb-4">
          <MapPin className="w-4 h-4" />
          {city.departement && <span>Département {city.departement}</span>}
        </div>

        <h1 className="text-4xl md:text-5xl font-extrabold text-gray-900 mb-6 tracking-tight">
          Déménageur à {city.nom_ville} : comparez des devis gratuits
        </h1>

        <p className="text-lg text-gray-600 leading-relaxed max-w-3xl mb-8">{city.intro_locale}</p>

        <div className="bg-white rounded-2xl shadow-md border border-gray-100 p-6 mb-10 max-w-2xl">
          <div className="flex items-center gap-3">
            <CheckCircle className="w-6 h-6 text-green-600 flex-shrink-0" />
            <span className="text-gray-800 font-medium">
              Demandez des devis pour un déménagement à {city.nom_ville} et sa région
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 mb-12 text-sm text-gray-500">
          <div className="flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-blue-600" />
            KBIS, assurance RC Pro et URSSAF vérifiés
          </div>
          <div className="flex items-center gap-1.5">
            <Star className="w-4 h-4 text-blue-600" />
            Gratuit, sans engagement
          </div>
        </div>

        <div className="text-center mb-16">
          <button
            onClick={() => navigate('/client/quote')}
            className="inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-2xl font-bold text-lg hover:from-blue-700 hover:to-blue-800 transition-all duration-300 transform hover:scale-105 shadow-lg"
          >
            Obtenir mon devis pour {city.nom_ville}
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>

        {localSections.map((section) => (
          <section key={section.titre} className="border-t border-gray-100 pt-10 mb-10">
            <h2 className="text-xl font-bold text-gray-900 mb-4">{section.titre}</h2>
            {section.paragraphes.map((paragraph) => (
              <p key={paragraph} className="text-gray-600 leading-relaxed mb-4">{paragraph}</p>
            ))}
            <a href="/client/quote" className="text-blue-600 underline font-semibold">{section.lien}</a>
          </section>
        ))}

        {cityGuides[city.slug] && (
          <>
            <section className="border-t border-gray-100 pt-10">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Prix indicatifs d'un déménagement à {city.nom_ville}</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border border-gray-200 bg-white rounded-xl">
                  <thead className="bg-gray-50 text-gray-700">
                    <tr><th className="p-3">Logement</th><th className="p-3">Volume</th><th className="p-3">Formule économique</th><th className="p-3">Formule standard</th></tr>
                  </thead>
                  <tbody>
                    {seoContent.prix.lignes.map((l) => (
                      <tr key={l.logement} className="border-t border-gray-100"><td className="p-3 font-medium">{l.logement}</td><td className="p-3">{l.volume}</td><td className="p-3">{l.eco}</td><td className="p-3">{l.standard}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-gray-500 mt-2">{seoContent.prix.note} <a href="/tarifs-demenagement-2026" className="text-blue-600 underline">Voir tous les tarifs 2026</a> · <a href="/calculateur-prix-demenagement" className="text-blue-600 underline">Calculer mon prix</a></p>
            </section>
            <section className="border-t border-gray-100 pt-10 mt-10 mb-10">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Préparer les accès dans les quartiers de {city.nom_ville}</h2>
              <div className="flex flex-wrap gap-2 mb-6">
                {cityGuides[city.slug].quartiers.map((q) => (
                  communeLink(q) ?
                    <a key={q} href={`/demenagement/${communeLink(q)}`} className="bg-blue-50 text-blue-800 rounded-full px-4 py-2 text-sm underline">{q}</a> :
                    <span key={q} className="bg-blue-50 text-blue-800 rounded-full px-4 py-2 text-sm">{q}</span>
                ))}
              </div>
              <h3 className="font-semibold text-gray-900 mb-2">Conseils pour déménager à {city.nom_ville}</h3>
              <ul className="list-disc pl-6 space-y-1 text-gray-700">
                {cityGuides[city.slug].conseils.map((c) => <li key={c}>{c}</li>)}
              </ul>
            </section>
          </>
        )}

        {city.zones_desservies.length > 0 && (
          <div className="border-t border-gray-100 pt-10">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Zones desservies près de {city.nom_ville}</h2>
            <div className="flex flex-wrap gap-2">
              {city.zones_desservies.map((zone) => (
                communeLink(zone) ?
                  <a key={zone} href={`/demenagement/${communeLink(zone)}`} className="bg-white border border-gray-200 rounded-full px-4 py-2 text-sm text-gray-700 underline">{zone}</a> :
                  <span key={zone} className="bg-white border border-gray-200 rounded-full px-4 py-2 text-sm text-gray-700">{zone}</span>
              ))}
            </div>
          </div>
        )}
        <section className="border-t border-gray-100 pt-10 mt-10">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Comment trouver votre déménageur à {city.nom_ville}</h2>
          <ol className="list-decimal pl-6 space-y-2 text-gray-700">
            <li>Créez votre compte et décrivez votre déménagement : adresses, étages, volume.</li>
            <li>Recevez des devis de déménageurs vérifiés de votre région.</li>
            <li>Comparez, réservez : acompte sécurisé et contrat signé en ligne.</li>
          </ol>
        </section>

        <section className="border-t border-gray-100 pt-10 mt-10">
          <h2 className="text-xl font-bold text-gray-900 mb-6">Questions fréquentes sur le déménagement à {city.nom_ville}</h2>
          <div className="space-y-5">
            {cityFaq(city.nom_ville).map(([q, a]) => (
              <div key={q}>
                <h3 className="font-semibold text-gray-900 mb-1">{q}</h3>
                <p className="text-gray-600 leading-relaxed">{a}</p>
              </div>
            ))}
          </div>
        </section>

        {otherCities.length > 0 && (
          <section className="border-t border-gray-100 pt-10 mt-10">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Déménageurs dans d'autres villes</h2>
            <div className="flex flex-wrap gap-2">
              {otherCities.map((c) => (
                <a key={c.slug} href={`/demenagement/${c.slug}`} className="bg-white border border-gray-200 rounded-full px-4 py-2 text-sm text-gray-700 hover:border-blue-400 hover:text-blue-700">
                  Déménageur {c.nom_ville}
                </a>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
