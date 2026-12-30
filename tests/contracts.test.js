import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("PANA prior capabilities remain present",()=>{
  const s=read("supabase/functions/pana/index.ts");
  for(const name of ["buscar_posts","ver_post","buscar_paisanos","ver_mis_notificaciones","recordar","olvidar","preparar_post","guia_pais","crear_alerta","ver_mis_alertas","dolar_hoy","novedades_pais","revisar_aviso","estado_flechao","mis_publicaciones","borrar_alerta","preparar_comentario","preparar_seguir","borradores_pana","descartar_borrador","modo_pana_publica","mis_recordatorios","preparar_recordatorio"]) assert.ok(s.includes('fn("'+name+'"'),name);
});
test("privileged functions check caller before work",()=>{
  for(const name of ["epale-push","pana-autopost"]){
    const s=read("supabase/functions/"+name+"/index.ts");
    assert.match(s,/if \(!isInternal\(req\)\) return json/);
  }
});
test("sensitive actions use allowlist and ownership",()=>{
  const s=read("supabase/functions/pana/index.ts");
  assert.ok(s.includes("tools.some(t => t.function.name === name)"));
  assert.ok(s.includes('.eq("user_id", user.id)'));
  assert.ok(s.includes("pana_os_consume_budget"));
});
