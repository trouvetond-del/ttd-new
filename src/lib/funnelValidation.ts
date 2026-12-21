import { z } from 'zod';
export const leadSchema = z.object({
  leadType: z.enum(['client','mover']),
  firstName: z.string().trim().min(1,'Indiquez votre prénom.').max(100),
  lastName: z.string().trim().max(100).default(''),
  email: z.string().trim().email('Indiquez une adresse e-mail valide.').max(255).transform(s=>s.toLowerCase()),
  phone: z.string().trim().max(30).regex(/^(\+33|0)[1-9]\d{8}$/, 'Indiquez un numéro de téléphone français valide.'),
  companyName: z.string().trim().max(150).optional(),
  siret: z.string().regex(/^\d{14}$/).optional(),
  zone: z.string().trim().max(120).optional(),
  consent: z.literal(true, { message:'Cochez la case pour accepter d’être recontacté au sujet de votre demande.' }),
  source: z.enum(['accueil','devis_complet','devis_rapide','page_pub','preinscription_demenageur']),
  website: z.string().max(200).default(''),
  elapsed_ms: z.number().min(0).max(864000000),
}).superRefine((v,c)=>{
 if(v.leadType==='mover') {
  if(!v.companyName || !v.siret || !v.zone || v.zone.length<2) c.addIssue({code:'custom',message:'Entreprise, SIRET et zone d’intervention sont obligatoires.'});
  if(v.siret) { let sum=0; [...v.siret].forEach((d,i)=>{let n=Number(d);if(i%2===0)n*=2;if(n>9)n-=9;sum+=n}); if(sum%10 || /^(\d)\1{13}$/.test(v.siret)) c.addIssue({code:'custom',message:'Indiquez un SIRET valide.'}); }
 }
});
export function isBot(v:{website:string;elapsed_ms:number}) { return !!v.website.trim() || v.elapsed_ms<1500; }
export const FORMS=['accueil','devis_complet','devis_rapide','page_pub','preinscription_demenageur','inscription_demenageur'] as const;
export const eventSchema=z.object({form:z.enum(FORMS),event:z.enum(['start','step','abandon','submit']),step:z.string().regex(/^[a-z0-9_]{1,40}$/).optional(),visit:z.string().regex(/^[a-z0-9]{8,32}$/),consent:z.literal(true)});

export function documentDatesReady(expiry:Record<string,string>,today=new Date().toISOString().slice(0,10)) {return ['insurance','cargo_insurance','license','urssaf'].every(k=>/^\d{4}-\d{2}-\d{2}$/.test(expiry[k]||'')&&Number.isFinite(Date.parse(expiry[k]))&&new Date(expiry[k]).toISOString().slice(0,10)===expiry[k]&&expiry[k]>=today)}
