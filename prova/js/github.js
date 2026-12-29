'use strict';
/* ===================== GITHUB (come nella Cucina) ===================== */
async function gh(method,path,body,etag){
  if(PROVA&&method!=='GET'){ toast('Versione di PROVA: niente viene salvato su GitHub'); return new Response(JSON.stringify({content:{sha:'prova'}}),{status:200,headers:{'Content-Type':'application/json'}}); }
  return fetch(GH_API+path,{method,cache:'no-store',headers:{Authorization:'Bearer '+CFG.token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...(etag?{'If-None-Match':etag}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
}
const ghErr=r=>r.status===401?'chiave non valida o scaduta':r.status===403?'accesso negato (permessi della chiave)':r.status===404?'archivio non trovato o chiave senza accesso':'errore GitHub '+r.status;
// ultima lettura di ogni file: se online non è cambiato GitHub risponde 304 e non si riscarica (il ricettario pesa più di 1 MB)
const GH_LETTI=new Map();
async function ghReadJSON(repo,file){
  const k=repo+'/'+file, ul=GH_LETTI.get(k);
  let r; try{ r=await gh('GET',`/repos/${repo}/contents/${file}`,null,ul&&ul.etag); }catch(e){ if(!ul) throw e; GH_LETTI.delete(k); r=await gh('GET',`/repos/${repo}/contents/${file}`); }
  if(r.status===304&&ul) return {data:ul.txt.trim()?JSON.parse(ul.txt):null,sha:ul.sha};
  if(r.status===404){ const t=await gh('GET',`/repos/${repo}`); if(t.ok) return {data:null,sha:null}; throw new Error(ghErr(t)); }
  if(!r.ok) throw new Error(ghErr(r));
  const j=await r.json(); let txt;
  if(j.content) txt=TD.decode(unb64(j.content.replace(/\s/g,'')));
  else { const bl=await gh('GET',`/repos/${repo}/git/blobs/${j.sha}`); if(!bl.ok) throw new Error(ghErr(bl)); txt=TD.decode(unb64((await bl.json()).content.replace(/\s/g,''))); }
  let data=null; try{ data=txt.trim()?JSON.parse(txt):null; }catch(e){ throw new Error('file online illeggibile'); }
  const etag=r.headers.get('etag'); if(etag) GH_LETTI.set(k,{etag,txt,sha:j.sha}); else GH_LETTI.delete(k);
  return {data,sha:j.sha};
}
async function ghWriteJSON(repo,file,obj,sha,msg){
  return gh('PUT',`/repos/${repo}/contents/${file}`,{message:msg,content:b64(TE.encode(JSON.stringify(obj,null,1))),...(sha?{sha}:{})});
}
function setStatus(t,err){ const e=$('#st'); if(!e) return; e.textContent=t; e.classList.toggle('err',!!err); }
