import type { VercelRequest,VercelResponse } from '@vercel/node';
export default function handler(_req:VercelRequest,res:VercelResponse){return res.status(410).json({error:'Ce formulaire a été remplacé. Utilisez /devis-rapide pour un rappel ou /client/quote pour une demande complète.'})}
