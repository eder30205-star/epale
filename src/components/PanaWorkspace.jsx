import React, { useEffect, useState } from "react";
export default function PanaWorkspace({supabase,theme:C,onClose}) {
  const [tasks,setTasks]=useState([]),[title,setTitle]=useState(""),[date,setDate]=useState("");
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[admin,setAdmin]=useState(false);
  const [reports,setReports]=useState([]),[evaluations,setEvaluations]=useState([]);
  const [tab,setTab]=useState("tasks");
  const button={padding:10,border:"1px solid "+C.border,borderRadius:10,background:C.card,color:C.text,cursor:"pointer"};
  async function load() {
    const {data,error}=await supabase.from("pana_os_reminders").select("id,title,due_at,status").order("due_at").limit(100);
    if(error) throw Error("Mis tareas aún no está disponible. Inténtalo más tarde.");
    setTasks(data??[]);
  }
  useEffect(()=>{
    load().catch(e=>setError(e.message));
    supabase.rpc("pana_es_admin").then(({data})=>setAdmin(data===true)).catch(()=>{});
  },[supabase]);
  async function loadAdmin() {
    const [r,e]=await Promise.all([
      supabase.from("epale_reports").select("id,post_id,reason,status,created_at").eq("status","pending").order("created_at").limit(100),
      supabase.from("pana_os_evaluations").select("*").order("day",{ascending:false}).limit(30)
    ]);
    if(r.error||e.error) throw Error("No se pudo cargar la revisión.");
    setReports(r.data??[]);setEvaluations(e.data??[]);
  }
  const action=async fn=>{if(busy)return;setBusy(true);setError("");try{await fn();}catch(e){setError(e.message||"No se pudo completar.");}finally{setBusy(false);}};
  async function create(e) {
    e.preventDefault();
    await action(async()=>{
      const due=new Date(date);
      if(!title.trim()||Number.isNaN(due.getTime())||due<=new Date()) throw Error("Escribe un recordatorio y una fecha futura.");
      const {error}=await supabase.rpc("pana_os_create_reminder",{p_title:title.trim(),p_due_at:due.toISOString()});
      if(error)throw Error(error.message);
      setTitle("");setDate("");await load();
    });
  }
  return <section aria-label="PANA OS" style={{position:"absolute",inset:0,zIndex:10,background:C.bg,color:C.text,overflowY:"auto",padding:16}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}>
      <h2 style={{margin:0}}>PANA OS · Mis tareas</h2><button style={button} onClick={onClose}>Cerrar</button>
    </div>
    <p style={{fontSize:13,color:C.muted}}>Recordatorios privados. Pana te avisa en Épale cuando llegue la hora; la entrega push depende de tu dispositivo.</p>
    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
      <button style={button} onClick={()=>{setTab("tasks");action(load);}}>Mis tareas</button>
      {admin&&<button style={button} onClick={()=>{setTab("admin");action(loadAdmin);}}>Protección y mejoras</button>}
    </div>
    {error&&<p role="alert" style={{color:C.red}}>{error}</p>}
    {tab==="tasks"?<>
      <form onSubmit={create} style={{display:"grid",gap:10,margin:"18px 0"}}>
        <label>Recordatorio<input required maxLength={200} value={title} onChange={e=>setTitle(e.target.value)} style={{...button,width:"100%",boxSizing:"border-box"}}/></label>
        <label>Fecha y hora local<input required type="datetime-local" value={date} onChange={e=>setDate(e.target.value)} style={{...button,width:"100%",boxSizing:"border-box"}}/></label>
        <button disabled={busy} style={{...button,background:"#ffcc00",color:"#111"}}>Programar recordatorio</button>
      </form>
      {tasks.length===0&&<p>No hay recordatorios para mostrar.</p>}
      {tasks.map(t=><article key={t.id} style={{background:C.card,border:"1px solid "+C.border,borderRadius:12,padding:12,marginBottom:8}}>
        <strong>{t.title}</strong><p style={{fontSize:13}}>{new Date(t.due_at).toLocaleString()} · {({pending:"Pendiente",sent:"Avisado",cancelled:"Cancelado"})[t.status]}</p>
        {t.status==="pending"&&<button style={button} disabled={busy} onClick={()=>action(async()=>{const {data,error}=await supabase.rpc("pana_os_cancel_reminder",{p_id:t.id});if(error||!data)throw Error("No se pudo cancelar.");await load();})}>Cancelar</button>}
      </article>)}
    </>:<>
      <h3>Reportes pendientes</h3>
      {reports.length===0&&<p>No hay reportes pendientes.</p>}
      {reports.map(r=><article key={r.id} style={{background:C.card,padding:12,borderRadius:10,marginBottom:8}}>
        <strong>{r.reason}</strong><p>Publicación: <a style={{color:C.blue}} href={"/?post="+encodeURIComponent(r.post_id)} target="_blank" rel="noreferrer">{r.post_id}</a></p>
        <div style={{display:"flex",gap:8}}>{["reviewed","dismissed"].map(status=><button key={status} style={button} disabled={busy} onClick={()=>action(async()=>{const {data,error}=await supabase.rpc("epale_review_report",{p_id:r.id,p_status:status});if(error||!data)throw Error("No se pudo actualizar.");await loadAdmin();})}>{status==="reviewed"?"Marcar revisado":"Descartar"}</button>)}</div>
      </article>)}
      <h3>Evaluaciones automáticas</h3>
      <p style={{fontSize:13,color:C.muted}}>Propuestas a partir de métricas agregadas. No modifican el modelo ni el software.</p>
      {evaluations.map(e=><article key={e.day} style={{background:C.card,padding:12,borderRadius:10,marginBottom:8}}>
        <strong>{e.day}</strong><p>{e.negative_total}/{e.feedback_total} valoraciones negativas · {e.tool_failures}/{e.tool_total} errores de herramientas</p><p>{e.proposal}</p>{e.status==="pending"?<button style={button} disabled={busy} onClick={()=>action(async()=>{const {data,error}=await supabase.rpc("pana_os_review_evaluation",{p_day:e.day});if(error||!data)throw Error("No se pudo marcar la revisión.");await loadAdmin();})}>Marcar revisado</button>:<p>Revisado</p>}
      </article>)}
      {evaluations.length===0&&<p>Aún no hay evaluaciones.</p>}
    </>}
  </section>;
}
