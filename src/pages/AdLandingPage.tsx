import { LeadStart } from '../components/LeadStart';
// Page d'arrivée des publicités Google/Meta : pas de menu, formulaire visible
// immédiatement. Les informations sont reprises dans le formulaire complet
// (création du compte à l'envoi), et la personne est relancée si elle s'arrête.
import { useEffect } from 'react';
import { BadgeCheck, FileText, Users } from 'lucide-react';
import { rememberAcquisitionSource, sourceFromUrl } from '../utils/acquisitionSource';

const TITLE = 'Devis déménagement gratuit : 3 déménageurs vérifiés';

function setMeta(name: string, content: string) {
  let el = document.querySelector(`meta[name="${name}"]`) as HTMLMetaElement | null;
  if (!el) { el = document.createElement('meta'); el.name = name; document.head.appendChild(el); }
  el.content = content;
}

export default function AdLandingPage() {
  const city = new URLSearchParams(window.location.search).get('ville')?.slice(0, 60) || '';
  useEffect(() => {
    document.title = TITLE;
    setMeta('robots', 'noindex, follow');
    rememberAcquisitionSource(sourceFromUrl(window.location.search));
    const ld = document.createElement('script');
    ld.type = 'application/ld+json';
    ld.text = JSON.stringify({ '@context': 'https://schema.org', '@type': 'MovingCompany', name: 'TrouveTonDéménageur', url: 'https://www.trouvetondemenageur.fr', telephone: '+33189707881', areaServed: city || 'France', address: { '@type': 'PostalAddress', streetAddress: '60 rue François Ier', postalCode: '75008', addressLocality: 'Paris', addressCountry: 'FR' } });
    document.head.appendChild(ld);
    return () => { ld.remove(); setMeta('robots', 'index, follow'); };
  }, [city]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-800">
      <div className="max-w-5xl mx-auto px-4 py-5 sm:py-8 grid md:grid-cols-2 gap-6 md:gap-10 items-start">
        <div className="text-white md:pt-6">
          <img src="/logo.png" alt="TrouveTonDéménageur" className="h-9 w-auto mb-5" />
          <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight">{city ? `Déménageur à ${city}` : 'Votre déménagement, entre de bonnes mains'}</h1>
          <h2 className="mt-3 text-base sm:text-lg text-blue-100">Comparez jusqu’à 3 devis gratuits de déménageurs vérifiés. Une équipe à votre écoute, sans engagement.</h2>
          <ul className="mt-5 space-y-2.5 text-sm sm:text-base hidden md:block">
            <li className="flex gap-2"><BadgeCheck className="w-5 h-5 text-emerald-300 shrink-0" />Déménageurs vérifiés : KBIS, URSSAF et assurance contrôlés</li>
            <li className="flex gap-2"><FileText className="w-5 h-5 text-emerald-300 shrink-0" />Jusqu’à 3 devis à comparer, gratuitement</li>
            <li className="flex gap-2"><Users className="w-5 h-5 text-emerald-300 shrink-0" />Une équipe joignable au 01 89 70 78 81</li>
          </ul>
        </div>
        <LeadStart source="page_pub" />
      </div>
    </div>
  );
}
