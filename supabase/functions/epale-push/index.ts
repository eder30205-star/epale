import { isAllowedPushEndpoint } from "../_shared/push-endpoint.ts";
import { isInternal } from "../_shared/internal-auth.ts";
// supabase/functions/epale-push/index.ts
// Envía la notificación push al celular cuando se crea una fila en public.notifications.
// La llama un trigger de la base (ver supabase/sql/epale-push.sql) con { id } de la notificación.
// El texto se arma aquí, a partir de la notificación guardada: nadie puede mandar textos inventados.
// Secrets necesarios: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (Edge Functions → Secrets).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

function armar(n: any): { title: string; body: string; url: string } | null {
  const quien = String(n.from_name ?? "Alguien").slice(0, 80);
  const ref = n.post_id ? String(n.post_id) : "";
  switch (n.type) {
    case "mensaje": return { title: "Épale 💬", body: `${quien} te envió un mensaje`, url: ref ? `/?chat=${ref}` : "/" };
    case "comment": return { title: "Épale", body: `${quien} comentó en tu post`, url: ref ? `/?post=${ref}` : "/" };
    case "like": return { title: "Épale", body: `A ${quien} le gustó tu post ❤️`, url: ref ? `/?post=${ref}` : "/" };
    case "follow": return { title: "Épale", body: `${quien} empezó a seguirte`, url: "/" };
    case "pana_alerta": return { title: "Pana 🤖", body: quien, url: /^\d+$/.test(ref) ? `/?post=${ref}` : "/" };
    case "welcome": return null;
    default: return { title: "Épale", body: quien, url: "/" };
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({error:"Método no permitido"},405);
  if (!isInternal(req)) return json({error:"No autorizado"},401);
  try {
    const pub = Deno.env.get("VAPID_PUBLIC_KEY"), priv = Deno.env.get("VAPID_PRIVATE_KEY");
    if (!pub || !priv) return json({ error: "Faltan las claves VAPID" }, 503);
    webpush.setVapidDetails("mailto:hola@epaleapp.online", pub, priv);

    const { id } = await req.json().catch(() => ({}));
    if (!id) return json({ error: "Falta id" }, 400);

    const {data:n,error:claimError}=await sb.rpc("epale_claim_push",{p_id:String(id)}).maybeSingle();
    if(claimError) throw claimError;
    if(!n) return json({ok:true,nada:true});
    const msg=armar(n);
    const finish=async (state:string,delivered=false)=>{
      const {error}=await sb.from("notifications").update({
        push_state:state,push_claim_until:null,
        push_next_attempt_at:state==="queued"?new Date(Date.now()+60_000*Math.min(15,2**n.push_attempts)).toISOString():null,
        ...(delivered?{push_enviado_at:new Date().toISOString()}:{}),
      }).eq("id",n.id).eq("push_attempts",n.push_attempts);
      if(error) throw error;
    };
    if(!msg){await finish("skipped");return json({ok:true,omitida:true});}
    const {data:subs,error:subError}=await sb.from("push_subscriptions").select("id,subscription").eq("user_id",n.user_id).limit(10);
    if(subError) throw subError;
    const {data:previous,error:deliveryError}=await sb.from("epale_push_delivery").select("subscription_id,result").eq("notification_id",String(n.id));
    if(deliveryError) throw deliveryError;
    const done=new Map((previous??[]).map((x:any)=>[String(x.subscription_id),x.result]));
    let delivered=(previous??[]).some((x:any)=>x.result==="delivered"), retry=false, enviadas=0;
    for(const s of subs??[]){
      if(done.has(String(s.id))) continue;
      let sub:any;
      try{sub=typeof s.subscription==="string"?JSON.parse(s.subscription):s.subscription;}catch{continue;}
      if(!isAllowedPushEndpoint(sub?.endpoint)) continue;
      let status="delivered";
      try{
        await webpush.sendNotification(sub,JSON.stringify(msg),{TTL:60*60*24,timeout:8000});
        enviadas++;delivered=true;
      }catch(e:any){
        if([404,410].includes(e?.statusCode)){
          await sb.rpc("borrar_push",{p_endpoint:sub.endpoint});
          status="skipped";
        }else{retry=true;continue;}
      }
      const {error}=await sb.from("epale_push_delivery").upsert({notification_id:String(n.id),subscription_id:String(s.id),result:status});
      if(error) throw error;
    }
    const state=retry&&n.push_attempts<5?"queued":delivered?"delivered":retry?"failed":"skipped";
    await finish(state,state==="delivered");
    return json({ok:true,enviadas,estado:state});
  } catch (e) {
    console.error(e);
    return json({ error: "Error interno" }, 500);
  }
});
