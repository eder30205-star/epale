// Repair malformed UTF-16 and never split an emoji in a URL preview.
export function wellFormed(value) {
  const text=String(value??"");
  if(typeof text.toWellFormed==="function") return text.toWellFormed();
  return Array.from(text,c=>c.length===1&&/[\uD800-\uDFFF]/.test(c)?"\uFFFD":c).join("");
}
export const encodeSafe=value=>encodeURIComponent(wellFormed(value));
export function preview(value, limit, suffix="…") {
  const parts=Array.from(wellFormed(value));
  return parts.length>limit?parts.slice(0,limit).join("")+suffix:parts.join("");
}
export function parseAuthFragment(hash) {
  const out=Object.create(null);
  try {
    for(const pair of String(hash??"").replace(/^#/,"").split("&")){
      if(!pair)continue;
      const eq=pair.indexOf("=");
      const key=decodeURIComponent(eq<0?pair:pair.slice(0,eq));
      if(Object.hasOwn(out,key))return null;
      out[key]=decodeURIComponent(eq<0?"":pair.slice(eq+1));
    }
    return out;
  }catch{return null;}
}
