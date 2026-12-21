import type {VercelRequest,VercelResponse} from '@vercel/node';
import {createClient} from '@supabase/supabase-js';
import {eventSchema} from '../src/lib/funnelValidation.js';
export default async function handler(req:VercelRequest,res:VercelResponse){
 if(req.method!=='POST')return res.status(405).end();
 try{const body=typeof req.body==='string'?JSON.parse(req.body):req.body;const p=eventSchema.safeParse(body);if(!p.success)return res.status(400).json({saved:false});
 const sb=createClient(process.env.VITE_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!);const v=p.data;
 const {error}=await sb.from('form_events').insert({form:v.form,event:v.event,step:v.step||null,visit_id:v.visit});return res.status(200).json({saved:!error});}catch{return res.status(200).json({saved:false})}
}
