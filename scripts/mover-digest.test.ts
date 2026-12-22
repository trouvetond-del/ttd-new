import {describe,test,expect} from 'bun:test';
import {parisClock,reminderDue,digestAlreadySent,coverageMatches,PARTNER_OUTREACH_PAUSED,DEFERRED_OPPORTUNITY_TYPES} from '../supabase/functions/_shared/mover-digest-rules.ts';
import {buildMoverDigestEmail} from '../supabase/functions/_shared/mover-quote-email.ts';
describe('récapitulatif approuvé',()=>{
 test('18 h Paris en été et en hiver',()=>{expect(parisClock(new Date('2026-12-22T17:00:00Z')).hour).toBe(18);expect(parisClock(new Date('2026-07-22T16:00:00Z')).hour).toBe(18);expect(parisClock(new Date('2026-12-22T16:00:00Z')).hour).toBe(17)});
 test('un seul email par jour toutes demandes confondues',()=>{expect(digestAlreadySent(['2026-12-22T08:00:00Z'],new Date('2026-12-22T17:00:00Z'))).toBe(true);expect(digestAlreadySent(['2026-12-21T17:00:00Z'],new Date('2026-12-22T17:00:00Z'))).toBe(false)});
 test('première présentation puis rappel seulement à 48 h',()=>{const n=new Date('2026-12-22T17:00:00Z');expect(reminderDue([],n)).toBe(true);expect(reminderDue(['2026-12-20T17:00:00Z'],n)).toBe(true);expect(reminderDue(['2026-12-20T17:00:01Z'],n)).toBe(false)});
 test('deux rappels maximum après la première présentation',()=>{const n=new Date('2026-12-22T17:00:00Z');expect(reminderDue(['2026-12-16T17:00:00Z','2026-12-18T17:00:00Z'],n)).toBe(true);expect(reminderDue(['2026-12-16T17:00:00Z','2026-12-18T17:00:00Z','2026-12-20T17:00:00Z'],n)).toBe(false)});
 test('pas de déménagement hors zone ni zone vide accidentelle',()=>{expect(coverageMatches(['Lille'],'Lille','Paris')).toBe(true);expect(coverageMatches(['Lille'],'Nice','Marseille')).toBe(false);expect(coverageMatches(['Lille'],'','')).toBe(false)});
 test('les alertes automatiques de nouvelles opportunités ne sont plus individuelles',()=>{expect(DEFERRED_OPPORTUNITY_TYPES).toContain('activity_zone_new_quote');expect(DEFERRED_OPPORTUNITY_TYPES).toContain('return_trip_opportunity');expect(DEFERRED_OPPORTUNITY_TYPES).not.toContain('quote_accepted')});
 test('tous les emails aux box sont en pause',()=>expect(PARTNER_OUTREACH_PAUSED).toBe(true));
 test('les demandes sont regroupées sans données privées du client',()=>{const mail=buildMoverDigestEmail('Pro',[{reference:'TTD-123456',from_city:'Lille',to_city:'Paris',moving_date:'2027-01-03',volume_m3:25,client_name:'CLIENT_SECRET',from_address:'ADRESSE_SECRET'},{reference:'TTD-654321',from_city:'Nice',to_city:'Lyon',moving_date:'2027-01-04',volume_m3:10}]);expect(mail).toContain('TTD-123456');expect(mail).toContain('TTD-654321');expect(mail).not.toContain('CLIENT_SECRET');expect(mail).not.toContain('ADRESSE_SECRET')});
});

