import { LeadStart } from '../components/LeadStart';
import { Link } from 'react-router-dom';
export function QuickLeadPage(){return <main className="min-h-screen bg-slate-50 px-4 py-8"><Link to="/" className="mb-6 block text-blue-700">Retour à l’accueil</Link><h1 className="mb-6 text-center text-3xl font-bold">Devis rapide : demande de rappel</h1><LeadStart source="devis_rapide"/></main>}
