import { createClient } from '@supabase/supabase-js';
import { mkdir, writeFile } from 'node:fs/promises';
import { parisDate, expectedKinds, slotResult, completePosts, escapeHtml, priorities, DAILY_ARTICLES, WEEKLY_ARTICLES } from './rules.mjs';

const day = parisDate();
const site = 'https://www.trouvetondemenageur.fr';
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Configuration du contrôle indisponible');
const sb = createClient(url, key, { auth: { persistSession: false } });
const checks = [];
const add = (name,status,detail) => checks.push({name,status,detail});
async function check(name, work) {
  try { await work(); } catch { add(name,'unknown','Contrôle indisponible : aucune confirmation de bon fonctionnement.'); }
}
async function pageCheck(path) {
  const start = Date.now();
  const r = await fetch(site+path, {signal:AbortSignal.timeout(15000)});
  const text = await r.text();
  const valid = r.ok && (path.endsWith('.xml') ? /<(urlset|sitemapindex)[\s>]/.test(text) : text.length > 1000);
  add(`Page ${path}`, valid ? 'ok' : 'warning', `HTTP ${r.status}, ${Math.round((Date.now()-start)/100)/10} s. ${valid ? 'Réponse reçue ; fonctionnement après JavaScript contrôlé séparément.' : 'Réponse incorrecte ou vide.'}`);
}
for (const path of ['/', '/client/quote','/devis-rapide','/mover/signup','/blog','/calculateur-prix-demenagement','/sitemap.xml']) await check(`Page ${path}`,()=>pageCheck(path));
await check('Contrôle navigateur', async () => {
  const { readFile } = await import('node:fs/promises');
  const browser = JSON.parse(await readFile('morning-browser.json','utf8'));
  for (const item of browser) add(item.name,item.status,item.detail);
});
// GitHub delays scheduled agents by hours; dispatch any agent missing today and wait so the 9 h report reflects real output.
const gh=(p,o={})=>fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/${p}`,{...o,headers:{Authorization:`Bearer ${process.env.GITHUB_TOKEN}`,Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});
const catchUp=[];
if (process.env.GITHUB_TOKEN && process.env.GITHUB_REPOSITORY) {
  for (const w of ['seo-agent.yml','marketing-agent.yml','sea-agent.yml']) {
    try {
      const {workflow_runs:runs=[]}=await (await gh(`actions/workflows/${w}/runs?per_page=10&branch=main`)).json();
      if (runs.some(r=>parisDate(new Date(r.created_at))===day)) continue;
      const d=await gh(`actions/workflows/${w}/dispatches`,{method:'POST',body:JSON.stringify({ref:'main'})});
      catchUp.push(`${w} : ${d.ok?'lancé en rattrapage':'rattrapage refusé ('+d.status+')'}`);
    } catch { catchUp.push(`${w} : rattrapage indisponible`); }
  }
  if (catchUp.length) {
    const deadline=Date.now()+35*60000;
    while (Date.now()<deadline) {
      await new Promise(r=>setTimeout(r,30000));
      let pending=false;
      for (const w of ['seo-agent.yml','marketing-agent.yml','sea-agent.yml']) {
        try { const {workflow_runs:runs=[]}=await (await gh(`actions/workflows/${w}/runs?per_page=5&branch=main`)).json(); const t=runs.find(r=>parisDate(new Date(r.created_at))===day); if (!t || t.status!=='completed') pending=true; } catch {}
      }
      if (!pending) break;
    }
  }
}
await check('Agents GitHub', async () => {
  if (!process.env.GITHUB_TOKEN || !process.env.GITHUB_REPOSITORY) throw new Error('GitHub indisponible');
  for (const workflow of ['seo-agent.yml','marketing-agent.yml','sea-agent.yml']) {
    const r = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/actions/workflows/${workflow}/runs?per_page=10&branch=main`,{headers:{Authorization:`Bearer ${process.env.GITHUB_TOKEN}`,Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});
    if (!r.ok) { add(workflow,'unknown',`Lecture indisponible (${r.status}).`); continue; }
    const {workflow_runs:runs} = await r.json();
    const today = runs.find(r=>parisDate(new Date(r.created_at))===day);
    const last = runs[0];
    add(workflow,today?.conclusion==='success'?'ok':'warning',today ? (today.status==='completed' ? `Exécution du jour : ${today.conclusion}.` : 'Exécution du jour encore en cours.') : `Aucune exécution du jour confirmée. Dernière : ${last ? `${parisDate(new Date(last.created_at))}, ${last.conclusion || last.status}` : 'inconnue'}.`);
  }
});
await check('Studio marketing', async () => {
  // À 9 h, seul le premier post du jour est dû : la journée complète se juge sur la veille.
  const before=parisDate(new Date(Date.now()-86400000));
  const {data,error} = await sb.from('marketing_posts').select('slot_date,kind,status,body,image_urls,video_url,published_at,fb_post_id,ig_media_id').in('slot_date',[day,before]).limit(40);
  if (error) throw error;
  const today=(data||[]).filter(r=>r.slot_date===day), past=(data||[]).filter(r=>r.slot_date===before);
  const first=expectedKinds(day)[0];
  if (first) { const result=slotResult(today,first); add('Studio : premier post du jour',result.status,result.detail); }
  const due=expectedKinds(before).length, done=completePosts(past);
  if (due) add('Studio : posts de la veille',done>=due?'ok':'warning',`${done}/${due} posts complets publiés sur Facebook/Instagram hier.`);
  add('Vidéos','info','Création automatique de vidéos en pause depuis le 19 décembre 2026 (économie de crédits) : le Studio ne publie que des posts.');
});
await check('Articles du jour SEO/GEO', async () => {
  const since = new Date(Date.now()-36*3600000).toISOString();
  const {data,error}=await sb.from('articles').select('slug,created_at').eq('statut','publie').gte('created_at',since).order('created_at',{ascending:false}).limit(40);
  if (error) throw error;
  const todays=(data||[]).filter(a=>parisDate(new Date(a.created_at))===day);
  const article=todays[0];
  if (!article) { add('Articles du jour SEO/GEO','warning',`Aucun article publié aujourd’hui confirmé (objectif ${DAILY_ARTICLES}).`); return; }
  const response=await fetch(`${site}/blog/${encodeURIComponent(article.slug)}`,{signal:AbortSignal.timeout(15000)});
  const text=await response.text();
  add('Articles du jour SEO/GEO',response.ok && text.includes(article.slug) && todays.length>=DAILY_ARTICLES?'ok':'warning',`${todays.length}/${DAILY_ARTICLES} article(s) enregistré(s) aujourd’hui ; dernier contrôlé /blog/${article.slug} : HTTP ${response.status}. Qualité et citation par les IA non garanties par ce contrôle.`);
});
await check('Surveillance sécurité', async () => {
  const {data,error}=await sb.from('system_health_checks').select('status,checked_at,issues').order('checked_at',{ascending:false}).limit(1).maybeSingle();
  if (error) throw error;
  if (!data) { add('Surveillance sécurité','warning','Aucun contrôle enregistré.'); return; }
  const fresh=Date.now()-new Date(data.checked_at).getTime()<45*60000;
  const issues=Array.isArray(data.issues)?data.issues:[];
  const faults=issues.filter(i=>!i.noEmail);
  const followUps=issues.filter(i=>i.noEmail);
  const note=' Ce résultat ne constitue pas un audit complet de cybersécurité.';
  if (!fresh) add('Surveillance sécurité','warning',`Dernier contrôle trop ancien : ${data.checked_at}.`+note);
  else if (faults.length) add('Surveillance sécurité','warning',faults.map(i=>i.message).join(' ')+note);
  else add('Surveillance sécurité','ok',`Aucune panne détectée à ${data.checked_at}.`+note);
  if (followUps.length) add('Suivi des déménagements','info',followUps.map(i=>i.message).join(' '));
});
if (catchUp.length) add('Rattrapage des agents','info',`GitHub avait retardé les agents ; relancés automatiquement : ${catchUp.join(' ; ')}.`);
const problems=checks.filter(c=>['warning','unknown'].includes(c.status));
const report={day,checked_at:new Date().toISOString(),status:problems.length?'attention':'ok',checks};
const metrics={requests:null,unquoted:null,drafts:null,calcRequests:null,calcQuoted:null,articles:null,studioPublished:null,studioExpected:null};
const week=new Date(Date.now()-7*86400000).toISOString(), h48=Date.now()-48*3600000;
try {
  const {data,error}=await sb.from('quote_requests').select('id,created_at,is_draft,acquisition_source').is("deleted_at", null).gte('created_at',week).limit(1000);
  if (error) throw error;
  const full=(data||[]).filter(r=>!r.is_draft); metrics.requests=full.length; metrics.drafts=(data||[]).length-full.length;
  const ids=full.map(r=>r.id); const quoted=new Set();
  for (let i=0;i<ids.length;i+=200){const {data:q,error:e}=await sb.from('quotes').select('quote_request_id').in('quote_request_id',ids.slice(i,i+200)); if(e) throw e; (q||[]).forEach(x=>quoted.add(x.quote_request_id));}
  metrics.unquoted=full.filter(r=>!quoted.has(r.id)&&new Date(r.created_at).getTime()<h48).length;
  const calc=full.filter(r=>r.acquisition_source==='calculateur'); metrics.calcRequests=calc.length; metrics.calcQuoted=calc.filter(r=>quoted.has(r.id)).length;
} catch { metrics.requests=metrics.unquoted=metrics.drafts=metrics.calcRequests=metrics.calcQuoted=null; }
try { const {count,error}=await sb.from('articles').select('slug',{count:'exact',head:true}).eq('statut','publie').gte('created_at',week); if(error) throw error; metrics.articles=count; } catch {}
try {
  const days=Array.from({length:7},(_,i)=>parisDate(new Date(Date.now()-(i+1)*86400000)));
  metrics.studioExpected=days.reduce((n,d)=>n+expectedKinds(d).length,0);
  const {count,error}=await sb.from('marketing_posts').select('kind',{count:'exact',head:true}).in('slot_date',days).eq('status','published').in('kind',['article_client','article_mover']); if(error) throw error; metrics.studioPublished=count;
} catch {}
const prio=priorities(metrics,problems);
const advice=[...prio.list, ...(prio.unknown.length?[`Données non lisibles ce matin (${prio.unknown.join(', ')}) : priorités calculées sans elles.`]:[])];
const fmt=v=>v==null?'non mesuré':v;
const summary=`<h3>Bilan 7 jours</h3><ul><li>Articles SEO/GEO publiés : ${fmt(metrics.articles)} / ${WEEKLY_ARTICLES}</li><li>Posts du Studio publiés (vidéos en pause) : ${fmt(metrics.studioPublished)} / ${fmt(metrics.studioExpected)}</li><li>Demandes complètes : ${fmt(metrics.requests)} — sans devis après 48 h : ${fmt(metrics.unquoted)} — inachevées : ${fmt(metrics.drafts)}</li><li>Calculateur : ${fmt(metrics.calcRequests)} demande(s), ${fmt(metrics.calcQuoted)} avec devis</li></ul>`;
const html=`<p>Contrôle du ${escapeHtml(day)}, prévu à 9 h, heure de Paris.</p><p><b>${problems.length ? `${problems.length} point(s) à vérifier` : 'Aucun problème détecté dans les contrôles réalisés'}</b></p><ul>${checks.map(c=>`<li><b>${escapeHtml(c.name)} — ${escapeHtml(c.status)}</b> : ${escapeHtml(c.detail)}</li>`).join('')}</ul>${summary}<h3>Vos 3 priorités du jour</h3><ol>${advice.map(a=>`<li>${escapeHtml(a)}</li>`).join('')}</ol><p>Les contrôles de connexion authentifiée, paiements réels, délivrabilité des autres emails et visibilité Meta ne sont pas couverts. Aucun paiement ni achat publicitaire n’a été déclenché.</p><p>L’équipe Trouve Ton Déménageur<br>www.trouvetondemenageur.fr</p>`;
await mkdir('morning-report',{recursive:true});
await writeFile('morning-report/report.json',JSON.stringify(report,null,2));
await writeFile('morning-report/report.html',html);
const {data:secret,error:secretError}=await sb.from('agent_secrets').select('secret').eq('name','cron').maybeSingle();
if (secretError || !secret?.secret) throw new Error('Rapport enregistré, envoi email non disponible');
const response=await fetch(`${url}/functions/v1/agent-sea-email`,{method:'POST',headers:{'Content-Type':'application/json','x-agent-secret':secret.secret},body:JSON.stringify({title:`Agent sécurité — bilan du matin ${day} : ${report.status}`,html,morning_day:day}),signal:AbortSignal.timeout(30000)});
if (!response.ok) throw new Error(`Rapport enregistré, email non confirmé (${response.status})`);
const result=await response.json();
if (!result.email_accepted) throw new Error('Rapport enregistré, acceptation email non confirmée');
console.log(`Rapport ${day} : ${report.status}, email accepté par le service d’envoi (réception non garantie).`);