// Exerce le vrai handler, sans accès réseau, sans compte ni email réel.
import {readFileSync} from 'node:fs';
import * as rules from '../supabase/functions/_shared/mover-digest-rules.ts';
function harness(options: {failEmail?:boolean; quoted?:boolean; disabled?:boolean}={}) {
 const inserted: {table:string;data:any}[]=[];
 const requests=[{id:'r1',reference:'TTD-123456',from_city:'Lille',to_city:'Paris',moving_date:'2027-01-03',status:'new',is_draft:false,deleted_at:null,volume_m3:25},{id:'r2',reference:'TTD-654321',from_city:'Lille',to_city:'Lyon',moving_date:'2027-01-04',status:'new',is_draft:false,deleted_at:null,volume_m3:10}];
 const tables:Record<string,any[]>={quote_requests:requests,movers:[{id:'m1',user_id:'u1',email:'fake@example.invalid',company_name:'Pro',coverage_area:['Lille'],verification_status:'verified',is_active:true,email_notifications_enabled:!options.disabled}],quote_reminder_log:[],quotes:options.quoted?[{mover_id:'m1',quote_request_id:'r1'},{mover_id:'m1',quote_request_id:'r2'}]:[]};
 const sb={from:(table:string)=>{let rows=[...(tables[table]??[])];const chain:any={select:()=>chain,eq:(k:string,v:any)=>{rows=rows.filter(r=>r[k]===v);return chain},is:(k:string,v:any)=>{rows=rows.filter(r=>r[k]===v);return chain},in:(k:string,v:any[])=>{rows=rows.filter(r=>v.includes(r[k]));return chain},gte:()=>chain,not:()=>chain,neq:()=>chain,gt:()=>chain,order:()=>chain,insert:(data:any)=>{inserted.push({table,data});tables[table]?.push(...(Array.isArray(data)?data:[data]));return Promise.resolve({error:null})},then:(resolve:any)=>resolve({data:rows,error:null})};return chain}};
 let handler: (r:Request)=>Promise<Response> = ()=>Promise.reject('not registered');
 const source=readFileSync(new URL('../supabase/functions/send-mover-quote-reminders/index.ts',import.meta.url),'utf8').replace(/^import .*;$/gm,'');
 const js=new Bun.Transpiler({loader:'ts'}).transformSync(source);
 new Function('Deno','createClient','buildMoverDigestEmail','parisClock','reminderDue','digestAlreadySent','coverageMatches',js)({env:{get:(k:string)=>k==='SUPABASE_SERVICE_ROLE_KEY'?'test-key':k==='RESEND_API_KEY'?'test-mail-key':'https://example.invalid'},serve:(h:any)=>handler=h},()=>sb,buildMoverDigestEmail,()=>({day:'2026-12-22',hour:18}),rules.reminderDue,rules.digestAlreadySent,rules.coverageMatches);
 return {handler,inserted};
}
test('deux demandes produisent un seul email et aucun renvoi le même jour',async()=>{
 const h=harness();const original=globalThis.fetch;let calls=0;
 globalThis.fetch=async()=>{calls++;return new Response(JSON.stringify({id:'email-test'}),{status:200})};
 try {const req=()=>new Request('https://example.invalid',{method:'POST',headers:{Authorization:'Bearer test-key'},body:'{}'});expect((await (await h.handler(req())).json()).emailsSent).toBe(1);expect((await (await h.handler(req())).json()).emailsSent).toBe(0);expect(calls).toBe(1);expect(h.inserted.filter(x=>x.table==='quote_reminder_log')[0].data).toHaveLength(2)} finally{globalThis.fetch=original}
});
test('un refus email ne consomme pas les rappels',async()=>{const h=harness();const original=globalThis.fetch;globalThis.fetch=async()=>new Response('refused',{status:400});try{const res=await h.handler(new Request('https://example.invalid',{method:'POST',headers:{Authorization:'Bearer test-key'},body:'{}'}));expect(res.status).toBe(502);expect(h.inserted).toHaveLength(0)}finally{globalThis.fetch=original}});
test('un déménageur ayant répondu ne reçoit rien',async()=>{const h=harness({quoted:true});const res=await h.handler(new Request('https://example.invalid',{method:'POST',headers:{Authorization:'Bearer test-key'},body:'{"dryRun":true}'}));expect((await res.json()).eligibleDigests).toBe(0)});
test('les préférences désactivées sont respectées',async()=>{const h=harness({disabled:true});const res=await h.handler(new Request('https://example.invalid',{method:'POST',headers:{Authorization:'Bearer test-key'},body:'{"dryRun":true}'}));expect((await res.json()).eligibleDigests).toBe(0)});
test('appel anonyme refusé et bienvenue différée sans email',async()=>{const h=harness();expect((await h.handler(new Request('https://example.invalid',{method:'POST',body:'{}'}))).status).toBe(401);const res=await h.handler(new Request('https://example.invalid',{method:'POST',headers:{Authorization:'Bearer test-key'},body:'{"moverId":"m1"}'}));expect((await res.json()).deferred).toBe(true);expect(h.inserted).toHaveLength(0)});
