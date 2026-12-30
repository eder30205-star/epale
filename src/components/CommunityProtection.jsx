import React, { createContext, useContext, useEffect, useRef, useState } from "react";
const Context = createContext(null);
export const useCommunityProtection = () => useContext(Context);
export function CommunityProtection({ supabase, children }) {
  const [user, setUser] = useState(null);
  const [blocked, setBlocked] = useState(new Set());
  const version = useRef(0);
  const authGeneration = useRef(0);
  const currentUser = useRef(null);
  useEffect(() => {
    let disposed = false;
    const generation = authGeneration.current;
    const sync = session => {
      if (disposed) return;
      const uid = session?.user?.id ?? null;
      if (uid === currentUser.current) return;
      currentUser.current = uid;
      version.current++;
      setUser(uid);
      setBlocked(new Set());
    };
    supabase.auth.getSession().then(({data}) => {
      if (generation === authGeneration.current) sync(data?.session);
    }).catch(() => {});
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      authGeneration.current++;
      sync(session);
    });
    return () => { disposed = true; data?.subscription?.unsubscribe(); };
  }, [supabase]);
  useEffect(() => {
    if (!user) return;
    let active = true;
    const refresh = async () => {
      const current = version.current;
      const {data,error} = await supabase.from("bloqueos").select("bloqueado").eq("quien",user);
      if (active && !error && current === version.current) setBlocked(new Set((data ?? []).map(x => x.bloqueado)));
    };
    refresh().catch(() => {});
    // Refresh when returning from private messages, which uses the same table.
    const handler = () => { refresh().catch(() => {}); };
    window.addEventListener("focus",handler);
    window.addEventListener("epale:blocks-changed",handler);
    return () => { active=false; window.removeEventListener("focus",handler); window.removeEventListener("epale:blocks-changed",handler); };
  }, [supabase,user]);
  async function changeBlock(target, block) {
    if (!user || !target || target === user) throw new Error("Inicia sesión para bloquear a este usuario.");
    const operation = block
      ? supabase.from("bloqueos").upsert({quien:user,bloqueado:target},{onConflict:"quien,bloqueado",ignoreDuplicates:true})
      : supabase.from("bloqueos").delete().eq("quien",user).eq("bloqueado",target);
    const {error} = await operation;
    if (error) throw new Error("No se pudo actualizar el bloqueo. Inténtalo otra vez.");
    if (currentUser.current !== user) return;
    version.current++;
    setBlocked(old => { const next = new Set(old); block ? next.add(target) : next.delete(target); return next; });
  }
  async function report(postId, reason) {
    if (!user) throw new Error("Inicia sesión para reportar.");
    const {data,error} = await supabase.rpc("epale_report_post",{p_post_id:String(postId),p_reason:reason});
    if (error || !data) throw new Error("No se pudo enviar el reporte. Inténtalo otra vez.");
    return data;
  }
  return <Context.Provider value={{blocked,changeBlock,report}}>{children}</Context.Provider>;
}
