import type {VercelRequest,VercelResponse} from '@vercel/node';
export default function handler(_req:VercelRequest,res:VercelResponse){res.setHeader('Cache-Control','public, max-age=3600');res.setHeader('Location','/blog/demenagement-petit-volume-prix-guide-complet-des-tarifs-et-solutions-2026');res.status(301).end()}
