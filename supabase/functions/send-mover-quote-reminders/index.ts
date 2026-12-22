// Un seul récapitulatif quotidien, toutes demandes confondues, à 18 h Paris.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buildMoverDigestEmail } from "../_shared/mover-quote-email.ts";
import { parisClock, reminderDue, digestAlreadySent, coverageMatches } from "../_shared/mover-digest-rules.ts";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status,headers:{"Content-Type":"application/json"}});
Deno.serve(async req => {
  if (req.method !== "POST") return json({error:"Méthode non autorisée"},405);
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const digestSecret = Deno.env.get("MOVER_DIGEST_SECRET");
  const authorized = !!key && (req.headers.get("Authorization") === `Bearer ${key}` || (!!digestSecret && req.headers.get("x-agent-secret") === digestSecret));
  if (!authorized) return json({error:"Non autorisé"},401);
  let body: {dryRun?: boolean; moverId?: string} = {};
  try { body = await req.json(); } catch { /* cron sans corps */ }
  if (body.moverId) return json({deferred:true,reason:"daily_mover_digest",emailsSent:0});
  const now = new Date(), clock = parisClock(now);
  // Les appels de bienvenue ne contournent plus ni l'horaire ni les limites.
  if (clock.hour !== 18 && !body.dryRun) return json({skipped:"outside_daily_window",emailsSent:0});
  const sb = createClient(Deno.env.get("SUPABASE_URL")!,key);
  try {
    const {data:requests,error:rError} = await sb.from("quote_requests")
      .select("*").is("deleted_at",null).in("status",["new","assigned","quoted"])
      .eq("is_draft",false).gte("moving_date",clock.day)
      .not("from_home_size","is",null).neq("from_home_size","")
      .not("from_home_type","is",null).neq("from_home_type","")
      .not("to_home_size","is",null).neq("to_home_size","")
      .not("to_home_type","is",null).neq("to_home_type","")
      .not("volume_m3","is",null).gt("volume_m3",0).order("moving_date");
    if (rError) throw rError;
    const {data:movers,error:mError} = await sb.from("movers")
      .select("id,user_id,email,company_name,coverage_area")
      .eq("verification_status","verified").eq("is_active",true).eq("email_notifications_enabled",true);
    if (mError) throw mError;
    if (!requests?.length || !movers?.length) return json({emailsSent:0,eligibleDigests:0,dryRun:!!body.dryRun});
    let emailsSent=0, eligibleDigests=0;
    const errors: string[] = [];
    const resend = Deno.env.get("RESEND_API_KEY");
    if (!resend && !body.dryRun) throw new Error("Service email non configuré");
    for (const mover of movers) {
      if (!mover.email) continue;
      // Lire tout l'historique de ce déménageur, y compris les demandes fermées :
      // elles comptent pour la limite globale d'un email par jour.
      const {data:logs,error:lError} = await sb.from("quote_reminder_log").select("quote_request_id,sent_at").eq("mover_id",mover.id);
      if (lError) throw lError;
      if (digestAlreadySent((logs??[]).map(l=>l.sent_at),now)) continue;
      const {data:quotes,error:qError} = await sb.from("quotes").select("quote_request_id").eq("mover_id",mover.id);
      if (qError) throw qError;
      const quoted = new Set((quotes??[]).map(q=>q.quote_request_id));
      const selected = requests.filter(r=> !quoted.has(r.id)
        && coverageMatches(mover.coverage_area,r.from_city,r.to_city)
        && reminderDue((logs??[]).filter(l=>l.quote_request_id===r.id).map(l=>l.sent_at),now));
      if (!selected.length) continue;
      eligibleDigests++;
      if (body.dryRun) continue;
      // Même clé en cas de double déclenchement : le fournisseur ne renvoie pas l'email.
      const response = await fetch("https://api.resend.com/emails",{
        method:"POST",headers:{Authorization:`Bearer ${resend}`,"Content-Type":"application/json","Idempotency-Key":`mover-digest-${mover.id}-${clock.day}`},
        body:JSON.stringify({from:"TrouveTonDemenageur <noreply@trouvetondemenageur.fr>",to:[mover.email],subject:`Votre récapitulatif : ${selected.length} déménagement${selected.length>1?"s":""} disponible${selected.length>1?"s":""}`,html:buildMoverDigestEmail(mover.company_name,selected)})
      });
      if (!response.ok) { console.error("Récapitulatif refusé",response.status,await response.text());errors.push("email_refused");continue; }
      const result = await response.json();
      if (!result.id) { errors.push("email_not_confirmed");continue; }
      emailsSent++;
      const {error:saveError} = await sb.from("quote_reminder_log").insert(selected.map(r=>({quote_request_id:r.id,mover_id:mover.id,urgency:"daily_digest",sent_at:now.toISOString()})));
      if (saveError) { console.error("Historique récapitulatif",saveError.message);throw saveError; }
      // Un récapitulatif en ligne, pas une notification par demande.
      const {error:nError} = await sb.from("notifications").insert({user_id:mover.user_id,user_type:"mover",title:"Votre récapitulatif des déménagements",message:`${selected.length} demande(s) disponible(s) dans Mission.`,type:"new_quote_request",read:false});
      if (nError) console.warn("Notification récapitulatif",nError.message);
    }
    return json({emailsSent,eligibleDigests,dryRun:!!body.dryRun,errors},errors.length?502:200);
  } catch(e) { console.error("Récapitulatif quotidien",e);return json({error:"Le récapitulatif n'a pas pu être traité"},500); }
});
