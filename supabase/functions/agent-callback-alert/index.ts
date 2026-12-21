// Toutes les 10 min (8h-21h Paris) : chaque nouveau contact /devis-rapide non converti
// déclenche UNE alerte admin "à rappeler dans l'heure" (email + cloche admin).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { adminClient, escapeHtml, isAuthorizedCaller } from "../_shared/agent-utils.ts";

Deno.serve(async (req) => {
  const sb = adminClient();
  if (!(await isAuthorizedCaller(req, sb))) return new Response("Unauthorized", { status: 401 });

  const since = new Date(Date.now() - 48 * 3600_000).toISOString();
  const { data: leads, error } = await sb.from("partial_leads")
    .select("id, email, phone, first_name, last_name, company_name, zone, lead_type, created_at")
    .is("converted_at", null).is("callback_alerted_at", null)
    .gte("created_at", since).order("created_at").limit(20);
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });

  let alerted=0;
  for (const l of leads ?? []) {
    const name = [l.first_name, l.last_name].filter(Boolean).join(" ") || "Contact sans nom";
    const tel = l.phone ? `<a href="tel:${escapeHtml(l.phone)}">${escapeHtml(l.phone)}</a>` : "—";
    const key=Deno.env.get('RESEND_API_KEY');
    const {data:admins}=await sb.from('admins').select('email');const to=(admins||[]).map(a=>a.email).filter(Boolean);
    if(!key || !to.length)continue;
    const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json','Idempotency-Key':`prospect-${l.id}`},body:JSON.stringify({from:'Trouve Ton Déménageur <noreply@trouvetondemenageur.fr>',to,subject:`Prospect ${l.lead_type==='mover'?'déménageur':'client'} à rappeler`,html:`<p>Un prospect n’a pas encore terminé son parcours.</p><p>${escapeHtml(name)}<br>${tel}<br>${escapeHtml(l.email||'')}<br>${escapeHtml(l.company_name||'')}<br>${escapeHtml(l.zone||'')}</p><p><a href="https://www.trouvetondemenageur.fr/admin/dashboard/analytics">Suivi des inscriptions</a></p><p>L’équipe Trouve Ton Déménageur<br>01 89 70 78 81</p>`})});
    if(!r.ok){console.warn('Envoi refusé',r.status);continue;}
    const {error:updatedError}=await sb.from("partial_leads").update({ callback_alerted_at: new Date().toISOString() }).eq("id", l.id);
    if(!updatedError)alerted++;
  }
  return new Response(JSON.stringify({ alerted }), { headers: { "Content-Type": "application/json" } });
});
