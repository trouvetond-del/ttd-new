import { LeadStart } from '../components/LeadStart';
import { Link } from 'react-router-dom';
export default function MoverQuickLeadPage(){return <main className="min-h-screen bg-slate-50 px-4 py-8"><Link to="/" className="mb-6 block text-blue-700">Retour à l’accueil</Link><h1 className="mx-auto mb-6 max-w-xl text-center text-3xl font-bold">Déménageurs : recevez des demandes de clients, gratuitement</h1><LeadStart source="preinscription_demenageur" mover/></main>}

export { MoverQuickLeadPage };
