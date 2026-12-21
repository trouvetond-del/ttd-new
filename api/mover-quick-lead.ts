import type { VercelRequest, VercelResponse } from '@vercel/node';
export default function handler(_req:VercelRequest,res:VercelResponse){return res.status(410).json({error:'Cette préinscription a été remplacée. Utilisez /mover/signup et acceptez d’être recontacté.'})}
