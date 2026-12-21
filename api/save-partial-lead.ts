import type { VercelRequest,VercelResponse } from '@vercel/node';
import {createClient} from '@supabase/supabase-js';
import {leadSchema,isBot} from '../src/lib/funnelValidation.js';
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export default async function handler(req:VercelRequest,res:VercelResponse){
 res.setHeader('Cache-Control','no-store');if(req.method!=='POST')return res.status(405).json({error:'Méthode non autorisée'});
 const p=leadSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:p.error.issues[0]?.message||'Données invalides'});const v=p.data;
 if(isBot(v))return res.status(400).json({error:'Merci de réessayer après avoir rempli le formulaire.'});
 try{
 const sb=createClient(process.env.VITE_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!);
 const {data,error}=await sb.rpc('capture_consented_lead',{p_type:v.leadType,p_first:v.firstName,p_email:v.email,p_phone:v.phone,p_company:v.companyName||null,p_siret:v.siret||null,p_zone:v.zone||null,p_source:v.source});
 if(error||!data?.[0]){console.error('[capture]',error?.code);return res.status(503).json({error:'Votre contact n’a pas pu être enregistré. Réessayez ou appelez le 01 89 70 78 81.'})}
 const id=data[0].id;
 const {data:lead}=await sb.from('partial_leads').select('callback_alerted_at').eq('id',id).single();
 if(!lead?.callback_alerted_at && process.env.RESEND_API_KEY){
 const {data:admins}=await sb.from('admins').select('email');const to=(admins||[]).map(a=>a.email).filter(Boolean).sort();
 if(to.length){const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':`prospect-${id}`},body:JSON.stringify({from:'Trouve Ton Déménageur <noreply@trouvetondemenageur.fr>',to,subject:`Nouveau prospect ${v.leadType==='mover'?'déménageur':'client'} à rappeler`,html:`<p>Un prospect a accepté d’être recontacté ; son parcours n’est pas encore terminé.</p><p>${esc(v.firstName)}<br>${esc(v.companyName||'')}<br>${esc(v.phone)}<br>${esc(v.email)}<br>${esc(v.zone||'')}</p><p><a href="https://www.trouvetondemenageur.fr/admin/dashboard/analytics">Voir le suivi des inscriptions</a></p><p>L’équipe Trouve Ton Déménageur<br>01 89 70 78 81</p>`})});if(r.ok)await sb.from('partial_leads').update({callback_alerted_at:new Date().toISOString()}).eq('id',id);else console.error('[alerte]',r.status);}
 }
 return res.status(200).json({saved:true});
 }catch(e){console.error('[capture] indisponible');return res.status(503).json({error:'Enregistrement indisponible. Réessayez ou appelez le 01 89 70 78 81.'})}
}
