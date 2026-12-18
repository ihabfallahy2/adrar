"use strict";
const K=window.AdrarUI;
const tr=window.AdrarI18n.t;   // textos de la interfaz (ui/i18n.js); «t» ya lo usan variables locales
/* Punto de extensión: los .js del directorio de extensiones se cargan después de este script y se suscriben aquí. */
const adrarEmit=(()=>{
  const subs={},last={};
  window.Adrar={version:"0.1.0",
    on(ev,fn){if(typeof fn!=="function")return;(subs[ev]=subs[ev]||new Set()).add(fn);
      if(ev in last){try{fn(last[ev])}catch(e){console.error("adrar listener",e)}}},   // quien llega tarde recibe el último valor
    off(ev,fn){subs[ev]&&subs[ev].delete(fn)},
    registerSettingsSection:s=>window.AdrarSettings.registerSection(s),   // {id, title, icon?, render(container)}: an extra category in Settings
    registerBarHost:h=>K.registerBarHost(h),getBarState:()=>K.getBarState(),
    setVisibility:v=>K.setVisibility(v),setPerf:l=>K.setPerf(l==null?null:l),
    current:()=>{const c=current();return{tab,kind:c?c.kind:null,terminal:c&&c.kind==="term"?c.name:null}},   // kind: home | hist | term | sess | …
    showHome:()=>{showTab("home");popToRoot("home")},
    openTerminal(name){const t=lastTerms.find(x=>x.name===name)||{name};if(tab!=="home")showTab("home");const c=topOf("home");
      if(!(c&&c.kind==="term"&&c.name===name)){popToRoot("home");setTimeout(()=>openTerm(t),0)}},
    };
  return(ev,v)=>{last[ev]=v;for(const fn of [...(subs[ev]||[])]){try{fn(v)}catch(e){console.error("adrar listener",e)}}};
})();
const $=s=>document.querySelector(s);
const meta=(n,d)=>document.querySelector('meta[name="'+n+'"]')?.content||d;
const APP=meta("adrar-app-name","adrar"),PREFIX=meta("adrar-tmux-prefix","adrar-").replace(/[^A-Za-z0-9_-]/g,"");
const AG={shell:"Shell",claude:"Claude",codex:"Codex",gemini:"Gemini"};
let AGENT_CATALOG=[];
const agentMeta=id=>AGENT_CATALOG.find(a=>a.id===id)||{id,label:AG[id]||id,models:[],efforts:[],capabilities:[],commands:[]};
const agentLabel=id=>agentMeta(id).label||id;
function setAgentCatalog(list){AGENT_CATALOG=Array.isArray(list)?list:[];for(const a of AGENT_CATALOG)AG[a.id]=a.label;
  if(typeof histChips==="function")histChips()}
const SVG=(d,w=2)=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON={
  plus:K.icons['plus'],
  minus:K.icons['minus'],
  send:K.icons['arrow-up'],
  stop:K.icons['stop.fill'],
  down:K.icons['down'],
  chat:K.icons['bubble'],
  term:K.icons['terminal'],
  chev:'<svg viewBox="0 0 9 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m1.6 1.8 6 6.2-6 6.2"/></svg>',
  wrench:K.icons['wrench'],
  camera:K.icons['camera'],
  image:K.icons['image'],
  file:K.icons['file'],
  monitor:K.icons['monitor'],
  board:K.icons['kanban'],
  x:SVG('<path d="M6 6l12 12M18 6L6 18"/>',3),
  music:SVG('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',1.9),
  mic:SVG('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',1.9),
  expand:SVG('<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>',1.9),
  ext:SVG('<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',1.9),
  copy:SVG('<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',1.9),
  check:SVG('<path d="M5 12.5l4.5 4.5L19 7.5"/>',2.4),
  bulb:SVG('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',1.8),
  git:SVG('<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="8" r="2.5"/><path d="M6 8.5v7M18 10.5c0 4-6 3-10.5 6"/>',1.8),
  bug:SVG('<rect x="7" y="8" width="10" height="12" rx="5"/><path d="M12 8V5M9 5l1.5 2M15 5l-1.5 2M3 13h4M17 13h4M4 19l3-2M20 19l-3-2"/>',1.8),
  lines:SVG('<path d="M4 7h16M4 12h10M4 17h7"/>',1.9),
  refresh:SVG('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.6 4.4v4.2h-4.2"/>',1.9),
  shield:SVG('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',1.8),
  bag:SVG('<path d="M5 7.5h12l-1 11H6Z"/><path d="M8 9V6.5a3 3 0 0 1 6 0V9"/>',1.8),
  spark:SVG('<path d="M10 3.5 11.6 8 16 9.6l-4.4 1.6L10 15.6l-1.6-4.4L4 9.6 8.4 8Z"/><path d="M17.5 13.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8Z"/>',1.8),
  folder:SVG('<path d="M3.5 7.2A2.2 2.2 0 0 1 5.7 5h3.6l2 2.2h7a2.2 2.2 0 0 1 2.2 2.2v7.4a2.2 2.2 0 0 1-2.2 2.2H5.7a2.2 2.2 0 0 1-2.2-2.2z"/>',1.8),
  more:'more', back:'back',
  slash:SVG('<path d="M16 4.5 8 19.5"/>',2),
  pc:SVG('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',1.9),
  textUp:SVG('<path d="M4 18 9 6l5 12M5.8 14h6.4"/><path d="M18 6v8M14.5 9.5 18 6l3.5 3.5"/>',1.8),
  textDn:SVG('<path d="M4 18 9 6l5 12M5.8 14h6.4"/><path d="M18 6v8M14.5 10.5 18 14l3.5-3.5"/>',1.8),
  fit:SVG('<path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/>',1.9),
  power:SVG('<path d="M12 3.5v8"/><path d="M7.2 6.3a7.5 7.5 0 1 0 9.6 0"/>',2),
  eye:SVG('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',1.8),
  hand:SVG('<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4.5a1.5 1.5 0 0 1 3 0V11M14 10.5V6a1.5 1.5 0 0 1 3 0v7.5c0 4-2.5 7-6.5 7-2.6 0-4.2-1.2-5.6-3.4L3.4 13.6a1.5 1.5 0 0 1 2.5-1.6L8 14.5"/>',1.7),
};
/* marcas de cada agente dentro de su círculo */
const MARK={claude:ICON.spark,codex:SVG('<path d="m7 9 3.2 3L7 15M12.5 15.5H17"/>',2.2),gemini:SVG('<path d="M12 3.5c.7 4.8 3.7 7.8 8.5 8.5-4.8.7-7.8 3.7-8.5 8.5-.7-4.8-3.7-7.8-8.5-8.5 4.8-.7 7.8-3.7 8.5-8.5Z"/>',1.9),shell:SVG('<path d="m7 9 3.2 3L7 15M12.5 15.5H17"/>',2.2)};
const isDark=()=>matchMedia("(prefers-color-scheme: dark)").matches;

/* ---------- utilidades ---------- */
function el(tag,attrs={},...kids){const e=document.createElement(tag);
  for(const[k,v]of Object.entries(attrs)){if(v===false||v==null)continue;
    if(k==="class")e.className=v;else if(k==="html")e.innerHTML=v;else if(k==="style")e.style.cssText=v;
    else if(k.startsWith("on"))e.addEventListener(k.slice(2),v);else e.setAttribute(k,v===true?"":v)}
  for(const c of kids.flat()){if(c==null||c===false)continue;e.append(c.nodeType?c:document.createTextNode(String(c)))}return e}
const store={get(k,d){try{const v=localStorage.getItem("adrar."+k);return v==null?d:JSON.parse(v)}catch{return d}},set(k,v){try{localStorage.setItem("adrar."+k,JSON.stringify(v))}catch{}}};
let toastT=0;
function toast(msg,err){const t=$("#toast");t.textContent=msg;t.classList.toggle("err",!!err);t.classList.add("k-on");clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove("k-on"),err?4000:2000)}
let online=true;
async function api(path,body){
  let r;try{r=await fetch(path,body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{cache:"no-store"})}
  catch(e){setOnline(false);throw new Error(tr("err.offline"))}
  setOnline(true);
  const j=await r.json().catch(()=>({error:tr("err.badresp")}));
  if(r.status===401)location.reload();
  if(j.terms)emitAgents(j.terms);
  if(!r.ok||j.error){const e=new Error(j.error||tr("err.http",{n:r.status}));e.status=r.status;throw e}return j}
function setOnline(v){if(v===online)return;online=v;paintLeads()}
function ago(sec){const d=Date.now()/1000-sec;if(d<45)return tr("ago.now");if(d<3600)return tr("ago.min",{n:Math.round(d/60)});if(d<86400)return tr("ago.h",{n:Math.round(d/3600)});const n=Math.round(d/86400);return n===1?tr("ago.yday"):tr("ago.d",{n})}
function short(p){return (p||"").replace(/^\/home\/[^/]+/,"~")||"~"}
function base(p){const s=short(p);return s==="~"?"~":s.split("/").filter(Boolean).pop()}
const LOC=window.AdrarI18n.locale;
const srv=window.AdrarI18n.srv;   // etiquetas que envía el servidor (en inglés): se traducen por su texto
function hm(ts){if(!ts)return"";const d=new Date(ts);const t=d.toLocaleTimeString(LOC,{hour:"2-digit",minute:"2-digit"});return d.toDateString()===new Date().toDateString()?tr("today")+" "+t:d.toLocaleDateString(LOC,{weekday:"short",day:"numeric",month:"short"})+" · "+t}
const clock=sec=>new Date(sec*1000).toLocaleTimeString(LOC,{hour:"2-digit",minute:"2-digit"});
function av(a,badge){const n=el("span",{class:"av "+(a||"claude"),html:MARK[a]||MARK.claude});
  if(badge==="work")n.insertAdjacentHTML("beforeend",'<svg class="rg" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24"/></svg>');
  else if(badge)n.append(el("span",{class:"bd"+(badge==="live"?" live":"")}));return n}
const guarded=fn=>{let busy=false;return async()=>{if(busy)return;busy=true;try{await fn()}finally{busy=false}}};
const nearBottom=n=>n.scrollTop+n.clientHeight>=n.scrollHeight-150;
const clean=s=>(s||"").replace(/\*\*|`|^#+\s*/gm,"");
const statusText=s=>(s||"").replace(/^[^\p{L}\p{N}]+/u,"").trim();
// sin un toque previo el navegador bloquea la vibración y lo anota en la consola: no se intenta
const vibe=()=>{if(navigator.userActivation?.hasBeenActive!==false)navigator.vibrate?.(10)};
/* rueda de carga para listas (skeleton) */
function skelRows(n){return el("div",{class:"k-list"},Array.from({length:n},(_,i)=>el("div",{class:"k-row arow skrow"},el("span",{class:"k-skel k-circle",style:"width:42px;height:42px;flex:none"}),
  el("span",{class:"k-t"},el("span",{class:"k-skel k-line",style:`width:${[62,48,70][i%3]}%`}),el("span",{class:"k-skel k-line",style:`width:${[40,55,35][i%3]}%`})))))}

/* ---------- adjuntos: formato del mensaje y vista ---------- */
const ATT_MARK="[Attachments sent from adrar — they are on disk, open or read them if needed]";
const ATT_MARK_OLD="[Adjuntos enviados desde adrar — están en disco, ábrelos o léelos si hace falta]";   // historiales anteriores
const fsize=n=>n<1024?n+" B":n<1048576?(n/1024).toFixed(0)+" KB":(n/1048576).toFixed(1)+" MB";
const fileURL=p=>"/api/file?path="+encodeURIComponent(p);
async function shrinkImg(f){ // fotos grandes → JPEG de 2048px máx. (más rápido de subir y suficiente para el agente)
  if(!/^image\/(jpeg|heic|heif|webp)$/.test(f.type)||f.size<1.5e6||!window.createImageBitmap)return f;
  try{const bmp=await createImageBitmap(f,{imageOrientation:"from-image"});const k=Math.min(1,2048/Math.max(bmp.width,bmp.height));
    const c=document.createElement("canvas");c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext("2d").drawImage(bmp,0,0,c.width,c.height);
    const b=await new Promise(r=>c.toBlob(r,"image/jpeg",.85));if(!b||b.size>=f.size)return f;
    return new File([b],f.name.replace(/\.\w+$/,"")+".jpg",{type:"image/jpeg"})}catch{return f}}
function attBlock(list){return "\n\n"+ATT_MARK+"\n"+list.map(a=>`- ${a.path} (${a.type}, ${fsize(a.size)})`).join("\n")}
function splitAtts(text){let mk=ATT_MARK,i=text.lastIndexOf(mk);if(i<0){mk=ATT_MARK_OLD;i=text.lastIndexOf(mk)}if(i<0)return{text,atts:[]};
  const atts=text.slice(i+mk.length).split("\n").map(l=>l.match(/^- (\/.+) \(([^,()]+), ([^)]+)\)\s*$/)).filter(Boolean)
    .map(m=>({path:m[1],type:m[2],sz:m[3],name:m[1].split("/").pop().replace(/^\d{6}-[0-9a-f]{4}-/,"")}));
  return{text:text.slice(0,i).trim(),atts}}
function lightbox(src){
  const lb=el("div",{class:"lb",role:"dialog","aria-label":tr("img"),onclick:e=>{if(!e.target.closest(".lbo"))close()}},el("img",{src,alt:""}),
    el("button",{class:"lbb lbx","aria-label":tr("close"),html:ICON.x}),el("a",{class:"lbb lbo",href:src,target:"_blank",rel:"noopener"},tr("open")));
  const close=()=>{lb.classList.remove("k-on");setTimeout(()=>lb.remove(),260)};
  document.body.append(lb);void lb.offsetWidth;lb.classList.add("k-on")}
function copyText(t){
  const ok=()=>{toast(tr("copied"));vibe()};
  if(navigator.clipboard&&isSecureContext)return navigator.clipboard.writeText(t).then(ok,()=>copyFallback(t,ok));copyFallback(t,ok)}
function copyFallback(t,ok){const a=el("textarea",{style:"position:fixed;top:0;left:0;opacity:0",readonly:true});a.value=t;document.body.append(a);
  a.select();a.setSelectionRange(0,t.length);let r=false;try{r=document.execCommand("copy")}catch{}a.remove();r?ok():toast(tr("copy.fail"),true)}
document.addEventListener("click",e=>{const b=e.target.closest(".cb .cpy");if(b){copyText(b.closest(".cb").querySelector("pre").textContent);b.textContent=tr("copied");setTimeout(()=>b.textContent=tr("copy"),1500)}});
function fileChip(a){return el("a",{class:"fchip",href:fileURL(a.path),target:"_blank",rel:"noopener",html:a.type.startsWith("audio/")?ICON.music:ICON.file},
  el("span",{class:"grow"},el("div",{class:"nm"},a.name),el("div",{class:"sz"},a.sz||"")))}
function attView(a,single){const url=a.url||fileURL(a.path);
  if(a.type.startsWith("image/")){const img=el("img",{class:"thumb"+(single?" one":""),src:url,loading:"lazy",alt:a.name,onclick:()=>lightbox(url)});
    img.onerror=()=>img.replaceWith(fileChip(a));return img}
  if(a.type.startsWith("video/"))return el("video",{src:url,controls:true,playsinline:true,preload:"metadata"});
  if(a.type.startsWith("audio/"))return el("audio",{src:url,controls:true,preload:"metadata"});
  return fileChip(a)}
/* Respuesta a una acción bloqueada (la envía la tarjeta): en vez de la burbuja con todo el texto, una marca discreta. */
const BLK_OK=/^I approve the action Claude Code just blocked \(([^)]*)\)\. Retry it as is:(?:\s*```\n?([\s\S]*?)\n?```)?\s*$/;
const BLK_NO=/^I do not approve the blocked action \(([^)]*)\)\./;
const BLK_OK_OLD=/^Apruebo la acción que Claude Code acaba de bloquear \(([^)]*)\)\. Vuelve a intentarla tal cual:(?:\s*```\n?([\s\S]*?)\n?```)?\s*$/;   // historiales anteriores
const BLK_NO_OLD=/^No apruebo la acción bloqueada \(([^)]*)\)\./;
function blkMark(raw,pending){const ok=BLK_OK.exec(raw)||BLK_OK_OLD.exec(raw),no=!ok&&(BLK_NO.exec(raw)||BLK_NO_OLD.exec(raw));if(!ok&&!no)return null;
  const cmd=ok&&ok[2]?ok[2].trim():"";
  const m=el("div",{class:"bmark "+(ok?"ok":"no")+(pending?" pending":"")},
    el("span",{class:"bi",html:ok?ICON.check:ICON.x}),
    el("span",{class:"bt"},el("b",{},ok?tr("blk.approved"):tr("blk.rejected")),(ok||no)[1]?" · "+(ok||no)[1]:""),
    cmd?el("code",{},cmd.split("\n")[0]):null);
  if(cmd)m.title=cmd;return m}
/* Primer mensaje de una sesión que sigue a otra compactada: una línea con el resumen plegado, no una burbuja enorme. */
const HANDOFF_MARK="[adrar:handoff]",HANDOFF_OLD="Vengo de otra sesión de este proyecto que se compactó.";   // marca estable (servidor) y texto anterior a la marca
function sumMark(label,summary,extra){
  const body=el("div",{class:"msg agent md k-select csum",hidden:true,html:md(summary||"")});
  const tog=el("button",{class:"clink",onclick:()=>{body.hidden=!body.hidden;tog.textContent=body.hidden?tr("sum.show"):tr("sum.hide")}},tr("sum.show"));
  return el("div",{class:"cmark"},el("div",{class:"cline"},el("span",{class:"bi",html:ICON.lines}),el("span",{class:"bt"},label),summary?tog:null),body,extra||null)}
function handoffMark(raw){if(!raw.startsWith(HANDOFF_MARK)&&!raw.startsWith(HANDOFF_OLD))return null;
  const m=/(?:This is its summary:|Este es su resumen:)\n\n([\s\S]*?)\n\n(?:The full transcript is at|La transcripción completa)/.exec(raw);
  return sumMark(tr("sum.prev"),m?m[1]:"")}
/* Comandos «!» de Claude Code: <bash-input> es el comando y <bash-stdout>/<bash-stderr> su salida; se enseñan como terminal. */
function shMsg(raw,pending){const tag=n=>{const r=new RegExp("<bash-"+n+">([\\s\\S]*?)</bash-"+n+">").exec(raw);return r?r[1].replace(/\s+$/,""):""};
  const m=el("div",{class:"umsg"+(pending?" pending":"")});
  if(/^\s*<bash-input>/.test(raw)){m.append(el("div",{class:"sh in k-select"},tag("input")));return m}
  const out=tag("stdout"),err=tag("stderr");
  if(out||err)m.append(el("div",{class:"sh k-select"},out,out&&err?"\n":"",err?el("span",{class:"err"},err):null));
  return m}
function userMsg(raw,pending){if(/^\s*\[Request interrupted by user/.test(raw))return el("div",{class:"umsg"},el("div",{class:"cmark"},el("div",{class:"cline"},el("span",{class:"bt"},/tool use/.test(raw)?tr("intr.tool"):tr("intr")))));
  if(/^\s*<bash-(input|stdout|stderr)>/.test(raw))return shMsg(raw,pending);const hm2=handoffMark(raw);if(hm2)return el("div",{class:"umsg"+(pending?" pending":"")},hm2);
  const mark=blkMark(raw,pending);if(mark)return el("div",{class:"umsg"+(pending?" pending":"")},mark);
  const {text,atts}=splitAtts(raw);
  const m=el("div",{class:"umsg"+(pending?" pending":"")});
  if(atts.length)m.append(el("div",{class:"atts"},atts.map(a=>attView(a,atts.length===1))));
  if(text)m.append(el("div",{class:"msg user k-select"},text));return m}
/* Mensajes enviados que aún no aparecen en la transcripción, por terminal (sobreviven a cambiar de modo). */
const pendingBy={};
const pnorm=t=>(t||"").replace(/\s+/g," ").trim();

/* ---------- teclado: la vista se acorta lo que tapa el teclado (sin mover la página) ---------- */
(()=>{const vv=window.visualViewport;if(!vv)return;
  const fit=()=>{const cover=Math.max(0,Math.round(innerHeight-vv.height-vv.offsetTop)),kb=cover>120;
    const was=document.documentElement.classList.contains("kb");
    const top=current(),sc=top&&top.sc,stick=sc&&nearBottom(sc);
    document.documentElement.style.setProperty("--kb",kb?cover+"px":"0px");
    document.documentElement.classList.toggle("kb",kb);
    if(was!==kb)barSync();
    if(stick)requestAnimationFrame(()=>sc.scrollTop=sc.scrollHeight);
    if(scrollY||scrollX)scrollTo(0,0)};
  vv.addEventListener("resize",fit);vv.addEventListener("scroll",()=>{if(scrollY)scrollTo(0,0)});})();

/* ---------- seguir en una sesión nueva tras compactar ---------- */
async function handoff(sid,btn){if(!sid||btn.disabled)return;btn.disabled=true;const txt=btn.textContent;btn.textContent=tr("cont.opening");
  try{const r=await api("/api/continue",{id:sid});vibe();
    if(!r.sent)toast(tr("cont.trust"),true);
    if(tab!=="home")showTab("home");popToRoot("home");setTimeout(()=>openTerm({name:r.name,agent:"claude",title:tr("newchat")}),T.home.views.length?560:0)}
  catch(e){toast(e.message,true)}
  btn.disabled=false;btn.textContent=txt}

/* ---------- seguir en un chat nuevo sin IA: borrador editable armado por el servidor (#263) ---------- */
async function handoffSheet(sid,agent,oldName){
  let r;try{r=await api("/api/handoff?id="+encodeURIComponent(sid))}catch(e){return toast(e.message,true)}
  const ta=el("textarea",{class:"hdf-ta k-select",rows:12,spellcheck:false});ta.value=r.text;
  const cnt=el("div",{class:"hdf-n"}),upd=()=>{cnt.textContent=tr("hdf.chars",{n:ta.value.length})};ta.addEventListener("input",upd);upd();
  const cb=el("input",{type:"checkbox"}),go=el("button",{class:"k-btn k-lg k-press"},tr("hdf.start"));
  const s=K.sheet({title:tr("hdf.title"),detents:["large"],content:el("div",{class:"hdf"},el("p",{class:"foot"},tr("hdf.note")),ta,cnt,
    el("label",{class:"hdf-cl"},cb,el("span",{},tr("hdf.close"))),go,
    el("button",{class:"k-btn k-lg k-gray k-press",onclick:()=>s.close()},tr("cancel")))});
  go.onclick=async()=>{if(!ta.value.trim()||go.disabled)return;go.disabled=true;go.textContent=tr("cont.opening");
    try{const x=await api("/api/handoff",{id:sid,text:ta.value,close:cb.checked});vibe();s.close();
      if(!x.sent)toast(tr("cont.trust"),true);
      if(tab!=="home")showTab("home");popToRoot("home");setTimeout(()=>openTerm({name:x.name,agent:r.agent||agent,title:tr("newchat")}),T.home.views.length?560:0)}
    catch(e){toast(e.message,true);go.disabled=false;go.textContent=tr("hdf.start")}}}

/* ---------- confirmación (hoja, sin diálogos del navegador) ---------- */
function confirmSheet({title,text,ok,destructive=true}){
  return new Promise(res=>{let done=false;const fin=v=>{if(done)return;done=true;s.close();res(v)};
    const s=K.sheet({title,detents:[text?268:220],content:el("div",{class:"cnf"},text?el("p",{},text):null,
      el("button",{class:"k-btn k-lg k-press"+(destructive?" k-red":""),onclick:()=>fin(true)},ok),
      el("button",{class:"k-btn k-lg k-gray k-press",onclick:()=>fin(false)},tr("cancel"))),onClose:()=>{if(!done){done=true;res(false)}}})})}

/* ---------- navegación: dos pestañas, cada una con su pila ---------- */
const TABS={home:{title:tr("tab.agents")},hist:{title:tr("tab.history")}};
let tab="home";
const scheme=()=>isDark()?"dark":"light";
/* Barra de la capa de interfaz, dibujada por la página. «Nuevo chat» es la acción de Agentes.
   Se oculta dentro de una sesión y con el teclado abierto. */
const newChat={icon:"compose",label:tr("newchat"),onTap:()=>openLaunch()};
const appBar=K.appBar({tabs:[{id:"home",label:tr("tab.agents"),icon:"bubble"},{id:"hist",label:tr("tab.history"),icon:"clock"}],
  selected:"home",scheme:scheme(),scroller:$("#sc-home"),action:newChat,
  onSelect:id=>{if(id===tab){if(!popToRoot(id))T[id].sc.scrollTo({top:0,behavior:"smooth"})}else showTab(id)}});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>appBar.set({scheme:scheme()}));
const T={};
for(const id of Object.keys(TABS)){
  $("#t-"+id).textContent=TABS[id].title;
  const box=$("#tv-"+id),sec=box.firstElementChild,sc=sec.querySelector(".k-vsc");
  const nav=K.navBar({mount:sec,title:TABS[id].title,large:true,largeEl:$("#t-"+id),scroller:sc});
  T[id]={id,box,sc,nav,views:[],st:K.stack({el:box,title:TABS[id].title,scroller:sc,bar:appBar})};
}
const topOf=id=>T[id].views[T[id].views.length-1]||null;
/* lo que hay en pantalla: la vista de arriba de la pestaña, o su raíz */
function current(){return topOf(tab)||ROOT[tab]}
/* en el PC la lista sigue a la vista junto al chat: la barra no se esconde al abrir uno */
const wide=()=>!!(K.device&&K.device.kind==="pc");
function barSync(){appBar.hide(!wide()&&(T[tab].views.length>0||document.documentElement.classList.contains("kb")));appBar.set({action:tab==="home"?newChat:null})}
function pushView(id,build,opts){
  const t=T[id];let ctl=null;
  const ent=t.st.push(e=>{e.el.classList.add("sessv");ctl=build(e)},Object.assign({back:""},opts,{onPop:()=>{
    const i=t.views.indexOf(ctl);if(i>=0)t.views.splice(i,1);ctl.destroy&&ctl.destroy();after();if(!NAV.quiet)navClosed(id)}}));
  ctl.ent=ent;ctl.sc=ent.sc;t.views.push(ctl);after();return ctl}
function popToRoot(id){const t=T[id];if(!t.views.length)return false;
  const gone=t.views.slice(0,-1);t.views=t.views.slice(-1);gone.forEach(c=>c.destroy&&c.destroy());NAV.quiet=true;try{t.st.popToRoot()}finally{NAV.quiet=false}return true}
function showTab(id){tab=id;for(const k in T)T[k].box.hidden=k!==id;appBar.select(id);const top=topOf(id);appBar.attach((top&&top.sc)||T[id].sc);
  if(id==="hist")histTuck();after()}
function after(){document.documentElement.classList.toggle("hist-deep",tab==="hist"&&T.hist.views.length>0);barSync();schedule();saveHash();emitAgents(lastTerms);markSel();hmShow();topMark()}
/* PC: marca en la lista el agente o la sesión abiertos a la derecha */
function markSel(){const c=topOf(tab);
  for(const id in T)T[id].box.firstElementChild.querySelectorAll(".k-row[data-term],.k-row[data-sess]").forEach(r=>{
    const on=!!c&&id===tab&&(c.kind==="term"?r.dataset.term===c.name:c.kind==="sess"&&r.dataset.sess===c.id);
    r.classList.toggle("sel",on);if(on)r.setAttribute("aria-current","true");else r.removeAttribute("aria-current")});dskMark()}
/* PC: el chat nuevo sustituye al de la derecha en vez de apilarse encima */
function replacing(){if(wide()&&T[tab].views.length)popToRoot(tab)}
function saveHash(){const s={tab,v:T[tab].views.map(c=>c.key)};try{history.replaceState(null,"","#"+encodeURIComponent(JSON.stringify(s)))}catch{}}
/* abrir un agente o una sesión encima de la pestaña que se ve */
function openTerm(t,mode){const c=topOf(tab);if(c&&c.kind==="term"&&c.name===t.name){if(mode)c.setMode(mode);return}
  replacing();pushView(tab,e=>TermView(e,t.name,t.agent,mode),{title:t.title||tr("newchat")});navPush({k:"term",name:t.name,agent:t.agent})}
function openSess(id){const c=topOf(tab);if(c&&c.kind==="sess"&&c.id===id)return;replacing();pushView(tab,e=>SessView(e,id),{title:tr("session")});navPush({k:"sess",id})}
const openAny=s=>s.term?openTerm({name:s.term,agent:s.agent,title:s.title}):openSess(s.id);
/* Esc: cierra el visor o la hoja de arriba; si no hay ninguna, el chat abierto */
document.addEventListener("keydown",e=>{if(e.key!=="Escape"||e.defaultPrevented)return;
  const lb=document.querySelector(".lb.k-on");if(lb){lb.click();e.preventDefault();return}
  const x=[...document.querySelectorAll(".k-sheet .k-sclose")].pop();if(x){x.click();e.preventDefault();return}
  if(!document.querySelector(".k-sheet,.k-cmenu,.lb")&&T[tab].views.length)T[tab].st.pop()});
/* título en línea con una segunda línea (agente · carpeta), como Mensajes */
function navSet(ent,patch){if(patch)ent.nav.set(patch);const nav=ent.nav.el,t=nav.querySelector(".k-ttl");if(!t)return;
  const d=ent._d;
  if(d){chatHead(ent,t,nav);return}
  if(dsk){const p=(ent._s||"").split(" · ").filter(Boolean);
    t.replaceChildren(el("span",{class:"h-t"},ent._t||""),...(p.length?[el("span",{class:"h-b"},p[0]),el("small",{},p.slice(1).join(" · "))]:[]));return}
  t.replaceChildren(el("span",{},ent._t||""),el("small",{},ent._s||""))}
/* Chat header as on the boards. PC and tablet: state icon, title, "agent · folder" and branch, a Chat/Terminal switch, the more menu and the
   details toggle. Phone: back, state icon with the title, "agent · project · state" and the more menu (the chips under it hold branch, PR and terminal). */
function chatHead(ent,t,nav){
  const d=ent._d,st=d.st||"free";
  const si=ent._si||(ent._si=K.stateIcon(st,{size:26}));si.setState(st);si.style.width=si.style.height=(dsk?26:16)+"px";
  if(dsk){
    t.replaceChildren(si,el("span",{class:"h-col"},el("span",{class:"h-t"},ent._t||""),
      el("span",{class:"h-sub"},el("span",{class:"h-s"},ent._s||""),d.branch?el("span",{class:"h-br",title:d.branch},el("span",{html:ICON.git}),el("span",{class:"h-bn"},d.branch)):null)));
    if(d.mode){
      const sw=ent._sw||(ent._sw=el("div",{class:"ch-seg",role:"tablist","aria-label":tr("ch.view")},
        ...[["chat",tr("ch.chat")],["term",tr("terminal")]].map(([id,l])=>el("button",{type:"button",role:"tab","data-m":id,onclick:()=>d.setMode(id)},l))));
      sw.querySelectorAll("button").forEach(b=>{const on=b.dataset.m===d.mode();b.classList.toggle("on",on);b.setAttribute("aria-selected",String(on))});
      nav.append(sw)}
    if(d.details){
      const b=ent._det||(ent._det=el("button",{type:"button",class:"ch-det k-press",html:IC_CTX,onclick:()=>dskToggleCtx()}));
      nav.append(b);detSync()}}
  else{
    t.replaceChildren(el("span",{class:"h-l"},si,el("span",{class:"h-t"},ent._t||"")),el("small",{},d.psub||""))}}
function detSync(){const on=document.documentElement.classList.contains("ctx-on");
  document.querySelectorAll(".ch-det").forEach(b=>{b.setAttribute("aria-pressed",String(on));const l=tr(on?"ch.det.hide":"ch.det.show");b.setAttribute("aria-label",l);b.title=l})}
function navTitle(ent,title,sub){if(ent._t===title&&ent._s===sub)return;const ch=ent._t!==title;ent._t=title;ent._s=sub;
  if(ch)ent.nav.set({title});navSet(ent)}
/* el botón «…» de la barra abre un menú junto a él */
function navMenu(ent,id,items){const b=ent.nav.el.querySelector(`[data-k="${id}"]`);if(!b)return;
  const off=K.contextMenu(b,items);b.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true}));off()}

/* ---------- sondeos: solo la vista que se ve y solo con la app delante ----------
   Con la página oculta no se pinta nada. Si algún agente trabaja o espera,
   un sondeo lento (15 s) de /api/sessions sigue alimentando el evento «agents» de las extensiones; al volver, un refresco inmediato. */
const visible=()=>K.visible!==false;
let loopT=0,islT=0,rootT=0;
const busyAny=()=>lastTerms.some(t=>t.working||wants(t)||bgRun(t.bg));
function schedule(){clearInterval(loopT);clearInterval(islT);clearInterval(rootT);loopT=islT=rootT=0;
  const c=current(),r=ROOT[tab];
  if(visible()){if(c){c.tick();loopT=setInterval(()=>{if(visible())c.tick()},c.ms)}
    // en el PC la lista está a la vista junto al chat: sigue al día a su ritmo
    if(wide()&&r&&c!==r){r.tick();rootT=setInterval(()=>{if(visible())r.tick()},r.ms)}}
  else if(busyAny())islT=setInterval(()=>{if(!busyAny()){clearInterval(islT);islT=0;return}refresh().catch(()=>{})},15000);
}
K.onVisibility(v=>{schedule();adrarEmit("visibility",v);emitAgents(lastTerms)});

let cache=null,lastErr="";
async function refresh(){const d=await api("/api/sessions");cache=d;setAgentCatalog(d.agents);emitAgents(d.terminals);dskPaint();ctxCur&&ctxCur.repaint&&ctxCur.repaint();hmShow();topPaint();
  const n=pnCount(d);pnExpire(d);
  appBar.badge("home",n?String(n):"");
  document.title=(n?`(${n}) `:"")+APP;return d}

/* ---------- estado de los agentes para extensiones (window.Adrar, evento «agents») ----------
   Se alimenta solo del estado que la app ya pide: /api/sessions (Agentes, Historial) y el resumen "terms"
   que traen /api/term y /api/session (dentro de un chat o una sesión). Cada vez que llega, se emite «agents» con
   un resumen por terminal: state = waiting (pide respuesta o tiene una acción bloqueada), working (trabaja o tiene
   procesos en segundo plano) o idle. */
let lastTerms=[];
const trName=t=>t.title||tr("newchat")+" · "+base(t.cwd);   // como en la lista de agentes
/* Acción bloqueada por Claude Code (modo auto) a la que aún no has respondido; «Ocultar» la descarta en este aparato. */
const blkOff=()=>store.get("blkoff",[]);
const blk=t=>t&&t.blocked&&!blkOff().includes(t.blocked.id)?t.blocked:null;
const wants=t=>!!(t.attention||blk(t));
function blkHide(id){store.set("blkoff",[id,...blkOff().filter(x=>x!==id)].slice(0,60))}
function agentSummary(t){
  const b=!t.attention&&blk(t),waiting=wants(t),working=!waiting&&(t.working||bgRun(t.bg)>0);
  const doing=(t.status||"").replace(/^[^\p{L}\p{N}]+/u,"").replace(/\s*\(.*$/,"").trim();   // «✻ Pensando… (12s · ↑ 3k)» → «Pensando…»
  const text=waiting?(b?tr("blk.title")+" · "+(b.text||b.tool).split("\n")[0]:(t.ask??t.prompt?.question?.slice(-1)[0])||""):working?doing:"";
  return{name:t.name,agent:t.agent,label:agentLabel(t.agent),title:trName(t),state:waiting?"waiting":working?"working":"idle",text:text||"",background:bgRun(t.bg),
    working:!!t.working,attention:!!t.attention}}
function emitAgents(terms){
  if(!Array.isArray(terms))return;
  lastTerms=terms;adrarEmit("agents",terms.map(agentSummary));
}

/* ---------- procesos en segundo plano (subagentes y comandos que la sesión ha dejado corriendo) ----------
   Llegan en las respuestas que ya se piden (/api/term, /api/session, /api/sessions): sin sondeos propios. */
const bgRun=list=>Array.isArray(list)?list.filter(b=>b.state==="running").length:+list||0;
const bgN=(n,key)=>tr(key,{n});
function bgDur(sec){const d=Math.max(0,Date.now()/1000-sec);return d<60?tr("dur.lt1"):d<3600?tr("dur.min",{n:Math.round(d/60)}):tr("dur.h",{n:Math.round(d/3600)})}
function bgBadge(n){return n?el("span",{class:"bgc","aria-label":bgN(n,"bg.aria")},K.stateIcon("working.background",{size:12}),String(n)):null}
function BgPanel(){
  let open=store.get("bgopen",false),key="",last=[];
  const head=el("button",{class:"bgh","aria-expanded":"false",onclick:()=>{open=!open;store.set("bgopen",open);draw(last)}});
  const list=el("div",{class:"bgl",hidden:true});
  const node=el("div",{class:"bgp",hidden:true},head,list);
  const LBL={run:tr("bg.run"),done:tr("bg.done"),error:tr("bg.error"),stopped:tr("bg.stopped")};
  function draw(bg){last=Array.isArray(bg)?bg:[];
    const k=JSON.stringify([open,last.map(b=>[b.id,b.state,b.stopped,b.title,Math.floor((Date.now()/1000-(b.end||b.since))/60)])]);
    if(k===key)return;key=k;
    const show=last.length===1||open;
    node.hidden=!last.length;node.classList.toggle("open",show);list.hidden=!show;head.setAttribute("aria-expanded",String(show));
    const run=bgRun(last),act=last.filter(b=>b.state==="running");
    head.replaceChildren(el("span",{class:"bic"},K.stateIcon(run?"working.background":"done.background",{size:20})),
      el("span",{class:"tx"},el("b",{},run?bgN(run,"bg.aria"):bgN(last.length,"bg.finished")),
        el("small",{},(run?act:last).map(b=>b.title).join(" · "))),
      el("span",{class:"chev",html:ICON.chev}));
    list.replaceChildren(...last.map(b=>{const st=b.state==="running"?"run":b.state==="error"?"error":b.stopped?"stopped":"done";
      const when=st==="run"?LBL.run+" · "+bgDur(b.since):tr("bg.ago",{s:LBL[st],d:bgDur(b.end||b.since)});
      const age=st==="run"?0:Math.max(0,Date.now()/1000-(b.end||b.since)),tk=b.tokens?" · "+tr("sb.tokens",{n:b.tokens}):"";
      return el("div",{class:"bgi",style:age?`opacity:${Math.max(.45,1-age/600*.55).toFixed(2)}`:null},el("span",{class:"ic",html:b.kind==="agent"?ICON.spark:ICON.term}),
        el("div",{class:"tx"},el("div",{class:"t1"},srv(b.title)),el("div",{class:"t2"},(b.kind==="agent"?tr("bg.sub"):tr("bg.cmd"))+" · "+when+tk)),
        el("span",{class:"stt "+st,"aria-label":LBL[st]},K.stateIcon(st==="run"?"working.background":st==="error"?"error.processing":st==="stopped"?"paused.stopped":"done.background",{size:16})))}));
  }
  return{node,set:draw};
}

/* ---------- Agentes ---------- */
const ROOT={};
const homeLead=()=>{const d=cache;if(!d)return"";const w=d.terminals.filter(t=>t.working).length,a=d.terminals.filter(wants).length;
  return [bgN(d.terminals.length,"c.agent"),w?bgN(w,"c.working"):"",a?bgN(a,"c.waiting"):""].filter(Boolean).join(" · ")};
function paintLeads(){
  for(const[id,txt]of[["home",homeLead()],["hist",cache?bgN(histItems().length,"c.session"):""]]){const l=$("#"+id+"-lead");
    const off=!online&&!!cache;l.classList.toggle("off",off);if(off)l.replaceChildren(K.stateIcon("reconnecting",{size:14}),tr("err.retrying"));else l.textContent=txt}}
function busyUI(){return !!document.querySelector(".k-swp.k-swon,.k-cmenu")}
function termRow(t){
  const b=!t.attention&&blk(t),badge=wants(t)?"ask":t.working?"work":null;
  const st=t.attention?el("span",{class:"st st-ask"},el("span",{},tr("st.waiting")+((t.prompt?.question?.length)?" · "+t.prompt.question.slice(-1)[0]:""))):
    b?el("span",{class:"st st-ask"},K.stateIcon("permission",{size:14}),el("span",{},tr("blk.title")+" · "+(b.text||b.tool).split("\n")[0])):
    t.working?el("span",{class:"st st-work"},el("span",{},statusText(t.status)||tr("st.working"))):
    el("span",{class:"st"},t.attached?K.stateIcon("openOnPC",{size:14}):null,el("span",{},t.attached?tr("st.attached"):tr("st.free")));
  const row=el("button",{class:"k-row arow","data-term":t.name,onclick:()=>openTerm(t)},av(t.agent,badge),
    el("span",{class:"k-t"},el("b",{},trName(t)),el("small",{},agentLabel(t.agent)+" · "+short(t.cwd)),st),
    el("span",{class:"tr"},el("span",{class:"tm"},ago(t.created),el("span",{html:ICON.chev,style:"display:grid;color:var(--k-label3)"})),bgBadge(bgRun(t.bg))));
  return row}
const IC_PEND=SVG('<path d="M12 8v5M12 16.5h.01"/><circle cx="12" cy="12" r="9"/>',1.8);
const termMenu=t=>[{label:tr("open"),icon:"bubble",onTap:()=>openTerm(t,"chat")},{label:tr("m.term"),icon:ICON.term,onTap:()=>openTerm(t,"term")},
  {label:tr("m.copycmd"),icon:ICON.pc,onTap:()=>copyAttach(t.name)},
  {label:tr(pendMap()[t.name]?.manual&&pendMap()[t.name].state!=="off"?"pd.unmark":"pd.mark"),icon:IC_PEND,onTap:()=>pendMark(t)},"-",{label:tr("m.kill"),icon:ICON.power,destructive:true,onTap:()=>killTerm(t)}];
function sessRow(s,timeFn){
  const pv0=srv(s.preview||""),hasAtt=/\[(?:Attachments|Adjuntos)/.test(pv0);
  const prev=pv0?clean(pv0.replace(/\s*\[(?:Attachments|Adjuntos)[\s\S]*$/,"")+(hasAtt?"  📎":"")):"";
  const tag=s.term?el("span",{class:"tag"},tr("tag.ctl")+" · "):s.live?el("span",{class:"tag live"},tr("f.live")+" · "):null;
  return el("button",{class:"k-row srow","data-sess":s.id,"data-term":s.term||false,onclick:()=>openAny(s)},av(s.agent,s.live?"live":null),
    el("span",{class:"k-t"},el("span",{class:"l1"},el("b",{},srv(s.title)),el("span",{class:"tr",style:"align-self:auto"},el("span",{class:"tm"},timeFn(s.mtime),el("span",{html:ICON.chev,style:"display:grid;color:var(--k-label3)"})))),
      el("small",{},tag,base(s.cwd)+" · "+bgN(s.count,"c.event"),bgRun(s.bg)?" · "+bgN(bgRun(s.bg),"c.proc"):""),
      prev?el("span",{class:"pv"},prev):null))}
const sessMenu=s=>[{label:tr("open"),icon:"bubble",onTap:()=>s.term?openTerm({name:s.term,agent:s.agent,title:s.title}):openSess(s.id)},
  s.term?{label:tr("m.transcript"),icon:ICON.eye,onTap:()=>openSess(s.id)}:null,s.term?{label:tr("m.term"),icon:ICON.term,onTap:()=>openTerm({name:s.term,agent:s.agent,title:s.title},"term")}:null,
  {label:tr("sl.copy"),icon:ICON.copy,onTap:()=>copyText(sessUrl(s.id))}].filter(Boolean);
async function killTerm(t){
  if(!await confirmSheet({title:tr("kill.q"),text:tr("kill.t"),ok:tr("m.kill")}))return false;
  try{await api("/api/kill",{name:t.name});toast(tr("kill.done"));vibe();ROOT.home.tick();return true}catch(e){toast(e.message,true);return false}}
function copyAttach(name){const c="tmux attach -t "+name;(navigator.clipboard&&isSecureContext?navigator.clipboard.writeText(c):Promise.reject()).then(()=>toast(tr("copied")+": "+c),()=>toast(c))}
ROOT.home={kind:"home",ms:3000,sc:T.home.sc,key:"home",renderKey:"",
  render(d){const body=$("#home-body");
    const key=JSON.stringify([d.terminals.map(t=>[t.name,t.title,t.cwd,t.working,t.attention,blk(t)?.id,t.status,t.attached,bgRun(t.bg),ago(t.created),t.prompt?.question?.slice(-1)[0]]),
      d.sessions.slice(0,20).map(s=>[s.id,s.title,s.live,s.term,s.count,bgRun(s.bg),ago(s.mtime),s.preview])]);
    paintLeads();if(key===this.renderKey||busyUI())return;this.renderKey=key;
    const out=[];
    if(!d.terminals.length)out.push(K.empty({icon:"bubble",title:tr("home.none"),text:tr("home.none.t"),action:{text:tr("newchat"),onTap:()=>openLaunch()}}));
    else{out.push(el("div",{class:"k-sec"},el("span",{},tr("home.active"))));
      const list=el("div",{class:"k-list"});out.push(list);
      for(const t of d.terminals){const row=termRow(t);list.append(row);
        K.swipe(row,{trailing:[{label:tr("close"),icon:ICON.power,color:"red",onTap:()=>killTerm(t)}],leading:[{label:tr("terminal"),icon:ICON.term,color:"gray",onTap:()=>openTerm(t,"term")}],full:false});
        K.contextMenu(row,()=>termMenu(t),{radius:26})}}
    const linked=new Set(d.terminals.map(t=>t.session).filter(Boolean));
    const recent=d.sessions.filter(s=>Date.now()/1000-s.mtime<6*3600&&!linked.has(s.id)).slice(0,6);
    out.push(el("div",{class:"k-sec"},el("span",{},tr("home.recent"))));
    if(!recent.length)out.push(el("p",{class:"foot",style:"margin-top:0"},tr("home.nomore")));
    else{const list=el("div",{class:"k-list"});recent.forEach(s=>{const r=sessRow(s,ago);list.append(r);K.contextMenu(r,()=>sessMenu(s),{radius:26})});out.push(list,el("p",{class:"foot"},tr("home.ro")))}
    body.replaceChildren(...out);markSel()},
  tick:guarded(async()=>{const me=ROOT.home;
    try{const d=await refresh();lastErr="";me.render(d)}
    catch(e){lastErr=e.message;if(!cache){me.renderKey="";$("#home-body").replaceChildren(errState(e.message,()=>{$("#home-body").replaceChildren(skelRows(3));me.tick()}))}else paintLeads()}})};
function errState(msg,retry){const e=K.empty({icon:"refresh",title:online?tr("err.load"):tr("err.offline"),text:msg,action:{text:tr("retry"),onTap:retry}});
  if(!online)e.querySelector(".k-eico")?.replaceChildren(K.stateIcon("offline",{size:40}));return e}

/* ---------- Historial ---------- */
let hq="",hf="all";
const histSearch=K.search({placeholder:tr("hist.search"),mount:$("#hist-search"),scroller:T.hist.sc,nav:T.hist.nav,onInput:v=>{hq=v;ROOT.hist.render(cache,true);histFetch()}});
/* text inside conversations: the server's matches for the box, asked 250 ms after typing stops */
const hsrv={q:"",res:[]};let hT=0;
function histFetch(){clearTimeout(hT);const q=hq.trim();
  if(q.length<2){if(hsrv.res.length||hsrv.q){hsrv.q="";hsrv.res=[];ROOT.hist.render(cache,true)}return}
  hT=setTimeout(async()=>{try{const r=await api("/api/search?q="+encodeURIComponent(q));if(hq.trim()!==q)return;hsrv.q=q;hsrv.res=r.results||[];ROOT.hist.render(cache,true)}catch{}},250)}
function histExtra(items){const q=hq.trim();if(q.length<2||hsrv.q!==q||hf==="live")return[];
  const have=new Set(items.map(s=>s.id)),hid=sbPrefs().hidden;
  return hsrv.res.filter(r=>!have.has(r.id)&&!hid.includes(r.id)&&(hf==="all"||r.agent===hf)).map(r=>({...(cache&&cache.sessions.find(s=>s.id===r.id)||{}),...r}))}
const hgGet=()=>store.get("histGroup","date")==="project"?"project":"date";
function chipBtn(label,on,fn){return el("button",{type:"button",class:"hist-chip"+(on?" on":""),"aria-pressed":String(on),onclick:fn},label)}
function histChips(){
  const set=(k,v)=>()=>{if(k==="f")hf=v;else store.set("histGroup",v);histChips();ROOT.hist.render(cache,true)};
  $("#hist-chips").replaceChildren(chipBtn(tr("f.all"),hf==="all",set("f","all")),chipBtn(tr("f.live"),hf==="live",set("f","live")),
    ...AGENT_CATALOG.map(a=>chipBtn(a.label,hf===a.id,set("f",a.id))));
  $("#hist-grp").replaceChildren(chipBtn(tr("sb.bydate"),hgGet()==="date",set("g","date")),chipBtn(tr("sb.byproj"),hgGet()==="project",set("g","project")))}
histChips();
$("#hist-fab").setAttribute("aria-label",tr("newchat"));$("#hist-fab").innerHTML=K.icons.plus;$("#hist-fab").onclick=()=>openLaunch();
let tucked=false;
function histTuck(){}
function histItems(){if(!cache)return[];const ql=hq.trim().toLowerCase();
  const hid=sbPrefs().hidden;
  return cache.sessions.filter(s=>!hid.includes(s.id)&&(hf==="all"||(hf==="live"?s.live:s.agent===hf))&&(!ql||(s.title+" "+(s.cwd||"")+" "+s.preview).toLowerCase().includes(ql)))}
function dayName(sec){const d=new Date(sec*1000),t0=new Date();t0.setHours(0,0,0,0);const d0=new Date(d);d0.setHours(0,0,0,0);const n=Math.round((t0-d0)/864e5);
  if(n<=0)return tr("today");if(n===1)return tr("yesterday");const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
  if(n<7)return cap(d.toLocaleDateString(LOC,{weekday:"long"}));
  return cap(d.toLocaleDateString(LOC,{weekday:"long",day:"numeric",month:"long",year:d.getFullYear()===t0.getFullYear()?undefined:"numeric"}))}
function histRow(s,snip){
  const p=sbPrefs(),pin=p.pinned.includes(s.id),seen=sbSeen()||{},unread=!s.live&&seen[s.id]!=null&&s.mtime>seen[s.id]+1;
  const br=dsk?(sbCwd().get(s.cwd)||{}).branch:null;
  const sub=snip||[agentLabel(s.agent).toLowerCase(),base(s.cwd)].filter(Boolean).join(" · ");
  const r=el("button",{type:"button",class:"hrow","data-sess":s.id,"data-term":s.term||false,onclick:()=>openAny(s)},
    el("span",{class:"hs-i"},K.stateIcon(s.live?"working":unread?"unread":"rest",{size:20})),
    el("span",{class:"hs-t"},el("b",{},p.names[s.id]||srv(s.title)),el("small",{},sub,br?el("span",{class:"hs-br"}," · "+br):null)),
    pin?el("span",{class:"hs-pin",html:IC_PIN,title:tr("sb.pinned")}):null,
    el("span",{class:"hs-m"},ago(s.mtime)));
  K.contextMenu(r,()=>sbMenu(s),{radius:16});
  return r}
ROOT.hist={kind:"hist",ms:5000,sc:T.hist.sc,key:"hist",renderKey:"",
  render(d,force){if(!d)return;const items=histItems();paintLeads();const p=sbPrefs(),mode=hgGet(),extra=histExtra(items);
    const key=JSON.stringify([hq,hf,mode,p.pinned,p.names,dsk,extra.map(s=>[s.id,s.snip]),items.map(s=>[s.id,s.title,s.live,s.term,s.count,s.preview,dayName(s.mtime),ago(s.mtime)])]);
    if((!force&&key===this.renderKey)||busyUI())return;this.renderKey=key;
    const out=[],groups=new Map(),add=(k,s)=>{if(!groups.has(k))groups.set(k,[]);groups.get(k).push(s)};
    const pins=items.filter(s=>p.pinned.includes(s.id)),rest=items.filter(s=>!p.pinned.includes(s.id));
    if(pins.length)groups.set(tr("sb.pinned"),pins);
    for(const s of rest)add(mode==="project"?(base(s.cwd)||"—"):dayName(s.mtime),s);
    for(const[name,arr]of groups){out.push(el("div",{class:"k-sec"},el("span",{},name),el("span",{},arr.length)));
      const list=el("div",{class:"k-list hlist"});arr.forEach(s=>{const r=histRow(s);list.append(r);
        if(!dsk)K.swipe(r,{trailing:[{label:tr("sb.hide"),icon:IC_HIDE,color:"gray",onTap:()=>sbSave({hidden:sbToggle("hidden",s.id)})}],
          leading:[{label:p.pinned.includes(s.id)?tr("sb.unpin"):tr("sb.pin"),icon:IC_PIN,color:"tint",onTap:()=>sbSave({pinned:sbToggle("pinned",s.id)})}],full:false})});out.push(list)}
    if(extra.length){out.push(el("div",{class:"k-sec"},el("span",{},tr("sp.content")),el("span",{},extra.length)));
      const list=el("div",{class:"k-list hlist"});extra.forEach(s=>list.append(histRow(s,s.snip)));out.push(list)}
    if(!out.length)out.push(hq||hf!=="all"?K.empty({icon:"search",title:tr("hist.nores"),text:hq?tr("hist.nomatch",{q:hq.trim()}):tr("hist.nofilter")}):
      K.empty({icon:"clock",title:tr("hist.none"),text:tr("hist.none.t")}));
    else if(!dsk)out.push(el("p",{class:"foot"},tr("hist.swipe")));
    $("#hist-body").replaceChildren(...out);markSel()},
  tick:guarded(async()=>{const me=ROOT.hist;
    try{const d=await refresh();me.render(d)}
    catch(e){if(!cache){me.renderKey="";$("#hist-body").replaceChildren(errState(e.message,()=>{$("#hist-body").replaceChildren(skelRows(4));me.tick()}))}else paintLeads()}})};

/* ---------- Nuevo chat (hoja) y selector de carpeta ---------- */
const EFFN={low:tr("eff.low"),medium:tr("eff.medium"),high:tr("eff.high"),xhigh:tr("eff.xhigh"),max:tr("eff.max")};
function openLaunch(){
  const choices=AGENT_CATALOG.filter(a=>a.installed);
  let agent=store.get("agent","claude"),cwd=store.get("cwd","~/Work"),model="",effort="";
  if(!choices.some(a=>a.id===agent))agent=choices[0]?.id||"claude";
  const cwdV=el("span",{class:"k-v"},cwd);
  const args=el("input",{placeholder:tr("l.optional"),autocapitalize:"off",autocorrect:"off",spellcheck:"false",enterkeyhint:"go","aria-label":tr("l.args"),
    onkeydown:e=>{if(e.key==="Enter"){e.preventDefault();start()}}});
  const err=el("p",{class:"serr",hidden:true});
  const btn=el("button",{class:"k-btn k-lg k-press sbtn",onclick:()=>start()},tr("l.start"));
  /* desktop: model and effort are menus (same component as Home); touch keeps the list and segmented control */
  const mlist=el("div",{class:"k-list"});
  const mmenu=dsk?K.menu({className:"nc-menu",label:tr("model"),minWidth:300,onChange:v=>{model=v}}):null;
  const emenu=dsk?K.menu({className:"nc-menu",label:tr("effort"),search:false,onChange:v=>{effort=v}}):null;
  const modelBox=el("div",{},el("div",{class:"k-sec"},el("span",{},tr("model"))),mmenu?el("div",{class:"nc-mrow"},mmenu.el):mlist);
  const eseg=K.seg({items:[],selected:"def",onChange:v=>effort=v==="def"?"":v});
  const effortBox=el("div",{class:"mdeff"},el("div",{class:"k-sec"},el("span",{},tr("effort"))),emenu?el("div",{class:"nc-mrow"},emenu.el):eseg.el);
  const drawModels=()=>mmenu?mmenu.set(modelItems(agentMeta(agent)),model):mlist.replaceChildren(...(agentMeta(agent).models||[]).map(m=>el("button",{class:"k-row mrow",role:"radio","aria-checked":String(m.id===model),onclick:()=>{model=m.id;drawModels()}},
    el("span",{class:"k-t"},el("b",{},srv(m.label)),el("small",{},srv(m.desc||""))),m.id===model?el("span",{class:"ok",html:ICON.check}):null)));
  const redrawOptions=()=>{const a=agentMeta(agent),caps=a.capabilities||[];model="";effort="";
    modelBox.hidden=!caps.includes("launch_model")||!a.models?.length;effortBox.hidden=!caps.includes("launch_effort");
    onlyFoot.hidden=modelBox.hidden&&effortBox.hidden;
    modeFoot.hidden=!a.launchModeNote;
    modeFoot.textContent=srv(a.launchModeNote||"");
    eseg.set([{id:"def",label:tr("eff.auto")},...(a.efforts||[]).map(id=>({id,label:EFFN[id]||id}))],"def");
    emenu&&emenu.set([{id:"",label:tr("eff.auto")},...(a.efforts||[]).map(id=>({id,label:EFFN[id]||id}))],"");drawModels()};
  const onlyFoot=el("p",{class:"foot"},tr("l.onlythis"));
  const modeFoot=el("p",{class:"foot",hidden:true});
  const claudeOnly=el("div",{},modelBox,effortBox,onlyFoot,modeFoot);
  const seg=K.seg({items:choices.map(a=>({id:a.id,label:a.label,icon:MARK[a.id]||MARK.claude})),selected:agent,onChange:v=>{agent=v;redrawOptions()}});
  redrawOptions();
  const body=el("div",{class:"nchat"},el("div",{class:"agsel"},seg.el),
    el("div",{class:"k-list",style:"margin-top:18px"},
      el("button",{class:"k-row frow",onclick:()=>pickFolder(cwd,v=>{cwd=v;cwdV.textContent=v})},el("span",{class:"k-t"},el("b",{style:"font-weight:400"},tr("folder"))),cwdV,el("span",{html:K.chev,style:"display:grid"})),
      el("label",{class:"k-row frow"},el("span",{class:"k-t"},el("b",{style:"font-weight:400"},tr("l.args"))),args)),
    el("p",{class:"foot"},tr("l.argsnote")),claudeOnly,err,btn);
  const s=K.sheet({title:tr("newchat"),content:body,detents:["medium","large"],detent:1});
  async function start(){if(btn.disabled)return;btn.disabled=true;btn.textContent=tr("l.starting");err.hidden=true;
    try{const r=await api("/api/launch",{agent,cwd,args:args.value,model,effort});store.set("agent",agent);store.set("cwd",cwd);s.close();vibe();
      if(tab!=="home")showTab("home");popToRoot("home");setTimeout(()=>openTerm({name:r.name,agent,title:tr("newchat")}),T.home.views.length?560:0)}
    catch(e){err.textContent=e.message;err.hidden=false;btn.disabled=false;btn.textContent=tr("l.start")}}
}
function pickFolder(cur,done){
  const all=[...new Set((cache?.sessions||[]).map(s=>short(s.cwd)).filter(Boolean).concat((cache?.terminals||[]).map(t=>short(t.cwd))))];
  const inp=el("input",{value:cur,autocapitalize:"off",autocorrect:"off",spellcheck:"false",enterkeyhint:"done","aria-label":tr("pf.path"),
    onkeydown:e=>{if(e.key==="Enter"){e.preventDefault();use(inp.value)}}});
  const use=v=>{v=(v||"").trim();if(!v)return;done(v);s.close()};
  const body=el("div",{},el("div",{class:"fld"},el("span",{html:ICON.folder,style:"display:grid;color:var(--k-label2)"}),inp,
      el("button",{class:"k-btn k-sm k-press",onclick:()=>use(inp.value)},tr("pf.use"))),
    el("p",{class:"foot"},tr("pf.note")),
    all.length?el("div",{class:"k-sec"},el("span",{},tr("pf.recent"))):null,
    all.length?el("div",{class:"k-list",style:"--k-sep-inset:54px"},all.map(c=>el("button",{class:"k-row folder",onclick:()=>use(c)},el("span",{html:ICON.folder,style:"display:grid"}),
      el("span",{class:"k-t"},el("b",{style:"font-weight:400"},base(c)),el("small",{},c)),c===cur?el("span",{class:"ok",html:ICON.check}):null))):null);
  const s=K.sheet({title:tr("folder"),content:body,detents:["large"]});
}

/* ---------- ANSI ---------- */
/* ANSI 16 on the brand dark palette (BRAND.md): black, red, green, yellow, blue, magenta, cyan, white, then bright */
const PAL=["#3A3027","#E5675A","#A3C76A","#E0A84E","#8DB4DC","#F0C27A","#A8998A","#CDBFB0","#8A7B6C","#E5675A","#A3C76A","#E0A84E","#8DB4DC","#F0C27A","#A8998A","#F3EDE6"];
function c256(n){if(n<16)return PAL[n];if(n<232){n-=16;const v=x=>x?55+x*40:0;return`rgb(${v(Math.floor(n/36))},${v(Math.floor(n/6)%6)},${v(n%6)})`}const l=8+(n-232)*10;return`rgb(${l},${l},${l})`}
function ansi(str){
  str=str.replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g,"").replace(/\x1b\[[0-9;?]*[A-LN-Za-ln-z]/g,"").replace(/\x1b[()][A-Z0-9]/g,"");
  const frag=document.createDocumentFragment();let st={};const re=/\x1b\[([0-9;:]*)m/g;let last=0,m;
  const push=t=>{if(!t)return;if(!Object.keys(st).length){frag.append(t);return}
    const s=document.createElement("span");let fg=st.fg,bg=st.bg;if(st.inv){const o=fg;fg=bg||"var(--k-bg)";bg=o||"var(--term-tx)"}
    if(fg)s.style.color=fg;if(bg)s.style.background=bg;if(st.b)s.style.fontWeight="700";if(st.dim)s.style.opacity=".55";if(st.i)s.style.fontStyle="italic";
    if(st.u||st.s)s.style.textDecoration=(st.u?"underline ":"")+(st.s?"line-through":"");
    s.textContent=t;frag.append(s)};
  while((m=re.exec(str))){push(str.slice(last,m.index));last=re.lastIndex;
    const p=m[1]===""?[0]:m[1].split(/[;:]/).map(x=>x===""?0:+x);
    for(let i=0;i<p.length;i++){const c=p[i];
      if(c===0)st={};else if(c===1)st.b=1;else if(c===2)st.dim=1;else if(c===3)st.i=1;else if(c===4)st.u=1;else if(c===7)st.inv=1;else if(c===9)st.s=1;
      else if(c===22){delete st.b;delete st.dim}else if(c===23)delete st.i;else if(c===24)delete st.u;else if(c===27)delete st.inv;else if(c===29)delete st.s;
      else if(c>=30&&c<=37)st.fg=PAL[c-30];else if(c===39)delete st.fg;else if(c>=40&&c<=47)st.bg=PAL[c-40];else if(c===49)delete st.bg;
      else if(c>=90&&c<=97)st.fg=PAL[c-82];else if(c>=100&&c<=107)st.bg=PAL[c-92];
      else if(c===38||c===48){const k=c===38?"fg":"bg";if(p[i+1]===5){st[k]=c256(p[i+2]);i+=2}else if(p[i+1]===2){st[k]=`rgb(${p[i+2]},${p[i+3]},${p[i+4]})`;i+=4}}}}
  push(str.slice(last));return frag}

/* Phone terminal (#381): lines wrap to the screen, so the boxes a wider terminal drew would break over several rows.
   A border row (only box-drawing characters) is cut to `cols` columns; a row framed by │ … │ loses its right edge and the
   padding before it, so its text wraps like any other line. Colour codes are kept. */
const BOX_ROW=/^[\s─━═╌╍┄┅╭╮╰╯┌┐└┘┏┓┗┛├┤┬┴┼╴╶╵╷│┃]*$/,BOX_H=/[─━═╌╍┄┅]/,SGR=/\x1b\[[0-9;:]*m/g;
function wrapBoxes(screen,cols){
  return screen.split("\n").map(l=>{const plain=l.replace(/\x1b\[[0-9;?:]*[A-Za-z]/g,"");
    if(BOX_H.test(plain)&&BOX_ROW.test(plain))return plain.length>cols?(l.match(SGR)||[]).join("")+plain.trimEnd().slice(0,cols):l;
    if(/^\s*[│┃]/.test(plain)&&/[│┃]\s*$/.test(plain))return l.replace(/[ \t]*((?:\x1b\[[0-9;:]*m)*)[│┃]((?:\x1b\[[0-9;:]*m|\s)*)$/,"$1$2");
    return l}).join("\n")}

/* ---------- markdown ---------- */
function esc(s){return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
const emph=s=>esc(s).replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>").replace(/(^|[\s(])\*([^*\s][^*]*?)\*(?=[\s).,:;!?]|$)/g,"$1<em>$2</em>");
const lnk=(href,inner)=>'<a href="'+esc(href)+'"'+(/^(#s=|https?:\/\/[^/]*\/[^#]*#s=)/.test(href)&&sidLocal(href)?"":' target="_blank" rel="noopener"')+">"+inner+"</a>";
const sidLocal=h=>{try{const u=new URL(h,location.href);return u.origin===location.origin&&u.pathname===location.pathname&&/^#s=/.test(u.hash)}catch{return false}};
/* a bare address ends before trailing punctuation, and before a closing parenthesis it did not open */
function urlEnd(u){const n=c=>u.split(c).length-1;
  while(/[.,;:!?'"]$/.test(u)||(u.endsWith(")")&&n(")")>n("(")))u=u.slice(0,-1);return u}
/* text outside code: markdown links [text](url) and bare http(s) addresses become links */
let SID_ON=false;
const SID_RE=()=>new RegExp("\\b(?:(?:"+[...new Set([...AGENT_CATALOG.map(a=>a.id),"claude","codex","gemini"])].map(a=>a.replace(/[^\w-]/g,"")).filter(Boolean).join("|")+"):(?=[A-Za-z0-9_.-]*\\d)[A-Za-z0-9_-][A-Za-z0-9_.-]{6,}[A-Za-z0-9_]|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?![\\w-])","gi");
const sidSpan=t=>'<span class="sid-c" data-sid="'+esc(t)+'">'+esc(t)+"</span>";
/* session ids in text (agent:id or a bare UUID) are marked; the chat upgrades the ones that name a real session into links */
function emphSid(s){if(!SID_ON)return emph(s);let out="",at=0;
  for(const m of s.matchAll(SID_RE())){out+=emph(s.slice(at,m.index))+sidSpan(m[0]);at=m.index+m[0].length}
  return out+emph(s.slice(at))}
function linkify(s){let out="",at=0;
  for(const m of s.matchAll(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|https?:\/\/[^\s<>"'`]+/g)){
    if(m[1]){out+=emphSid(s.slice(at,m.index))+lnk(m[2],emph(m[1]));at=m.index+m[0].length;continue}
    const u=urlEnd(m[0]);if(!/^https?:\/\/./.test(u))continue;
    out+=emphSid(s.slice(at,m.index))+lnk(u,esc(u));at=m.index+u.length}
  return out+emphSid(s.slice(at))}
/* an inline code span that is exactly one address opens it, keeping the code style */
function inline(s){return s.split(/(`[^`\n]+`)/).map((p,i)=>{if(!(i%2))return linkify(p);const c=p.slice(1,-1);
  return /^https?:\/\/[^\s<>"'`]+$/.test(c)?lnk(c,"<code>"+esc(c)+"</code>"):"<code>"+(SID_ON&&new RegExp("^"+SID_RE().source+"$","i").test(c)?sidSpan(c):esc(c))+"</code>"}).join("")}
/* HTML and SVG blocks of an agent message (#328): a Preview / Code switch, the preview in an iframe with sandbox="allow-scripts"
   and no allow-same-origin, so the page runs with an opaque origin and cannot reach adrar's cookie, token, API or document.
   A script appended to the page reports its height with postMessage; the frame follows it between PV_MIN and pvMax(). */
const PV_LANG=/^(html?|svg)$/i,PV_MIN=80,pvMax=()=>Math.round(Math.min(640,Math.max(240,innerHeight*.7)));
const PV_SIZE='<script>(()=>{let l=0;const s=()=>{const d=document.documentElement,h=Math.ceil(Math.max(d.getBoundingClientRect().height,document.body?document.body.scrollHeight:0));if(h!==l){l=h;parent.postMessage({adrarPv:h},"*")}};addEventListener("load",s);if(window.ResizeObserver){const r=new ResizeObserver(s);r.observe(document.documentElement);if(document.body)r.observe(document.body)}s()})()<\/script>';
/* Keeps a chat block off the network (#357): inline code, data: and blob:, and libraries from a few public CDNs, which only
   serve code (the same list as the server's PREVIEW_CDNS); nothing it could send what it shows to. Goes after a doctype so
   the page keeps standards mode; a page's own policy can only narrow it. */
const PV_CDN="https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com https://esm.sh";
const PV_CSP=`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' data: blob: ${PV_CDN}; style-src 'unsafe-inline' ${PV_CDN} https://fonts.googleapis.com; font-src data: ${PV_CDN} https://fonts.gstatic.com; img-src data: blob:; media-src data: blob:; connect-src data: blob: ${PV_CDN}; worker-src blob:; frame-src data: blob:; form-action 'none'">`;
function pvCsp(doc){const m=/^\s*<!doctype[^>]*>/i.exec(doc);return m?m[0]+PV_CSP+doc.slice(m[0].length):PV_CSP+doc}
function pvDoc(lang,code){
  return pvCsp(/^svg$/i.test(lang)?'<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0}body{display:flex;justify-content:center;padding:12px;box-sizing:border-box}svg{max-width:100%;height:auto}</style></head><body>'+code+"</body></html>":code)+PV_SIZE}
const pvFrame=(doc,cls)=>`<iframe class="${cls}" sandbox="allow-scripts" referrerpolicy="no-referrer" title="${esc(tr("pv.frame"))}" srcdoc="${esc(doc)}"></iframe>`;
function pvBlock(lang,code){
  return'<div class="cb cb-pv"><div class="pv-hd"><span class="lang">'+esc(lang)+'</span><span class="pv-sw" role="tablist">'
    +'<button type="button" role="tab" class="pv-t" data-v="pv" aria-selected="true">'+tr("pv.preview")+'</button>'
    +'<button type="button" role="tab" class="pv-t" data-v="code" aria-selected="false">'+tr("pv.code")+'</button></span>'
    +'<button type="button" class="pv-x" aria-label="'+esc(tr("pv.expand"))+'" title="'+esc(tr("pv.expand"))+'">'+ICON.expand+'</button>'
    +'<button class="cpy" type="button">'+tr("copy")+'</button></div>'
    +'<pre class="code" hidden>'+esc(code)+'</pre><div class="pv-box">'+pvFrame(pvDoc(lang,code),"pv-f")+"</div></div>"}
/* pinch to zoom (#420): the script that reports pinches, added to the large preview of a chat block (the server adds it to files) */
let pvPinchP=null;
const pvPinch=()=>pvPinchP||(pvPinchP=fetch("/ui/pv-pinch.js").then(r=>r.ok?r.text():"").then(t=>t?"<script>"+t.replace(/<\/script/gi,"<\\/script")+"<\/script>":"").catch(()=>{pvPinchP=null;return""}));
async function pvOpen(cb){const doc=pvDoc(cb.querySelector(".lang").textContent,cb.querySelector("pre").textContent);return pvSheet({doc:doc+await pvPinch()})}
/* The large preview: {doc} (a chat block, srcdoc) or {url, name} (an HTML file served sandboxed under /preview/, #339) */
function pvSheet(o){
  const frame=()=>o.url?`<iframe class="pv-big" sandbox="allow-scripts" referrerpolicy="no-referrer" title="${esc(tr("pv.frame"))}" src="${esc(o.url)}"></iframe>`:pvFrame(o.doc,"pv-big");
  const stage=el("div",{class:"pv-stage",html:frame()});
  const reload=el("button",{type:"button",class:"pv-rl","aria-label":tr("pv.reload"),title:tr("pv.reload"),html:ICON.refresh,onclick:()=>{stage.innerHTML=frame()}});
  const bar=el("div",{class:"pv-bar"});
  if(K.device.kind!=="phone"){const w=K.seg({items:[{id:"wide",label:tr("pv.wide")},{id:"phone",label:tr("pv.phone")}],selected:"wide",onChange:v=>stage.classList.toggle("narrow",v==="phone")});bar.append(w.el)}
  /* zoom (#409): the page is laid out at stage/zoom and scaled, so a page wider than a phone fits when zoomed out */
  /* pinch (#420): while the fingers move only the scale changes (--pv-v); the layout width follows when they lift */
  const ZS=[.25,.33,.5,.67,.75,.9,1,1.25,1.5,2],ZMIN=ZS[0],ZMAX=ZS[ZS.length-1];let z=1,z0=1,s0=0;
  const zl=el("span",{class:"pv-zl","aria-live":"polite"});
  const setZ=(v,live)=>{z=Math.max(ZMIN,Math.min(ZMAX,v));stage.style.setProperty("--pv-v",z);if(!live)stage.style.setProperty("--pv-z",z);
    zl.textContent=Math.round(z*100)+"%";zo.disabled=z<=ZMIN+1e-3;zp.disabled=z>=ZMAX-1e-3};
  const step=d=>{if(s0)return;setZ(d>0?(ZS.find(x=>x>z+1e-3)??ZMAX):([...ZS].reverse().find(x=>x<z-1e-3)??ZMIN))};
  const zo=el("button",{type:"button",class:"pv-rl pv-zb","aria-label":tr("pv.zoomOut"),title:tr("pv.zoomOut"),html:ICON.minus,onclick:()=>step(-1)});
  const zp=el("button",{type:"button",class:"pv-rl pv-zb","aria-label":tr("pv.zoomIn"),title:tr("pv.zoomIn"),html:ICON.plus,onclick:()=>step(1)});
  zl.addEventListener("click",()=>{if(!s0)setZ(1)});
  /* d: the distance between the fingers on screen; the zoom follows its change since they went down */
  stage.pvPinch=(k,d)=>{if(k==="start"&&d>0){z0=z;s0=d}else if(k==="move"&&s0&&d>0)setZ(z0*d/s0,true);else if(k==="end"&&s0){s0=0;setZ(z)}};
  bar.append(el("span",{class:"pv-zm"},zo,zl,zp),reload);setZ(1);
  if(o.url)bar.append(el("a",{class:"pv-rl pv-nt",href:o.url,target:"_blank",rel:"noopener noreferrer","aria-label":tr("pv.newtab"),title:tr("pv.newtab"),html:ICON.ext}));
  const s=K.sheet({title:o.name||tr("pv.title"),content:el("div",{class:"pv-wrap"},bar,stage),detents:["large"]});s.el.classList.add("pv-sheet");return s}
/* the Preview chip of an .html file the agent wrote: asks the server for its /preview/ address */
const PV_FILE=/\.html?$/i;
function pvFileChip(path,cwd){
  const name=path.split("/").pop();
  const b=el("button",{type:"button",class:"pv-file k-press",title:path},el("span",{class:"pv-fi",html:ICON.monitor}),el("span",{class:"pv-fn"},name),el("span",{class:"pv-fl"},tr("pv.file")));
  b.addEventListener("click",async()=>{if(b.disabled)return;b.disabled=true;
    try{const d=await api("/api/preview",{path,cwd:cwd||undefined});pvSheet({url:d.url,name:d.name})}catch(e){toast(tr("pv.fail")+(e.message?": "+e.message:""),true)}
    finally{b.disabled=false}});
  return b}
document.addEventListener("click",e=>{
  const t=e.target.closest(".cb-pv .pv-t");
  if(t){const cb=t.closest(".cb-pv"),code=t.dataset.v==="code";cb.querySelectorAll(".pv-t").forEach(b=>b.setAttribute("aria-selected",String(b===t)));
    cb.querySelector("pre").hidden=!code;cb.querySelector(".pv-box").hidden=code;return}
  const x=e.target.closest(".cb-pv .pv-x");if(x)pvOpen(x.closest(".cb-pv"))});
/* a pinch reported by the large preview's page: only from that frame, a distance in pixels, and the zoom is clamped */
addEventListener("message",e=>{const k=e.data&&e.data.adrarPinch;if(e.origin!=="null"||!["start","move","end"].includes(k))return;
  const d=+e.data.d;if(!isFinite(d)||d<0||d>1e5)return;
  for(const f of document.querySelectorAll(".pv-sheet iframe.pv-big"))if(f.contentWindow===e.source){f.parentElement.pvPinch?.(k,d);break}});
addEventListener("message",e=>{const h=e.data&&e.data.adrarPv;if(e.origin!=="null"||typeof h!=="number"||!isFinite(h))return;
  for(const f of document.querySelectorAll("iframe.pv-f"))if(f.contentWindow===e.source){f.style.height=Math.min(Math.max(Math.round(h),PV_MIN),pvMax())+"px";break}});
/* md(text, {preview}): preview turns complete ```html / ```svg blocks into previews (only for agent messages, never for GitHub text) */
function md(src,o={}){
  SID_ON=!!o.sid;try{return mdBody(src,o)}finally{SID_ON=false}}
function mdBody(src,o){
  const L=src.split("\n"),out=[];let i=0,para=[],list=null;
  const fp=()=>{if(para.length){out.push("<p>"+para.map(inline).join("<br>")+"</p>");para=[]}};
  const fl=()=>{if(list){out.push(`<${list.t}>`+list.items.map(x=>"<li>"+inline(x)+"</li>").join("")+`</${list.t}>`);list=null}};
  while(i<L.length){const l=L[i];let m;
    if(/^\s*```/.test(l)){fp();fl();const lang=l.replace(/^\s*```/,"").trim().split(/\s/)[0];const b=[];i++;while(i<L.length&&!/^\s*```/.test(L[i]))b.push(L[i++]);const closed=i<L.length;i++;
      if(o.preview&&closed&&PV_LANG.test(lang)&&b.join("").trim()){out.push(pvBlock(lang,b.join("\n")));continue}
      out.push('<div class="cb">'+(lang?'<span class="lang">'+esc(lang)+'</span>':'')+'<button class="cpy" type="button">'+tr("copy")+'</button><pre class="code">'+esc(b.join("\n"))+"</pre></div>");continue}
    if(/^\s*\|.*\|\s*$/.test(l)){fp();fl();const rows=[];while(i<L.length&&/^\s*\|.*\|\s*$/.test(L[i]))rows.push(L[i++]);
      const cells=r=>r.trim().replace(/^\||\|$/g,"").split("|").map(c=>c.trim());
      const body=rows.filter(r=>!/^\s*\|[\s:|-]+\|\s*$/.test(r));
      out.push("<table>"+body.map((r,j)=>"<tr>"+cells(r).map(c=>j?`<td>${inline(c)}</td>`:`<th>${inline(c)}</th>`).join("")+"</tr>").join("")+"</table>");continue}
    if((m=l.match(/^(#{1,6})\s+(.*)/))){fp();fl();out.push('<h4 data-l="'+m[1].length+'">'+inline(m[2])+"</h4>")}
    else if((m=l.match(/^\s*[-*•]\s+(.*)/))){fp();if(list?.t!=="ul"){fl();list={t:"ul",items:[]}}list.items.push(m[1])}
    else if((m=l.match(/^\s*\d+[.)]\s+(.*)/))){fp();if(list?.t!=="ol"){fl();list={t:"ol",items:[]}}list.items.push(m[1])}
    else if(/^\s*$/.test(l)){fp();fl()}
    else if(list&&/^\s{2,}\S/.test(l)){list.items[list.items.length-1]+=" "+l.trim()}
    else{fl();para.push(l)}
    i++}
  fp();fl();return out.join("")}

/* Session links: ids found by md() are asked about in batches and the real ones become in-app links */
const SID_RES=new Map();   // id -> [full id or null, time]
const sidKnown=id=>{const r=SID_RES.get(id);return r&&(r[0]||Date.now()-r[1]<30000)?r:null};
function sidApply(sp){const r=SID_RES.get(sp.dataset.sid);if(!r||!r[0]||sp.dataset.r==="1")return;
  const s=cache&&cache.sessions.find(x=>x.id===r[0]);sp.dataset.r="1";sp.dataset.open=r[0];
  sp.classList.add("sess-lk");sp.setAttribute("role","link");sp.tabIndex=0;sp.title=s?(sbPrefs().names[s.id]||srv(s.title)):tr("sl.open")}
async function sidScan(root){const sp=[...root.querySelectorAll(".sid-c:not([data-r])")];if(!sp.length)return;
  const need=[...new Set(sp.map(x=>x.dataset.sid))].filter(i=>!sidKnown(i));
  for(let i=0;i<need.length;i+=50){const b=need.slice(i,i+50);
    try{const r=await api("/api/session/resolve?ids="+b.map(encodeURIComponent).join(","));for(const x of b)SID_RES.set(x,[(r.ids||{})[x]||null,Date.now()])}catch{}}
  sp.forEach(sidApply)}
const sidHash=h=>{const m=/^#s=([^&]+)$/.exec(h||"");let id="";try{id=m?decodeURIComponent(m[1]):""}catch{}return/^[A-Za-z0-9_-]+:[A-Za-z0-9_.-]+$/.test(id)?id:""};
const sessUrl=id=>location.origin+location.pathname+"#s="+encodeURIComponent(id);
document.addEventListener("click",e=>{
  const l=e.target.closest&&e.target.closest(".sess-lk");if(l&&l.dataset.open){e.preventDefault();openSess(l.dataset.open);return}
  const a=e.target.closest&&e.target.closest(".md a[href]");if(!a||e.defaultPrevented||e.button)return;
  const h=a.getAttribute("href")||"";const id=sidHash(h.startsWith("#")?h:h.startsWith(location.origin+"/")?new URL(h).hash:"");
  if(id&&(h.startsWith("#")||new URL(h).pathname===location.pathname)){e.preventDefault();openSess(id)}});
document.addEventListener("keydown",e=>{if(e.key!=="Enter")return;const l=e.target.closest&&e.target.closest(".sess-lk");if(l&&l.dataset.open){e.preventDefault();openSess(l.dataset.open)}});
addEventListener("hashchange",()=>{const id=sidHash(location.hash);if(id)openSess(id)});

/* ---------- renderizador de la conversación (compartido) ---------- */
function Chat(agent,cwdOf){
  const node=el("div",{class:"chat"});
  let group=null,lastTool=null,lastTurn=0,lastKind=null,count=0;
  const showTools=()=>store.get("tools",true);
  const rel=t=>{const c=cwdOf&&cwdOf();return c&&t.startsWith(c.replace(/\/$/,"")+"/")?t.slice(c.replace(/\/$/,"").length+1):t};   // paths inside the project folder are shown relative to it
  function toolGroup(){
    if(group&&lastKind==="tool")return group;
    const list=el("div",{class:"list"}),label=el("span",{class:"lbl"},""),spin=K.stateIcon("loading.tool",{size:14}),icon=K.stateIcon("free",{size:18});spin.classList.add("tsp");
    const d=el("details",{class:"tools"},el("summary",{},el("span",{class:"ic"},icon),label,spin,el("span",{class:"chev",html:ICON.chev})),list);
    group={d,list,label,spin,icon,n:0,errs:0,names:[],first:null,files:new Set(),test:"",pv:null,pvs:new Set()};if(dsk)d.open=true;node.append(d);return group}
  /* «3 actions · 2 files · tests pass»: files are the paths of the edit and write calls, tests the last command that looks like a test run */
  function updGroup(g){const more=g.files.size||g.test?[g.files.size?tr("tools.files",{n:g.files.size}):"",g.test?tr(g.test==="ok"?"tools.testok":"tools.testbad"):""].filter(Boolean).join(" · "):[...new Set(g.names)].slice(0,3).join(", ");
    g.icon.setState(g.errs?"error.processing":"free");
    g.label.textContent=(g.n===1?`${g.first.name} · ${rel((g.first.text||"").split("\n")[0]).replace(/^\/home\/[^/]+/,"~").slice(0,60)}`:tr("tools.n",{n:g.n})+" · "+more)+(g.errs?" · "+tr("tools.err",{n:g.errs}):"");}
  function add(e){count++;
    if(e.k==="user"){const t=Date.parse(e.ts)||0;if(t-lastTurn>10*60e3)node.append(el("div",{class:"turn-time"},hm(e.ts)));lastTurn=t;
      node.querySelectorAll(".umsg.pending").forEach(n=>n.remove());onUser?.(e);
      if(group)group.spin.remove();
      node.append(userMsg(e.text));lastKind="user";group=null;lastTool=null}
    else if(e.k==="agent"){if(group)group.spin.remove();
      const am=el("div",{class:"msg agent md k-select",html:md(e.text,{preview:true,sid:true})});sidScan(am);
      node.append(am,el("div",{class:"acts"},el("button",{"aria-label":tr("copy"),title:tr("copy"),html:ICON.copy,onclick:ev=>{copyText(e.text);const b=ev.currentTarget;b.innerHTML=ICON.check;setTimeout(()=>b.innerHTML=ICON.copy,1500)}})));
      lastKind="agent";group=null;lastTool=null}
    else if(e.k==="tool"){
      const g=toolGroup();g.n++;g.first=g.first||e;g.names.push(e.name);const txt=e.text||"";
      if(/^(Edit|Write|MultiEdit|NotebookEdit|apply_patch)$/.test(e.name)&&txt.trim())g.files.add(rel(txt.split("\n")[0].trim()));
      const fp=txt.split("\n")[0].trim();
      if(/^(Edit|Write|MultiEdit)$/.test(e.name)&&PV_FILE.test(fp)&&!g.pvs.has(fp)){g.pvs.add(fp);   // an HTML file: a Preview chip under the group, shown even when it is folded
        if(!g.pv){g.pv=el("div",{class:"pv-files"});g.d.after(g.pv)}g.pv.append(pvFileChip(fp,cwdOf&&cwdOf()))}
      updGroup(g);
      const d=el("details",{class:"tool"+(/^(Bash|shell|run_command|exec)$/.test(e.name)&&/\b(test|tests|pytest|jest|vitest|unittest|tox)\b/.test(txt)?" tst-cmd":"")},el("summary",{},el("span",{class:"ic2","aria-hidden":"true",html:/^(Edit|Write|MultiEdit|NotebookEdit|apply_patch|Read)$/.test(e.name)?ICON.file:/^(Bash|shell|run_command|exec)$/.test(e.name)?ICON.term:ICON.wrench}),el("span",{class:"tn"},e.name),el("span",{class:"ta"},rel(txt.split("\n")[0])),el("span",{class:"tst wait"},"…")));
      if(txt.includes("\n")||txt.length>60)d.append(el("pre",{class:"k-select"},txt));g.list.append(d);lastTool=d;lastKind="tool";
      g.d.hidden=!showTools()}
    else if(e.k==="result"){
      if(lastTool&&!lastTool.dataset.done){lastTool.dataset.done=1;const st=lastTool.querySelector(".tst");st.classList.remove("wait");st.innerHTML=e.error?ICON.x:ICON.check;
        if(e.error){lastTool.classList.add("err");group.errs++}
        if(lastTool.classList.contains("tst-cmd"))group.test=e.error?"bad":"ok";
        updGroup(group);if(e.text)lastTool.append(el("pre",{class:"k-select"},e.text))}
      else if(e.error){node.append(el("div",{class:"notice err k-select"},e.text));lastKind="notice"}}
    else if(e.k==="compact"){if(group)group.spin.remove();
      const btn=el("button",{class:"k-btn k-sm k-press",onclick:()=>handoff(sid,btn)},tr("cont.btn"));
      node.append(sumMark(tr("sum.compacted"),e.text,sid?el("div",{class:"cact"},btn):null));lastKind="notice";group=null;lastTool=null}
    else{node.append(el("div",{class:"notice k-select"},srv(e.text)));lastKind="notice"}
  }
  let onUser=null,sid=null;
  function pending(text){node.querySelectorAll(".hello").forEach(n=>n.remove());node.append(userMsg(text,true))}
  function finish(){node.querySelectorAll(".tools .tsp").forEach(s=>s.remove())}
  function setTools(on){store.set("tools",on);node.querySelectorAll("details.tools").forEach(d=>d.hidden=!on)}
  return{node,add,pending,finish,setTools,set onUser(f){onUser=f},set sid(v){sid=v},get count(){return count},reset(){node.replaceChildren();group=null;lastTool=null;lastTurn=0;lastKind=null;count=0}};
}
function jumpButton(ent){
  const b=el("button",{class:"jump k-glass k-press off","aria-label":tr("jump"),html:ICON.down,onclick:()=>ent.sc.scrollTo({top:ent.sc.scrollHeight,behavior:"smooth"})});
  ent.el.append(b);let off=true;
  ent.sc.addEventListener("scroll",()=>{const v=nearBottom(ent.sc);if(v!==off){off=v;b.classList.toggle("off",v)}},{passive:true});return b}
function typingRow(){const txt=el("small");const n=el("div",{class:"typing",hidden:true},el("span",{class:"bub","aria-hidden":"true"},K.stateIcon("working",{size:16})),txt);
  return{node:n,set(on,s){n.hidden=!on;if(on&&txt.textContent!==s)txt.textContent=s}}}

/* ---------- agente controlable: conversación / terminal ---------- */
/* ---------- terminal real del escritorio (xterm.js, cargado solo aquí) ---------- */
let xtLoad=null;
function loadXterm(){
  if(window.Terminal&&window.FitAddon)return Promise.resolve();
  if(xtLoad)return xtLoad;
  const script=src=>new Promise((ok,ko)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=()=>ko(new Error(src));document.head.append(s)});
  document.head.append(el("link",{rel:"stylesheet",href:"/ui/vendor/xterm/xterm.css"}));
  xtLoad=script("/ui/vendor/xterm/xterm.js").then(()=>script("/ui/vendor/xterm/addon-fit.js")).catch(e=>{xtLoad=null;throw e});
  return xtLoad}
/* Clipboard write that also works where the async clipboard is unavailable (plain http on a private address) */
async function copyText(t){
  try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(t);return true}}catch{}
  const ta=document.createElement("textarea");ta.value=t;ta.setAttribute("readonly","");ta.style.cssText="position:fixed;top:-1000px;opacity:0";
  const prev=document.activeElement;document.body.append(ta);ta.select();let ok=false;try{ok=document.execCommand("copy")}catch{}
  ta.remove();try{prev&&prev.focus&&prev.focus({preventScroll:true})}catch{}return ok}
function XTerm(name,host,banner){
  const cs=getComputedStyle(document.documentElement);
  const term=new Terminal({fontFamily:cs.getPropertyValue("--k-mono").trim()||"monospace",fontSize:13,scrollback:5000,cursorBlink:true,allowProposedApi:true,
    theme:{background:cs.getPropertyValue("--k-code-bg").trim()||"#14100C",foreground:cs.getPropertyValue("--term-tx").trim()||"#F3EDE6",cursor:"#E0A84E",selectionBackground:"#4A3B2C",
      black:PAL[0],red:PAL[1],green:PAL[2],yellow:PAL[3],blue:PAL[4],magenta:PAL[5],cyan:PAL[6],white:PAL[7],brightBlack:PAL[8],brightRed:PAL[9],brightGreen:PAL[10],brightYellow:PAL[11],brightBlue:PAL[12],brightMagenta:PAL[13],brightCyan:PAL[14],brightWhite:PAL[15]}});
  const fit=new FitAddon.FitAddon();term.loadAddon(fit);term.open(host);
  let es=null,id=null,dead=false,tries=0,timer=null,rsz=null,sent=[0,0],buf="",busy=false,flushT=null;
  const post=(path,body)=>fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const fitNow=()=>{try{fit.fit()}catch{}};
  const sendSize=()=>{if(!id||term.cols===sent[0]&&term.rows===sent[1])return;sent=[term.cols,term.rows];post("/api/term/resize",{id,cols:term.cols,rows:term.rows}).catch(()=>{})};
  async function flush(){flushT=null;if(busy||!buf||!id)return;busy=true;const data=buf.slice(0,16384);buf=buf.slice(data.length);
    try{await post("/api/term/input",{id,data})}catch{}busy=false;if(buf)flush()}
  term.onData(d=>{buf+=d;if(!flushT&&!busy)flushT=setTimeout(flush,10)});
  const paste=async()=>{try{const t=await navigator.clipboard.readText();if(t)term.paste(t)}catch{toast(tr("xt.paste.no"),true)}};
  const copySel=quiet=>{const t=term.getSelection();if(!t)return false;copyText(t).then(ok=>{if(!quiet||!ok)toast(ok?tr("xt.copied"):tr("xt.copy.no"),!ok)});return true};
  term.attachCustomKeyEventHandler(e=>{
    if(e.type!=="keydown")return true;
    if(e.ctrlKey&&e.shiftKey&&!e.altKey){
      if(e.code==="KeyC"){copySel(false);return false}
      if(e.code==="KeyV")return false}   // el navegador lanza el evento paste, que xterm ya gestiona
    // Ctrl+C with a selection copies it (without a selection it still interrupts); Ctrl+Insert and Meta+C copy
    // (desktops that offer a universal copy key send Ctrl+Insert); Shift+Insert pastes
    if(e.ctrlKey&&!e.shiftKey&&!e.altKey&&!e.metaKey&&e.code==="KeyC"&&term.hasSelection()){copySel(false);term.clearSelection();e.preventDefault();return false}
    if((e.ctrlKey&&!e.shiftKey&&e.code==="Insert")||(e.metaKey&&!e.ctrlKey&&e.code==="KeyC")){copySel(false);e.preventDefault();return false}
    if(e.shiftKey&&!e.ctrlKey&&e.code==="Insert"){e.preventDefault();paste();return false}
    return true});
  /* Copy on select (desktop, on by default): the selection goes to the clipboard as soon as the mouse is released.
     Inside programs that use the mouse (tmux, editors), hold Shift while dragging to select. */
  let selT=null;
  term.onSelectionChange(()=>{clearTimeout(selT);if(!store.get("xtCopySel",true))return;selT=setTimeout(()=>{if(term.hasSelection())copySel(false)},180)});
  host.addEventListener("contextmenu",e=>{e.preventDefault();if(!copySel(false))paste()});   // right click: copy the selection, or paste
  /* Links: the web addresses on the screen and recent history, read by the server with folded lines joined,
     so a long sign-in address comes back whole. Each one can be copied or opened. */
  const lb=el("button",{class:"xt-links",type:"button",title:tr("xt.links.t"),"aria-label":tr("xt.links.t")},el("span",{class:"xt-li",html:K.icons.link||""}),el("span",{},tr("xt.links")));
  lb.addEventListener("mousedown",e=>e.preventDefault());
  lb.addEventListener("click",async()=>{let d;try{d=await api("/api/term/links?name="+encodeURIComponent(name))}catch{d={links:[]}}
    const ls=(d&&d.links)||[];
    if(!ls.length){toast(tr("xt.links.none"));return}
    K.popover(lb,{label:tr("xt.links"),align:"end",minWidth:320,search:ls.length>8,
      items:ls.map(u=>({id:u,label:u.length>70?u.slice(0,69)+"…":u,desc:tr("xt.links.d")})),
      onPick:it=>{copyText(it.id).then(ok=>toast(ok?tr("xt.copied"):tr("xt.copy.no"),!ok))}})});
  if(getComputedStyle(host).position==="static")host.style.position="relative";
  host.append(lb);
  function connect(){
    clearTimeout(timer);if(dead)return;es?.close();id=null;
    fitNow();sent=[term.cols,term.rows];
    es=new EventSource(`/api/term/stream?name=${encodeURIComponent(name)}&cols=${term.cols}&rows=${term.rows}`);
    es.addEventListener("hello",e=>{id=JSON.parse(e.data).id;tries=0;banner(false);term.reset();if(buf)flush()});
    es.onmessage=e=>{const b=atob(e.data),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);term.write(u)};
    es.addEventListener("end",()=>drop());
    es.onerror=()=>drop()}
  function drop(){es?.close();es=null;id=null;banner(true);
    timer=setTimeout(connect,Math.min(10000,500*2**tries++))}
  const ro=new ResizeObserver(()=>{clearTimeout(rsz);rsz=setTimeout(()=>{fitNow();sendSize()},80)});ro.observe(host);
  fitNow();connect();
  {const a=document.activeElement;if(!a||a===document.body||host.contains(a))term.focus()}   // a late mount must not steal focus from a field or dialog
  return{term,reconnect(){tries=0;connect()},focus:()=>term.focus(),
    destroy(){dead=true;clearTimeout(timer);clearTimeout(rsz);clearTimeout(flushT);ro.disconnect();es?.close();term.dispose()}}}

function TermView(ent,name,agent0,mode0){
  const namedAgent=name.match(new RegExp("^"+PREFIX+"([^-]+)-"))?.[1];
  const agent=agent0||(AGENT_CATALOG.some(a=>a.id===namedAgent)||AG[namedAgent]?namedAgent:"claude");
  const v=ent.el,sc=ent.sc;
  let mode=mode0||store.get("mode","chat"),fs=store.get("fs",12),fitted=false,lastScreen="",sid=null,since=0,state={},liveKey="",dead=false;
  const ctl={kind:"term",name,ms:1300,key:{t:"term",name,agent},setMode:m=>setMode(m),prefill:t=>prefill(t)};
  ent._d={st:"free",branch:"",psub:"",details:true,mode:()=>mode,setMode:m=>setMode(m)};
  navTitle(ent,"",agentLabel(agent));
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let rec=null;
  // compositor
  const live=el("div",{class:"live",hidden:true});
  const K2=[["C-c","Ctrl+C","stop"],["Escape","Esc"],["Enter","⏎"],["Up","↑"],["Down","↓"],["1","1"],["2","2"],["3","3"],["Tab","Tab"],["BTab","⇧Tab"],["BSpace","⌫"],["Left","←"],["Right","→"]];
  const keys=el("div",{class:"keys",hidden:true},K2.map(([k,l,c])=>el("button",{class:c||"",onclick:()=>key(k)},l)));
  const ta=el("textarea",{rows:1,placeholder:tr("c.msgto",{a:agentLabel(agent)}),autocapitalize:"sentences","aria-label":tr("c.msg")});
  const sendBtn=el("button",{class:"csend k-press","aria-label":tr("c.send"),html:ICON.send,onclick:()=>state.working&&!ta.value.trim()&&!atts.length?key("Escape"):send()});
  const micBtn=el("button",{class:"cmic","aria-label":tr("c.dictate"),html:ICON.mic,onclick:dictate});
  const attBtn=el("button",{class:"cplus k-glass k-press","aria-label":tr("c.attach"),html:ICON.plus,onclick:openAttach});
  const tray=el("div",{class:"tray",hidden:true});
  // barra de controles dentro del campo (solo en el escritorio, lo decide el CSS): adjuntar, skills y comandos, modelo
  const ctb=el("div",{class:"ctb"},el("button",{class:"ctool","aria-label":tr("c.attach"),title:tr("c.attach"),html:ICON.plus,onclick:openAttach}),
    el("button",{class:"ctool","aria-label":tr("sk.title"),title:tr("sk.title"),html:ICON.slash,onclick:()=>openSkills()}),
    agent==="claude"?el("button",{class:"ctool cmodel",title:tr("mdl.title"),"aria-label":tr("mdl.title"),onclick:openModel},el("span",{class:"cml"},agentLabel(agent)),el("span",{class:"cchev",html:ICON.down})):null);
  const modelChip=ctb.querySelector(".cml");
  const sugs=el("div",{class:"sugs k-glass",hidden:true,role:"listbox","aria-label":tr("sk.title")});
  const pick=(accept,capture,multiple=true)=>{const i=el("input",{type:"file",accept,capture,multiple,hidden:true,onchange:()=>{addFiles([...i.files]);i.value=""}});return i};
  const inCam=pick("image/*","environment",false),inMedia=pick("image/*,video/*"),inFile=pick("");
  const cap=el("div",{class:"cap k-glass",onclick:e=>{if(e.target===e.currentTarget)ta.focus()}},tray,el("div",{class:"cin"},ta,el("span",{class:"cbtns"},micBtn,sendBtn)),ctb);
  const wbch=el("div",{class:"wbchips",hidden:true});
  const sgChip=el("button",{type:"button",class:"sgchip"}),sgRow=el("div",{class:"sgrow",hidden:true},sgChip);
  const sbar=el("div",{class:"sbar",hidden:true}),sbPop=el("div",{class:"sbpop k-glass",hidden:true,role:"dialog","aria-label":tr("sb.bgtitle")});
  const footer=el("footer",{class:"composer"},live,sugs,keys,wbch,sgRow,sbPop,sbar,el("div",{class:"crow"},attBtn,cap),inCam,inMedia,inFile);
  v.append(footer);
  const ro=new ResizeObserver(()=>v.style.setProperty("--fh",footer.offsetHeight+"px"));ro.observe(footer);
  // texto preparado por el banco de trabajo: se deja en el campo, nunca se envía solo
  function prefill(t){if(mode==="term"&&xtHost)setMode("chat");ta.value=t;autoH();updSend();ta.focus()}
  // fichas «Cambios +a −d» y «#N» sobre el compositor del escritorio; en el móvil, la fila de rama, PR y terminal bajo la cabecera
  let chipT=0;const cx={ch:null,x:null};
  async function chips(){clearTimeout(chipT);if(dead||!v.isConnected)return;let again=12000;
    if(K.visible!==false){
      try{const [c,x]=await Promise.allSettled([fetch("/api/changes?term="+encodeURIComponent(name),{cache:"no-store"}).then(r=>r.ok?r.json():null),
          fetch("/api/context?term="+encodeURIComponent(name),{cache:"no-store"}).then(r=>r.ok?r.json():null)]);
        const ch=c.value&&c.value.available?c.value:null,p=x.value&&x.value.github&&x.value.github.pr;
        cx.ch=ch;cx.x=x.value||null;if(x.value&&x.value.github&&x.value.github.loading)again=3000;
        if(dsk){wbch.replaceChildren(...[ch&&(ch.add||ch.del||ch.files.length)?el("button",{type:"button",class:"wbchip",onclick:()=>wbOpen("changes")},tr("wb.changes")+" ",el("span",{class:"wb-a"},"+"+ch.add)," ",el("span",{class:"wb-d"},"−"+ch.del)):null,
          p?el("button",{type:"button",class:"wbchip",onclick:()=>wbOpen("pr")},"#"+p.number):null].filter(Boolean));
        wbch.hidden=!wbch.firstChild}
        setHead({branch:cbBranchName(cx.x,cx.ch)});drawRow()}catch{}}
    chipT=setTimeout(chips,again)}
  // chip row (phone): branch, pull request with its checks, terminal
  const row=el("div",{class:"ch-chips",role:"group","aria-label":tr("ch.chips"),hidden:true});
  const prState=pr=>{const it=pr.check_items||[];return it.some(c=>c.group==="failed")?"bad":it.some(c=>c.group==="pending")?"run":it.length?"ok":""};
  function drawRow(){
    row.hidden=dsk;v.classList.toggle("has-chips",!dsk);if(dsk)return;
    const b=cbBranchName(cx.x,cx.ch),pr=cx.x&&cx.x.github&&cx.x.github.pr,tgt={kind:"term",name},onTerm=()=>setMode("term"),ps=pr?prState(pr):"";
    const chip=(cls,kids,fn,label)=>el("button",{type:"button",class:"ch-chip k-press "+cls,onclick:fn,"aria-label":label||null},...kids);
    row.replaceChildren(...[
      b?chip("br",[el("span",{html:ICON.git,class:"ci"}),el("span",{class:"cn"},b)],()=>openDetails(tgt,{tab:"branch",onTerm}),tr("cx.branch")+" "+b):null,
      pr?chip("pr",[K.stateIcon(ps==="bad"?"error.checks":ps==="run"?"working.checks":ps==="ok"?"done.checks":"rest",{size:14}),el("span",{class:"cn"},"#"+pr.number+(ps?" · "+tr("ch.prc."+ps):""))],()=>openDetails(tgt,{tab:"checks",onTerm}),tr("ch.pr")+" #"+pr.number):null,
      mode==="term"?chip("md",[el("span",{html:ICON.chat,class:"ci"}),el("span",{class:"cn"},tr("ch.chat"))],()=>setMode("chat")):chip("md",[el("span",{html:ICON.term,class:"ci"}),el("span",{class:"cn"},tr("terminal"))],onTerm)
    ].filter(Boolean))}
  /* the header follows the state of the agent, its branch and the phone subtitle */
  function setHead(p){const d=ent._d,k=JSON.stringify(d.st+"|"+d.branch+"|"+d.psub);Object.assign(d,p);if(JSON.stringify(d.st+"|"+d.branch+"|"+d.psub)!==k)navSet(ent)}
  v.append(row);
  setTimeout(chips,600);
  const autoH=()=>{if(dsk){ta.style.height="0";ta.style.height=Math.min(ta.scrollHeight,Math.round(innerHeight*.4))+"px"}   // escritorio: crece hasta el 40 % de la altura
    else{ta.style.height="44px";ta.style.height=Math.min(ta.scrollHeight,160)+"px"}};
  ta.addEventListener("input",()=>{autoH();updSend();suggest()});
  ta.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing&&(dsk||matchMedia("(pointer:fine)").matches)){e.preventDefault();send()}});
  if(wide())setTimeout(()=>{if(!document.activeElement?.matches?.("input,textarea,[contenteditable]"))ta.focus({preventScroll:true})},380);   // PC: listo para escribir
  ta.addEventListener("paste",e=>{const f=[...(e.clipboardData?.files||[])];if(f.length){e.preventDefault();addFiles(f)}});
  for(const n of [sc,footer]){
    n.addEventListener("dragover",e=>{if(e.dataTransfer?.types?.includes("Files")){e.preventDefault();sc.classList.add("drop")}});
    n.addEventListener("dragleave",()=>sc.classList.remove("drop"));
    n.addEventListener("drop",e=>{sc.classList.remove("drop");if(e.dataTransfer?.files?.length){e.preventDefault();addFiles([...e.dataTransfer.files])}})}
  function updSend(){const empty=!ta.value.trim()&&!atts.length,stopMode=state.working&&empty;
    sendBtn.innerHTML=stopMode?ICON.stop:ICON.send;sendBtn.setAttribute("aria-label",stopMode?tr("c.stop"):tr("c.send"));
    // en la conversación, vacío = sin botón (sale el micrófono, como en Mensajes); en la terminal, vacío envía Enter
    const showSend=!empty||stopMode||mode==="term"||!SR;
    sendBtn.disabled=(empty&&!stopMode&&mode==="chat")||dead;
    sendBtn.setAttribute("aria-hidden",String(!showSend));micBtn.setAttribute("aria-hidden",String(showSend));micBtn.hidden=!SR}
  function dictate(){
    if(rec){rec.stop();return}
    rec=new SR();rec.lang=window.AdrarI18n.lang==="es"?"es-ES":"en-US";rec.interimResults=true;rec.continuous=true;const b=ta.value?ta.value.replace(/\s*$/," "):"";
    rec.onresult=e=>{let t="";for(const r of e.results)t+=r[0].transcript;ta.value=b+t;autoH();updSend()};
    rec.onerror=e=>{if(e.error!=="aborted"&&e.error!=="no-speech")toast(tr("c.dict.err",{e:e.error}),true)};
    rec.onend=()=>{rec=null;micBtn.classList.remove("rec")};
    try{rec.start();micBtn.classList.add("rec")}catch(e){rec=null;toast(tr("c.mic.err"),true)}}

  // ---- skills y comandos: al escribir «/» (o «$» en Codex) salen sugerencias; la hoja los lista todos
  let skills=null,skillsAt=0;
  let skillsRev=0;   // la tienda cambia el contador al instalar o quitar un plugin
  async function loadSkills(){if(skills&&skillsRev===(window.AdrarStoreRev||0)&&Date.now()-skillsAt<60e3)return skills;skillsRev=window.AdrarStoreRev||0;
    try{const r=await api("/api/skills?name="+encodeURIComponent(name));skills=r.skills||[];skillsAt=Date.now()}catch(e){if(!skills)throw e}
    return skills}
  const SRC=["Project","Personal","Plugin","Synced","Codex","Built-in"];   // valores que envía el servidor
const SRCL={Project:"sk.project",Personal:"sk.personal",Plugin:"sk.plugin",Synced:"sk.synced",Codex:"sk.codex","Built-in":"sk.builtin"};
const srcL=x=>SRCL[x]?tr(SRCL[x]):x;
  const skillMatch=(list,q)=>{q=q.toLowerCase();return list.filter(s=>!q||s.name.toLowerCase().includes(q)||q.length>2&&s.desc.toLowerCase().includes(q))
    .sort((a,b)=>(b.name.toLowerCase().startsWith(q))-(a.name.toLowerCase().startsWith(q))||SRC.indexOf(a.src)-SRC.indexOf(b.src))};
  function useSkill(sk){const rest=ta.value.replace(/^[\/$][\w.:-]*\s?/,"");ta.value=sk.insert+rest;autoH();updSend();sugs.hidden=true;footer.classList.remove("sugon");
    ta.focus();const n=sk.insert.length;ta.setSelectionRange(n,n)}
  const skillRow=(sk,cls)=>el("button",{class:"k-row skrow2"+(cls||""),role:"option",onclick:()=>useSkill(sk)},
    el("span",{class:"k-t"},el("b",{},sk.insert.trim()),sk.desc?el("small",{},srv(sk.desc)):null),el("span",{class:"k-v"},srcL(sk.src)));
  let sugQ=null;
  async function suggest(){const m=/^([\/$])([\w.:-]*)$/.exec(ta.value);
    if(!m||dead){sugQ=null;sugs.hidden=true;footer.classList.remove("sugon");return}
    const q=ta.value;sugQ=q;let list;try{list=await loadSkills()}catch{return}
    if(sugQ!==q)return;
    const hits=skillMatch(list.filter(s=>s.insert[0]===m[1]||m[1]==="/"),m[2]).slice(0,6);
    sugs.replaceChildren(...hits.map(sk=>skillRow(sk)),el("button",{class:"k-row skall",onclick:openSkills},el("span",{class:"k-t"},el("b",{},tr("sk.all")))));
    sugs.hidden=!hits.length;footer.classList.toggle("sugon",!!hits.length)}
  function openSkills(){sugs.hidden=true;footer.classList.remove("sugon");
    const box=el("div",{class:"skl"},el("div",{class:"k-row"},el("span",{class:"k-t"},el("small",{class:"ld"},K.stateIcon("loading.data",{size:14}),tr("loading")))));
    const inp=el("input",{placeholder:tr("search"),autocapitalize:"off",autocorrect:"off",spellcheck:"false",enterkeyhint:"search","aria-label":tr("sk.search"),
      oninput:()=>draw()});
    let all=[];
    function draw(){const hits=skillMatch(all,inp.value.trim().replace(/^[\/$]/,""));
      if(!hits.length)return box.replaceChildren(el("div",{class:"k-row"},el("span",{class:"k-t"},el("small",{},tr("sk.nomatch")))));
      const groups=inp.value.trim()?[["",hits]]:SRC.map(g=>[g,hits.filter(h=>h.src===g)]).filter(([,l])=>l.length);
      box.classList.toggle("grp",!inp.value.trim());
      box.replaceChildren(...groups.flatMap(([g,l])=>[g?el("div",{class:"k-sec"},el("span",{},g==="Built-in"?tr("sk.builtins"):g==="Synced"?tr("sk.account"):srcL(g))):null,
        el("div",{class:"k-list"},l.map(sk=>skillRow(sk)))].filter(Boolean)))}
    const s=K.sheet({title:tr("sk.title"),detents:["large"],content:el("div",{},el("div",{class:"fld"},el("span",{html:ICON.spark,style:"display:grid;color:var(--k-label2)"}),inp),
      el("p",{class:"foot"},agent==="codex"?tr("sk.note.codex"):tr("sk.note")),box,
      agent==="claude"?el("div",{class:"k-list"},el("button",{class:"k-row skstore",onclick:()=>{s.close();window.AdrarStore.openStore({agent})}},el("span",{class:"k-t"},el("b",{},tr("st.more.row")),el("small",{},tr("st.sub"))),el("span",{html:K.chev,style:"display:grid"}))):null)});
    box.addEventListener("click",e=>{if(e.target.closest(".skrow2"))s.close()});
    loadSkills().then(l=>{all=l;draw()},e=>box.replaceChildren(el("div",{class:"k-row"},el("span",{class:"k-t"},el("small",{},e.message)))))}

  // ---- modelo y esfuerzo (Claude): el menú de /model de la terminal, manejado desde una hoja; solo afecta a este chat
  let modelNow=null;   // lo recién elegido, hasta que la transcripción lo confirme
  const EFF=EFFN;
  function openModel(){
    if(agent!=="claude")return sendText("/model");
    let data=null,pickN=null,eff=null,applied=false,busy=false;
    const list=el("div",{class:"k-list mdl"},el("div",{class:"k-row"},el("span",{class:"k-t"},el("small",{},tr("mdl.opening")))));
    const seg=K.seg({items:[],onChange:v=>eff=v});
    const effNote=el("p",{class:"foot"},tr("mdl.effnote"));
    const effBox=el("div",{class:"mdeff",hidden:true},el("div",{class:"k-sec"},el("span",{},tr("effort"))),seg.el,effNote);
    const btn=el("button",{class:"k-btn k-lg k-press sbtn",disabled:true,onclick:apply},tr("apply"));
    const warn=el("p",{class:"foot mwarn",hidden:true},tr("mdl.warn"));
    let more=false;
    const s=K.sheet({title:tr("mdl.title"),detents:["large"],content:el("div",{},effBox,el("div",{class:"k-sec"},el("span",{},tr("model"))),list,
      warn,el("p",{class:"foot"},tr("mdl.only")),btn),
      onClose:()=>{if(!applied)api("/api/model",{name,action:"cancel"}).catch(()=>{})}});
    const cur=()=>data.models.find(m=>m.n===pickN);
    // arriba, Predeterminado y el más nuevo de cada familia; los demás, plegados en «Otros modelos»
    const FAM={opus:tr("mdl.opus"),sonnet:tr("mdl.sonnet"),haiku:tr("mdl.haiku"),fable:tr("mdl.fable")};
    const fam=x=>(x.label.split(" ")[0]||"").toLowerCase(),isDef=x=>x.n===1&&/^Default/.test(x.label);
    function draw(){const m=cur(),seen=new Set(),main=[],rest=[];
      for(const x of data.models){if(isDef(x)||!seen.has(fam(x))){if(!isDef(x))seen.add(fam(x));main.push(x)}else rest.push(x)}
      if(rest.some(x=>x.n===pickN))more=true;
      const row=x=>el("button",{class:"k-row mrow",role:"radio","aria-checked":String(x.n===pickN),onclick:()=>{pickN=x.n;draw()}},
        el("span",{class:"k-t"},el("b",{},isDef(x)?tr("default"):x.label),
          el("small",{},isDef(x)?(x.desc.split(" · ")[0]||"")+" · "+tr("mdl.defnote"):FAM[fam(x)]||x.desc)),
        x.n===pickN?el("span",{class:"ok",html:ICON.check}):null);
      list.replaceChildren(...main.map(row),...(rest.length?(more?rest.map(row):[el("button",{class:"k-row mrow mmore",onclick:()=>{more=true;draw()}},
        el("span",{class:"k-t"},el("b",{},tr("mdl.more"))),el("span",{class:"k-v"},String(rest.length)),el("span",{html:K.chev,style:"display:grid"}))]):[]));
      warn.hidden=!(chat&&chat.count)||pickN===data.current;
      effBox.hidden=!data.effort;effBox.classList.toggle("off",!m.effort);
      effNote.textContent=m.effort?tr("mdl.effnote"):tr("mdl.noeff");btn.disabled=false}
    api("/api/model",{name,action:"open"}).then(r=>{data=r;pickN=r.current;eff=r.effort;
        seg.set(r.efforts.map(id=>({id,label:EFF[id]||id})),r.effort);draw()},
      e=>list.replaceChildren(el("div",{class:"k-row"},el("span",{class:"k-t"},el("small",{},e.message)))));
    async function apply(){if(busy||!data)return;busy=true;btn.disabled=true;btn.textContent=tr("applying");
      try{const r=await api("/api/model",{name,action:"set",n:pickN,effort:cur().effort?eff:null});applied=true;s.close();vibe();
        modelNow={label:r.model,was:state.model||""};toast(tr("mdl.set",{m:r.model+(r.effort?" · "+tr("effort").toLowerCase()+" "+(EFF[r.effort]||r.effort).toLowerCase():"")}));setTimeout(tick,300)}
      catch(e){busy=false;btn.disabled=false;btn.textContent=tr("apply");toast(e.message,true)}}
  }

  // ---- adjuntos y comandos (hoja)
  const atts=[];
  function openAttach(){
    let s;const run=fn=>()=>{s.close();fn()};
    const tile=(icon,color,label,fn)=>el("button",{class:"tile",onclick:run(fn)},el("span",{class:"ti",style:"background:"+color,html:icon}),label);
    const cmds=(agentMeta(agent).commands||[]).map(c=>[c.id.includes("model")?ICON.spark:c.id.includes("permission")||c.id.includes("approval")?ICON.shield:c.id.includes("compact")?ICON.lines:c.id.includes("clear")||c.id.includes("new")?ICON.refresh:ICON.lines,srv(c.label),c.display,async()=>{
      if(c.kind==="model")return openModel();
      if(c.kind==="key")return key(c.key);
      if(c.confirm&&!(await confirmSheet({title:tr("nc.q"),text:tr("nc.t"),ok:tr("nc.ok"),destructive:false})))return;
      sendText(c.text);
    }]).concat([[mode==="term"?ICON.chat:ICON.term,mode==="term"?tr("m.chat"):tr("m.term"),"",()=>setMode(mode==="term"?"chat":"term")] ]);
    // los selectores de archivos se abren en el mismo toque (iOS solo los abre dentro de un gesto)
    s=K.sheet({title:tr("att.title"),detents:["medium","large"],content:el("div",{},
      el("div",{class:"tiles"},
        tile(ICON.camera,"#6B5A4A",tr("att.camera"),()=>inCam.click()),
        tile(ICON.image,"#B45309",tr("att.photos"),()=>inMedia.click()),
        tile(ICON.file,"#2F5D8A",tr("att.file"),()=>inFile.click()),
        tile(ICON.monitor,"#4D7C0F",tr("att.shot"),()=>capturePC("screenshot")),
        tile(ICON.board,"#92400E",tr("att.clip"),()=>capturePC("clipboard")),
        tile(ICON.spark,"#78350F",tr("sk.title"),()=>openSkills()),
        agent==="claude"?tile(ICON.spark,"#4D7C0F",tr("st.title"),()=>window.AdrarStore.openStore({agent})):null),
      el("p",{class:"foot",style:"text-align:center;margin-top:14px"},tr("att.note")),
      el("div",{class:"k-sec"},el("span",{},tr("att.cmds"))),
      el("div",{class:"k-list",style:"--k-sep-inset:52px"},cmds.map(([ic,l,k,fn])=>el("button",{class:"k-row crow2",onclick:run(fn)},el("span",{html:ic,style:"display:contents"}),
        el("span",{class:"k-t"},el("b",{style:"font-weight:400"},l)),k?el("span",{class:"k-v"},k):null))))})}
  function renderTray(){
    tray.hidden=!atts.length;
    tray.replaceChildren(...atts.map(a=>{
      const ext=(a.name.split(".").pop()||"").slice(0,4),kids=[];
      if(a.type.startsWith("image/")&&a.url)kids.push(el("img",{src:a.url,alt:""}));
      else if(a.type.startsWith("video/")&&a.url)kids.push(el("video",{src:a.url,muted:true,playsinline:true,preload:"metadata"}));
      else kids.push(el("span",{html:a.type.startsWith("audio/")?ICON.music:ICON.file,style:"display:contents"}),el("span",{class:"ext"},ext),el("span",{class:"fn"},a.name));
      if(a.status!=="ok")kids.push(el("span",{class:"prog"},a.status==="err"?tr("err"):el("span",{class:"pg"},K.stateIcon(a.status==="prep"?"loading":"uploading",{size:16}),a.status==="prep"?null:el("span",{class:"pc"},Math.round(a.p*100)+"%"))));
      kids.push(el("button",{class:"x","aria-label":tr("remove"),html:ICON.x,onclick:()=>{a.xhr?.abort();atts.splice(atts.indexOf(a),1);renderTray();updSend()}}));
      const n=el("div",{class:"att"+(a.status==="err"?" err":""),title:a.name+(a.err?" — "+a.err:"")},kids);
      n.querySelector("svg")?.classList.add("ic");return n}));
    updSend()}
  const shrink=shrinkImg;
  function addFiles(files){
    for(const f0 of files){
      if(f0.size>100*1048576){toast(tr("att.max",{f:f0.name}),true);continue}
      const a={name:f0.name||tr("att.defname"),type:f0.type||"application/octet-stream",size:f0.size,status:"prep",p:0,url:/^(image|video)\//.test(f0.type)?URL.createObjectURL(f0):null};
      atts.push(a);
      shrink(f0).then(f=>{if(!atts.includes(a))return;a.status="up";a.name=f.name;a.type=f.type||a.type;renderTray();
        const x=a.xhr=new XMLHttpRequest();
        x.open("POST",`/api/upload?name=${encodeURIComponent(name)}&filename=${encodeURIComponent(f.name||"file")}`);
        x.upload.onprogress=e=>{if(e.lengthComputable){a.p=e.loaded/e.total;const pr=tray.children[atts.indexOf(a)]?.querySelector(".prog .pc");if(pr)pr.textContent=Math.round(a.p*100)+"%"}};
        x.onload=()=>{let j={};try{j=JSON.parse(x.responseText)}catch{}
          if(x.status===200&&j.path){a.info=j;a.status="ok"}else{a.status="err";a.err=j.error||tr("err.http",{n:x.status});toast(a.name+": "+a.err,true)}renderTray()};
        x.onerror=()=>{a.status="err";a.err=tr("err.offline");renderTray()};
        x.send(f)});
    }
    renderTray()}
  async function capturePC(what){
    const a={name:what==="screenshot"?"screenshot.png":"clipboard",type:what==="screenshot"?"image/png":"application/octet-stream",size:0,status:"prep",p:0};
    atts.push(a);renderTray();
    try{const j=await api("/api/capture",{name,what});Object.assign(a,{info:j,status:"ok",name:j.name,type:j.type,size:j.size,url:j.type.startsWith("image/")?fileURL(j.path):null})}
    catch(e){atts.splice(atts.indexOf(a),1);toast(e.message,true)}
    renderTray()}

  // ---- contenidos: conversación o terminal a pantalla completa
  let chat=null,pre=null,xt=null,xtHost=null;
  // escritorio: terminal real a pantalla completa (sin barra de teclas ni compositor); el servidor reparte la salida en directo
  function openXterm(){
    footer.style.display="none";
    const host=xtHost=el("div",{class:"tpane xt"});
    const ban=el("div",{class:"xt-ban",hidden:true},K.stateIcon("offline.terminal",{size:16}),el("span",{},tr("xt.off")),el("button",{class:"k-btn k-gray k-sm",type:"button",onclick:()=>xt?.reconnect()},tr("xt.reconnect")));
    v.insertBefore(host,footer);host.append(ban);
    const body=el("div",{class:"xt-body"});host.prepend(body);
    loadXterm().then(()=>{if(xtHost!==host)return;xt=XTerm(name,body,on=>{ban.hidden=!on})}).catch(()=>{ban.hidden=false})}

  const bgp=BgPanel(),typing=typingRow();
  const tail=el("div",{class:"tail"},bgp.node,typing.node);
  jumpButton(ent);
  const modeIcon=()=>mode==="term"?ICON.chat:ICON.term;
  const navActs=()=>[{id:"more",icon:"more",label:tr("more"),onTap:()=>navMenu(ent,"more",moreItems())}];
  function moreItems(){const tools=store.get("tools",true);
    const common=[{label:tr("cx.details"),icon:ICON.lines,onTap:()=>dsk?dskDetails():openDetails({kind:"term",name},{onTerm:()=>setMode("term")})},{label:tr("mdl.title"),icon:ICON.spark,onTap:openModel},state.session?{label:tr("hdf.menu"),icon:ICON.chat,onTap:()=>handoffSheet(state.session,agent,name)}:null,{label:tr("rl.menu"),icon:ICON.shield,onTap:()=>rulesChatSheet({term:name})},agent==="claude"?{label:tr("m.perm"),icon:ICON.shield,onTap:()=>key("BTab")}:null,
      {label:tr("m.copycmd"),icon:ICON.pc,onTap:()=>copyAttach(name)},"-",{label:tr("m.kill"),icon:ICON.power,destructive:true,onTap:kill}];
    return (mode==="term"&&xtHost?[]:mode==="term"?[{label:tr("m.bigger"),icon:ICON.textUp,onTap:()=>zoom(1)},{label:tr("m.smaller"),icon:ICON.textDn,onTap:()=>zoom(-1)},
      {label:fitted?tr("m.orig"):tr("m.fit"),icon:ICON.fit,onTap:()=>fit(!fitted)}]:
      [{label:tools?tr("m.hidetools"):tr("m.showtools"),icon:ICON.wrench,onTap:()=>{chat&&chat.setTools(!tools)}}]).concat(common).filter(Boolean)}
  function setMode(m){mode=m;store.set("mode",m);lastScreen="";since=0;liveKey="";
    v.classList.toggle("tmode",m==="term");v.classList.toggle("k-scheme-dark",m==="term");
    xt?.destroy();xt=null;xtHost?.remove();xtHost=null;footer.style.display="";
    keys.hidden=m!=="term"||dsk;pre?.remove();pre=null;sc.replaceChildren();chat=null;
    navSet(ent,{actions:navActs()});updSend();
    if(m==="term"&&dsk)openXterm();
    else if(m==="term"){pre=el("pre",{class:"tpane k-select",style:`--fs:${fs}px`},tr("c.connecting"));v.insertBefore(pre,footer)}
    else{chat=newChat();sc.append(chat.node,tail);showPending()}
    placeLive();drawRow();
    tick();
  }
  /* PC and tablet: the waiting question sits in the transcript, after the last message (as on the boards); on the phone it stays above the composer, within thumb reach */
  const inFlow=()=>dsk&&mode==="chat";
  function placeLive(){if(inFlow()){if(live.parentNode!==sc)sc.insertBefore(live,tail)}else if(live.parentNode!==footer)footer.prepend(live)}
  const pend=pendingBy[name]||(pendingBy[name]=[]);
  function newChat(){const c=Chat(agent,()=>state.cwd);
    // al llegar a la transcripción un mensaje enviado desde aquí, deja de estar pendiente
    // by its text first: matching by time alone leaves a copy behind when the phone's clock and the server's differ
    c.onUser=e=>{const t=Date.parse(e.ts)||0,n=pnorm(e.text);let i=n?pend.findIndex(p=>pnorm(p.text)===n):-1;if(i<0)i=pend.findIndex(p=>t>=p.at-15e3);if(i>=0)pend.splice(i,1)};return c}
  function showPending(){if(!chat)return;
    for(let i=pend.length-1;i>=0;i--)if(Date.now()-pend[i].at>15*60e3)pend.splice(i,1);
    chat.node.querySelectorAll(".umsg.pending").forEach(n=>n.remove());pend.forEach(p=>chat.pending(p.text))}
  let sending=false;   // a second tap or Enter while the first send is still on its way would send the text twice
  async function send(){if(sending)return;let t=ta.value;
    if(atts.some(a=>a.status==="up"||a.status==="prep"))return toast(tr("att.wait"));
    const ready=atts.filter(a=>a.status==="ok");
    if(!t.trim()&&!ready.length)return key("Enter");
    if(!dsk&&!ready.length&&state.attention&&state.prompt?.options?.some(o=>o.other)&&!state.prompt.multi){otherIn.value=t;ta.value="";autoH();updSend();return sendOther()}
    if(ready.length)t=(t.trim()||(ready.length===1?"I am sending you this file.":"I am sending you these files."))+attBlock(ready.map(a=>a.info));
    sending=true;sendBtn.dataset.busy="1";
    try{await api("/api/send",{name,text:t});ta.value="";autoH();pend.push({text:t,at:Date.now()});vibe();
      atts.length=0;renderTray();if(mode==="chat"&&chat){showPending();sc.scrollTop=sc.scrollHeight}updSend();setTimeout(tick,300)}catch(e){toast(e.message,true)}
    finally{sending=false;delete sendBtn.dataset.busy}}
  async function sendText(t){try{await api("/api/send",{name,text:t});setTimeout(tick,300)}catch(e){toast(e.message,true)}}
  async function key(k){try{await api("/api/key",{name,key:k});vibe();liveKey="";setTimeout(tick,250)}catch(e){toast(e.message,true)}}
  async function kill(){if(await killTerm({name})){const t=T[tab];if(t.views.includes(ctl))t.st.pop()}}
  async function blkAnswer(b,ok){
    const what=(b.text||"").trim(),fence=what?"\n```\n"+what+"\n```":"";
    const t=ok?`I approve the action Claude Code just blocked (${b.tool||"tool"}). Retry it as is:`+fence
      :`I do not approve the blocked action (${b.tool||"tool"}). Continue without it or tell me what alternative you propose.`;
    try{await api("/api/send",{name,text:t});blkHide(b.id);pend.push({text:t,at:Date.now()});vibe();liveKey="";renderLive();
      if(mode==="chat"&&chat){showPending();sc.scrollTop=sc.scrollHeight}emitAgents(lastTerms);setTimeout(tick,300)}catch(e){toast(e.message,true)}}
  // respuesta libre («Type something»): un campo en la tarjeta; al enviar, flechas hasta esa línea y se escribe en ella
  let otherOpen=false;
  const otherIn=el("textarea",{class:"k-field oth",rows:1,placeholder:tr("ch.otherph"),"aria-label":tr("ch.otherph"),
    onkeydown:e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();sendOther()}else if(e.key==="Escape"){e.preventDefault();otherOpen=false;liveKey="";renderLive()}}});
  async function sendOther(){
    const p=state.prompt,o=p?.options?.find(x=>x.other),t=otherIn.value.trim();
    if(!t){otherIn.focus();return}
    if(!o||o.move==null){toast(tr("ask.typegone"),true);return}
    try{const k=o.move<0?"Up":"Down";for(let i=0;i<Math.abs(o.move);i++)await api("/api/key",{name,key:k});
      // en selección múltiple el texto deja la opción marcada y se confirma con «Enviar»; si no, Enter la envía
      await api("/api/send",{name,text:t,enter:!p.multi});
      otherIn.value="";otherOpen=false;vibe();liveKey="";setTimeout(tick,250)}catch(e){toast(e.message,true)}}
  async function choose(o){
    if(o.other){otherOpen=true;liveKey="";renderLive();otherIn.focus();return}
    if(o.key)return key(o.key);
    try{const k=o.move<0?"Up":"Down";for(let i=0;i<Math.abs(o.move);i++)await api("/api/key",{name,key:k});await key("Enter")}catch(e){toast(e.message,true)}}
  function zoom(d){fs=Math.max(8,Math.min(20,fs+d));store.set("fs",fs);pre?.style.setProperty("--fs",fs+"px")}
  function charSize(){const s=el("span",{style:"visibility:hidden;position:absolute;white-space:pre"},"M".repeat(50));pre.append(s);const b=s.getBoundingClientRect();s.remove();return{w:b.width/50,h:b.height}}
  async function fit(on){if(!pre)return;
    try{if(on){const c=charSize();const cols=Math.floor((pre.clientWidth-26)/c.w),rows=Math.floor((pre.clientHeight-20)/c.h);
        await api("/api/resize",{name,cols,rows});toast(tr("fit.to",{c:cols,r:rows}))}
      else{await api("/api/resize",{name,auto:true});toast(tr("m.orig"))}
      fitted=on;setTimeout(tick,300)}catch(e){toast(e.message,true)}}

  // sugerencia (texto fantasma del campo de la CLI) y barra de estado (modo, rama, agentes en segundo plano, avisos)
  const sbDismissed=()=>store.get("sbdis","");
  function useSuggestion(){const t=state.live?.suggestion;if(!t||ta.value)return false;ta.value=t;autoH();updSend();ta.focus();ta.setSelectionRange(t.length,t.length);drawExtras(state.live||{});return true}
  // one click sends it when Settings > General > Suggestions says so; Tab always only fills the composer
  function chipSuggestion(){if(!sgSend())return useSuggestion();const t=state.live?.suggestion;if(!t||ta.value)return;ta.value=t;send()}
  sgChip.addEventListener("click",chipSuggestion);
  ta.addEventListener("keydown",e=>{if(e.key==="Tab"&&!e.shiftKey&&!ta.value&&mode==="chat"&&state.live?.suggestion&&!state.attention){e.preventDefault();useSuggestion()}});
  ta.addEventListener("input",()=>drawExtras(state.live||{}));
  function drawExtras(lv){
    const sg=!dead&&!state.attention&&!ta.value&&mode==="chat"&&lv.mode==="input"?lv.suggestion:"";
    sgRow.hidden=!sg;
    if(sg){const s=sgSend();sgChip.textContent=tr(s?"sg.slabel":"sg.label",{t:sg});sgChip.setAttribute("aria-label",tr(s?"sg.saria":"sg.aria",{t:sg}));sgChip.title=sg}
    const f=lv.footer||{},bgl=f.background?.length?f.background:(state.bg||[]).filter(b=>b.state==="running").map(b=>({name:srv(b.title),activity:"",elapsed:bgDur(b.since),tokens:""}));
    const ml=f.mode_label?(MODES[state.mode||""]??f.mode_label.replace(/\s*mode$/,"")):"",note=(f.notices||[]).find(n=>n!==sbDismissed());
    const parts=[];
    if(ml&&ml!==MODES[""])parts.push(el("span",{class:"sbc mode"},ml));
    if(f.branch)parts.push(el("span",{class:"sbc br",title:tr("sb.branch")},f.branch));
    if(bgl.length)parts.push(el("button",{type:"button",class:"sbc bgb","aria-expanded":String(!sbPop.hidden),onclick:e=>{e.stopPropagation();sbPop.hidden=!sbPop.hidden;drawExtras(state.live||{})}},K.stateIcon("working.background",{size:12}),tr("sb.bg",{n:bgl.length})));
    if(note)parts.push(el("span",{class:"sbc note"},el("span",{class:"nt"},note),el("button",{type:"button","aria-label":tr("sb.dismiss"),onclick:()=>{store.set("sbdis",note);liveKey="";renderLive()}},"×")));
    sbar.replaceChildren(...parts);sbar.hidden=!parts.length;
    if(!bgl.length)sbPop.hidden=true;
    sbPop.replaceChildren(el("b",{},tr("sb.bgtitle")),...bgl.map(b=>el("div",{class:"sbp"},el("span",{class:"n"},b.name),b.activity?el("span",{class:"a"},b.activity):null,
      el("span",{class:"m"},[b.elapsed,b.tokens?tr("sb.tokens",{n:b.tokens}):""].filter(Boolean).join(" · ")))));
  }
  document.addEventListener("click",e=>{if(!sbPop.hidden&&!sbPop.contains(e.target)){sbPop.hidden=true;drawExtras(state.live||{})}});
  function renderLive(){
    const p=state.prompt;
    const b=!state.attention&&blk(state);
    const lv=state.live||{},wk=!state.attention&&!b&&lv.mode==="working"?lv.working:null;
    const k=JSON.stringify([state.attention,p,dead,b&&b.id,wk,lv.suggestion,lv.footer,sbDismissed(),sgSend()]);if(k===liveKey)return;liveKey=k;
    drawExtras(lv);
    const out=[];
    if(dead)out.push(el("div",{class:"gone k-glass"},tr("gone")));
    else if(state.attention&&p){
      const hasOther=!!p.options?.some(o=>o.other);
      if(!hasOther)otherOpen=false;
      const q=p.question||[];
      const card=el("div",{class:"ask k-glass",role:"group","aria-label":tr("ask.needs",{a:agentLabel(agent)})});
      // header: PC and tablet "Waiting for you", phone "<agent> asks you"
      card.append(el("div",{class:"ask-h"},K.stateIcon("waiting",{size:dsk?22:16}),el("span",{},dsk?tr("ch.waits"):tr("ch.asks",{a:agentLabel(agent)}))));
      if(q.length)card.append(el("div",{class:"q k-select"},q.map(l=>/\?\s*$/.test(l)?el("b",{},l):el("div",{},l))));
      else card.append(el("div",{class:"q"},el("b",{},tr("ask.needs",{a:agentLabel(agent)}))));
      if(p.options?.length){
        // Selección múltiple: el número marca o desmarca la casilla; «Enviar» baja hasta «Submit» y pulsa Enter.
        // the free answer is a field on the PC and tablet; on the phone the composer takes it ("Or type another answer")
        const fixed=hasOther&&!p.multi;
        card.append(el("div",{class:"opts"},p.options.map((o,i)=>({o,i})).filter(({o})=>!(fixed&&o.other)).map(({o,i})=>{const box="checked" in o;
          return el("button",{class:"opt"+(p.multi?(o.checked?" on":""):(o.selected?" first":"")),"aria-pressed":box?String(o.checked):null,onclick:()=>choose(o)},
            box?el("span",{class:"n box",html:o.checked?ICON.check:""}):el("span",{class:"n"},o.key||(i+1)),
            el("span",{class:"l"},o.label,o.desc?el("small",{},o.desc):null))})));
        const perm=fixed&&dsk,oth=perm||(otherOpen&&hasOther),back=oth&&!perm;card.classList.toggle("perm",perm);
        if(oth)card.append(el("div",{class:"othrow"},otherIn,el("button",{class:"k-btn k-sm k-press",onclick:sendOther},tr("ask.typesend"))));
        card.append(el("div",{class:"row2"},p.submit?el("button",{class:"k-btn k-sm k-press",onclick:()=>choose(p.submit)},p.submit.label==="Next"?tr("ask.next"):tr("ask.submit")):null,
          el("button",{class:"k-btn k-gray k-sm k-press",onclick:()=>back?(otherOpen=false,liveKey="",renderLive()):key("Escape")},back?tr("ask.typeback"):tr("ask.cancel"))))}
      else{if(p.snippet?.length)card.append(el("pre",{class:"k-select"},p.snippet.join("\n")));
        card.append(el("div",{class:"row2"},[["Up","↑"],["Down","↓"],["Enter",tr("ask.accept")],["Escape","Esc"]].map(([kk,l])=>el("button",{class:"k-btn k-gray k-sm k-press",onclick:()=>key(kk)},l))))}
      out.push(card);
    }
    else if(wk&&mode==="chat"){
      out.push(el("div",{class:"lwork k-glass",role:"status"},K.stateIcon("working",{size:16}),el("span",{class:"lt"},wk.label||tr("working")),wk.elapsed?el("span",{class:"le"},wk.elapsed):null));
    }
    else if(b){
      // Claude Code (modo auto) ha bloqueado una acción sin preguntar: se aprueba diciéndoselo, sin ir a /permissions.
      const what=(b.text||"").trim();
      out.push(el("div",{class:"ask blk k-glass",role:"group","aria-label":tr("blk.title")},
        el("div",{class:"q"},el("span",{class:"bh"},K.stateIcon("permission",{size:16}),tr("blk.title")),
          el("b",{},tr("blk.wants",{a:agentLabel(agent),tool:b.tool||tr("blk.atool")})),el("div",{},tr("blk.reason",{r:srv(b.reason)}))),
        what?el("pre",{class:"k-select"},what):null,
        el("div",{class:"row2"},
          el("button",{class:"k-btn k-sm k-press",onclick:()=>blkAnswer(b,true)},tr("blk.approve")),
          el("button",{class:"k-btn k-gray k-sm k-press",onclick:()=>blkAnswer(b,false)},tr("blk.no")),
          el("button",{class:"k-btn k-gray k-sm k-press",onclick:()=>{blkHide(b.id);liveKey="";renderLive();emitAgents(lastTerms)}},tr("blk.hide")))));
    }
    live.replaceChildren(...out);live.hidden=!out.length;
    // phone: with a question that has a free answer, the composer is where it is typed
    const phoneOther=!dsk&&!!(state.attention&&state.prompt?.options?.some(o=>o.other)&&!state.prompt.multi);
    ta.placeholder=phoneOther?tr("ch.other"):tr("c.msgto",{a:agentLabel(agent)});
    if(inFlow()&&!live.hidden&&nearBottom(sc))requestAnimationFrame(()=>{sc.scrollTop=sc.scrollHeight});
  }
  async function loadChat(){
    if(!sid){if(!chat.count&&!chat.node.querySelector(".hello,.pending"))chat.node.replaceChildren(hello());return}
    let r;try{r=await api("/api/session?id="+encodeURIComponent(sid)+"&since="+since)}
    catch(e){if(e.status===404&&!chat.count&&!chat.node.querySelector(".hello,.pending"))chat.node.replaceChildren(hello());return}
    if(!chat)return;
    if(r.total<since){since=0;chat.reset();showPending();return}
    if(!r.events.length){if(!state.working)chat.finish();return}
    const atEnd=since===0||nearBottom(sc);
    if(since===0){chat.node.querySelectorAll(".hello,.k-skel").forEach(n=>n.remove());
      if(r.total>r.events.length)chat.node.append(el("div",{class:"notice"},tr("shown",{a:r.events.length,b:r.total})))}
    r.events.forEach(chat.add);since=r.total;if(!state.working)chat.finish();showPending();
    if(atEnd)requestAnimationFrame(()=>sc.scrollTop=sc.scrollHeight);
  }
  const SUGS=[[ICON.bulb,tr("sug1"),tr("sug1.p")],[ICON.git,tr("sug2"),tr("sug2.p")],[ICON.bug,tr("sug3"),tr("sug3.p")]];
  function hello(){return el("div",{class:"hello"},av(agent),el("h2",{},agent==="codex"?tr("hello.codex"):tr("hello.claude")),el("p",{},short(state.cwd)),
    el("div",{class:"k-list"},SUGS.map(([ic,l,t])=>el("button",{class:"k-row",onclick:()=>{ta.value=t;autoH();updSend();ta.focus();ta.setSelectionRange(t.length,t.length)}},el("span",{html:ic,style:"display:contents"}),el("span",{class:"k-t"},el("b",{style:"font-weight:400"},l))))))}
  const MODES={"":tr("mode.normal"),"auto":"Auto","plan":"Plan","accept edits":tr("mode.edits"),"bypass permissions":tr("mode.bypass")};
  // el modelo de la sesión sale de la transcripción (último mensaje de Claude); lo recién elegido manda hasta que cambie
  function modelLbl(r){if(modelNow&&r.model!==modelNow.was)modelNow=null;return modelNow?modelNow.label:r.model||""}
  const tick=guarded(async()=>{if(dead)return;
    let r;try{r=await api("/api/term?name="+encodeURIComponent(name)+(mode==="term"&&!xtHost?"&ansi=1":""))}
    catch(e){if(e.status===404){dead=true;ta.disabled=true;renderLive();updSend();typing.set(false);if(chat&&!chat.count)chat.node.replaceChildren()}return}
    state=r;bgp.set(r.bg);
    // segunda línea del título: agente, modo de permisos (Claude) y carpeta; en la terminal, su tamaño
    const ml=agent==="claude"?(MODES[r.mode||""]??r.mode):"";
    {const st=wants(r)?"waiting":(r.working||bgRun(r.bg)>0)?"working":"free";
      setHead({st,psub:[agentLabel(agent),base(r.cwd),tr(st==="waiting"?"st.waiting":st==="working"?"st.working":"st.free").toLowerCase()].filter(Boolean).join(" · ")})}
    navTitle(ent,r.title||tr("newchat"),mode==="term"?`${r.cols}×${r.rows}`+(r.attached?" · "+tr("st.openpc"):"")+" · "+base(r.cwd):[modelLbl(r)||agentLabel(agent),ml&&ml!==MODES[""]?ml:"",short(r.cwd)].filter(Boolean).join(" · "));
    renderLive();updSend();if(modelChip)modelChip.textContent=modelLbl(r)||agentLabel(agent);
    typing.set(!!r.working&&!r.attention&&mode!=="chat"&&!r.live?.working,statusText(r.status)||tr("working"));
    if(mode==="term"){if(pre){const cols=!dsk&&!fitted?Math.max(20,Math.floor((pre.clientWidth-26)/charSize().w)):0,key=cols+"|"+(r.screen||"");
      if(key!==lastScreen){const atEnd=!lastScreen||pre.scrollTop+pre.clientHeight>=pre.scrollHeight-40;lastScreen=key;pre.replaceChildren(ansi(cols?wrapBoxes(r.screen||"",cols):r.screen||""));if(atEnd)pre.scrollTop=pre.scrollHeight}}}
    else if(chat){if(r.session!==sid){sid=r.session;since=0;chat.reset();showPending()}chat.sid=sid;await loadChat()}
  });
  ctl.tick=tick;
  ctl.destroy=()=>{clearTimeout(chipT);ro.disconnect();rec?.stop();xt?.destroy()};
  setMode(mode);
  if(chat&&!pend.length)chat.node.append(el("div",{class:"k-skel",style:"width:62%;height:40px;border-radius:20px;margin:14px 0 8px auto"}),el("div",{class:"k-skel",style:"width:80%;height:84px;border-radius:20px"}));
  return ctl;
}

/* ---------- sesión de solo lectura ---------- */
function SessView(ent,id){
  const v=ent.el,sc=ent.sc;v.classList.add("ro");
  let since=0,chat=null,term=null,agent="claude";
  const ctl={kind:"sess",id,ms:2500,key:{t:"sess",id}};
  ent._d={st:"free",branch:"",psub:"",details:true,mode:null};
  const meta=el("div",{class:"meta"}),holder=el("div"),bgp=BgPanel();
  sc.append(el("div",{class:"chat",style:"padding-bottom:0"},meta),holder,el("div",{class:"tail"},bgp.node));
  holder.append(el("div",{class:"chat"},el("div",{class:"k-skel",style:"width:58%;height:40px;border-radius:20px;margin:14px 0 8px auto"}),el("div",{class:"k-skel",style:"width:82%;height:96px;border-radius:20px"})));
  jumpButton(ent);
  const acts=()=>(term?[{id:"ctrl",text:tr("sv.control"),prom:true,onTap:()=>openTerm({name:term,agent,title:ent._t})}]:[]).concat([{id:"more",icon:"more",label:tr("more"),onTap:()=>navMenu(ent,"more",[
    {label:store.get("tools",true)?tr("m.hidetools"):tr("m.showtools"),icon:ICON.wrench,onTap:()=>chat&&chat.setTools(!store.get("tools",true))},
    {label:tr("cx.details"),icon:ICON.lines,onTap:()=>dsk?dskDetails():openDetails({kind:"sess",id},term?{onTerm:()=>openTerm({name:term,agent,title:ent._t})}:{})},
    {label:tr("rl.menu"),icon:ICON.shield,onTap:()=>rulesChatSheet({session:id})},
    term?{label:tr("sv.controlthis"),icon:ICON.hand,onTap:()=>openTerm({name:term,agent,title:ent._t})}:null].filter(Boolean))}]);
  navSet(ent,{actions:acts()});
  ctl.tick=guarded(async()=>{let r;
    try{r=await api("/api/session?id="+encodeURIComponent(id)+"&since="+since)}
    catch(e){if(!chat)holder.replaceChildren(e.status===404?K.empty({icon:"clock",title:tr("sv.nf"),text:tr("sv.nf.t")}):errState(e.message,()=>ctl.tick()));return}
    if(!chat){chat=Chat(r.agent,()=>r.cwd);chat.sid=id;holder.replaceChildren(chat.node)}
    agent=r.agent;
    const live=Date.now()/1000-r.mtime<120;
    {const d=ent._d,st=live?"working":"free",ps=[agentLabel(r.agent),base(r.cwd),live?tr("f.live").toLowerCase():""].filter(Boolean).join(" · ");
      if(d.st!==st||d.psub!==ps){d.st=st;d.psub=ps;navSet(ent)}}
    navTitle(ent,srv(r.title)||tr("session"),[agentLabel(r.agent),short(r.cwd),live?tr("f.live"):""].filter(Boolean).join(" · "));
    if((r.term||null)!==term){term=r.term||null;navSet(ent,{actions:acts()})}
    meta.textContent=bgN(r.total,"c.event")+" · "+(live?tr("sv.updating"):tr("sv.last",{t:ago(r.mtime)}));
    bgp.set(r.bg);
    if(r.total<since){since=0;chat.reset();return}
    if(!r.events.length){if(!live)chat.finish();return}
    const atEnd=since===0||nearBottom(sc);
    if(since===0&&r.total>r.events.length)chat.node.append(el("div",{class:"notice"},tr("shown",{a:r.events.length,b:r.total})));
    r.events.forEach(chat.add);since=r.total;if(!live)chat.finish();
    if(atEnd)requestAnimationFrame(()=>sc.scrollTop=sc.scrollHeight);
  });
  return ctl;
}

/* ---------- Detalles de la sesión (panel de contexto del PC y hoja en el móvil) ----------
   Un solo renderizador (ctxPaint) para ambos. Datos de /api/context; lo que el agente no registra llega como
   «available:false» y se enseña como no disponible. */
const fmtTok=n=>n==null?"–":n<1000?String(n):n<1e6?(n/1e3).toFixed(1).replace(/\.0$/,"")+"k":(n/1e6).toFixed(1).replace(/\.0$/,"")+"M";
const fmtDur=s=>s==null?"–":s<60?s+"s":s<3600?Math.floor(s/60)+"m "+(s%60)+"s":Math.floor(s/3600)+"h "+Math.floor(s%3600/60)+"m";
const ctxQuery=t=>t.kind==="term"?"term="+encodeURIComponent(t.name):"session="+encodeURIComponent(t.id);
const ctxPath=p=>p.startsWith("/")?short(p):p;
function ctxSec(title,...kids){return el("section",{class:"cx-sec"},el("h3",{},title),...kids)}
function ctxKV(k,v,cls){return el("div",{class:"cx-kv"},el("span",{class:"cx-k"},k),el("span",{class:"cx-v "+(cls||"")},v))}
function ctxMuted(text){return el("p",{class:"cx-mut"},text)}
/* ---------- Banco de trabajo: pestañas Resumen / Cambios / PR / GitHub / Terminal ----------
   Un solo componente para el panel del PC (pestañas) y la hoja del móvil (secciones apiladas, sin terminal).
   Datos: /api/context + /api/changes (sondeo conjunto) y /api/diff bajo demanda. Solo enlaces https; abren en pestaña nueva. */
const ghUrl=u=>typeof u==="string"&&/^https:\/\/github\.com\//.test(u)?u:null;
const httpsUrl=u=>typeof u==="string"&&/^https:\/\//.test(u)?u:null;
const ghLink=(u,kids,cls,any)=>{const h=any?httpsUrl(u):ghUrl(u);return el(h?"a":"span",h?{href:h,target:"_blank",rel:"noopener noreferrer",class:cls||""}:{class:cls||""},...kids)};
const tsAgo=s=>{const t=s?Date.parse(s)/1000:0;return t?ago(t):""};
const sgn=(a,d)=>[el("span",{class:"wb-a"},"+"+a),el("span",{class:"wb-d"},"−"+d)];
const wbGate=g=>!g||g.reason==="disabled"?tr("gh.off"):!g.available?tr(g.reason==="gh-missing"?"gh.missing":g.reason==="error"?"gh.error":"gh.norepo")+(g.reason==="error"&&g.message?" ("+g.message+")":""):g.loading?tr("gh.loading"):null;
/* ¿Hay un agente con compositor al que dejar un texto preparado? Nunca se envía solo. */
const wbComposer=()=>{const c=topOf(tab);return c&&c.kind==="term"&&c.prefill?c:null};
function wbAct(label,text,linked){const c=wbComposer();
  if(!c&&linked)return el("button",{type:"button",class:"wb-act",onclick:()=>{   // read-only session view: open its live terminal, then leave the text in the composer (never sent)
    openTerm((lastTerms||[]).find(x=>x.name===linked)||{name:linked});let n=0;
    const go=()=>{const k=topOf(tab);if(k&&k.kind==="term"&&k.name===linked&&k.prefill){k.prefill(text);toast(tr("wb.prefilled"))}else if(++n<20)setTimeout(go,150)};setTimeout(go,150)}},label);
  if(!c)return null;
  return el("button",{type:"button",class:"wb-act",onclick:()=>{c.prefill(text);toast(tr("wb.prefilled"))}},label)}
/* Avatar de GitHub (solo existe cuando hay datos de GitHub, o sea con ADRAR_GITHUB=1): imagen 20 px con la inicial de reserva */
const GH_LOGIN=/^[A-Za-z0-9-]{1,39}$/;
function wbAv(login){const ok=typeof login==="string"&&GH_LOGIN.test(login);
  const b=el("span",{class:"wb-av","aria-hidden":"true"},(login||"?")[0].toUpperCase());
  if(ok){const i=el("img",{src:"https://github.com/"+login+".png?size=40",alt:"",width:"20",height:"20",loading:"lazy",referrerpolicy:"no-referrer"});i.onerror=()=>i.remove();b.append(i)}
  return b}
const wbAvs=l=>(l||[]).map(wbAv);
const RUN_MAX=500;
function wbRunDialog(cwd,parent,done){
  const inp=el("input",{class:"d-rn",type:"text",maxlength:String(RUN_MAX),placeholder:tr("run.ph"),"aria-label":tr("run.cmd"),autocomplete:"off",spellcheck:"false"});
  const go=async()=>{const v=inp.value.trim();if(!v)return;sh.close();await wbRun(cwd,parent,v,done)};
  inp.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();go()}});
  const sh=K.sheet({title:tr("run.cmd"),detents:[240],content:el("div",{class:"cnf"},inp,el("button",{class:"k-btn k-lg k-press",onclick:go},tr("run.go")),
    el("button",{class:"k-btn k-lg k-gray k-press",onclick:()=>sh.close()},tr("cancel")))});
  setTimeout(()=>inp.focus(),60)}
async function wbRun(cwd,parent,command,done){
  try{const r=await fetch("/api/run",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({cwd,parent,command,label:command})});
    const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error(j.error||"");
    await refresh();done(j.name)}catch(e){toast(e.message,true)}}
function wbDiffNode(res,wrap){
  const box=el("div",{class:"wb-diff"+(wrap?" wrap":"")});
  if(res.binary){box.append(ctxMuted(tr("wb.binary")));return box}
  if(!res.diff){box.append(ctxMuted(tr("wb.nodiff")));return box}
  let o=0,n=0,count=0;const rows=[];
  for(const l of res.diff.split("\n")){
    if(/^@@ /.test(l)){const m=l.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)/);o=m?+m[1]:0;n=m?+m[2]:0;rows.push(el("div",{class:"wb-l hk"},el("span",{class:"ln"}),el("span",{class:"ln"}),el("span",{class:"tx"},l)));continue}
    if(!rows.length)continue;   // cabecera previa al primer hunk
    const c=l[0];
    if(c==="+"){rows.push(el("div",{class:"wb-l ad"},el("span",{class:"ln"}),el("span",{class:"ln"},n++),el("span",{class:"tx"},l)))}
    else if(c==="-"){rows.push(el("div",{class:"wb-l de"},el("span",{class:"ln"},o++),el("span",{class:"ln"}),el("span",{class:"tx"},l)))}
    else if(c==="\\")rows.push(el("div",{class:"wb-l nt"},el("span",{class:"ln"}),el("span",{class:"ln"}),el("span",{class:"tx"},l)));
    else if(l!==""||rows.length)rows.push(el("div",{class:"wb-l"},el("span",{class:"ln"},o++),el("span",{class:"ln"},n++),el("span",{class:"tx"},l)));
    if(++count>4000){rows.push(ctxMuted(tr("wb.cut")));break}}
  box.append(...rows);if(res.truncated)box.append(ctxMuted(tr("wb.cut")));return box}
/* ---------- Espacio de trabajo de GitHub (pestaña GitHub): detalle de PR/incidencia, Actions con registro, repositorio y acciones ----------
   Lecturas: /api/gh/*. Escrituras (solo con ADRAR_GITHUB_WRITE=1, ctx.github.write): POST /api/gh/action, siempre tras un diálogo de confirmación
   que dice exactamente qué se hará. El contenido del cuerpo se pinta con md() (escapa todo el HTML). */
const GH_HEX=/^[0-9a-fA-F]{6}$/;
function ghLabel(l){const n=typeof l==="string"?l:l.name,c=typeof l==="object"&&l.color&&GH_HEX.test(l.color)?l.color:null;
  const s=el("span",{class:"cx-chip gh-lbl"},n);
  if(c){const r=parseInt(c.slice(0,2),16),g=parseInt(c.slice(2,4),16),b=parseInt(c.slice(4,6),16),dark=(r*299+g*587+b*114)/1000<140;
    s.style.cssText=`background:#${c};color:${dark?"#FFFFFF":"#1C1712"}`}
  return s}
const ghStateOf=d=>d.kind==="pr"?(d.merged||d.state==="MERGED"?"merged":d.state==="CLOSED"?"closed":d.draft?"draft":"open"):(d.state==="CLOSED"?"closed":"open");
const ghDur=s=>s==null?"":s<60?s+"s":Math.floor(s/60)+"m "+(s%60)+"s";
const ghIcon=(st,cc)=>st&&st!=="completed"?["run","●"]:cc==="success"?["ok","✓"]:cc==="failure"||cc==="timed_out"||cc==="startup_failure"?["bad","✕"]:["na","–"];
async function ghFetch(path,params,body){
  let r;try{r=await fetch(body?path:path+"?"+new URLSearchParams(params),body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{cache:"no-store"})}
  catch{throw new Error(tr("err.offline"))}
  if(r.status===401)location.reload();
  const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error(j.error||tr("err.http",{n:r.status}));return j}
/* formulario en hoja: devuelve los valores o null. Campos: text, area, radio, check, labels */
function ghForm({title,fields,ok}){
  return new Promise(res=>{let done=false;const fin=v=>{if(done)return;done=true;s.close();res(v)};
    const rows=fields.map(f=>{
      if(f.type==="area"||f.type==="text"){const i=el(f.type==="area"?"textarea":"input",{class:"gh-in",maxlength:String(f.max||65000),rows:f.type==="area"?"8":null,type:f.type==="text"?"text":null,placeholder:f.ph||"","aria-label":f.label,spellcheck:"false"});
        i.value=f.value||"";return{f,row:el("label",{class:"gh-fl"},el("span",{},f.label),i),get:()=>i.value}}
      if(f.type==="radio"){const n="r"+Math.random().toString(36).slice(2),cur=f.value||f.options[0][0];
        const ins=f.options.map(([v])=>{const i=el("input",{type:"radio",name:n,value:v});i.checked=v===cur;return i});
        return{f,row:el("div",{class:"gh-fl"},el("span",{},f.label),...ins.map((i,k)=>el("label",{class:"gh-ck"},i,f.options[k][1]))),get:()=>(ins.find(i=>i.checked)||{}).value}}
      if(f.type==="check"){const i=el("input",{type:"checkbox"});i.checked=!!f.value;return{f,row:el("label",{class:"gh-ck"},i,f.label),get:()=>i.checked}}
      const ins=(f.options||[]).map(o=>{const i=el("input",{type:"checkbox"});i.checked=(f.value||[]).includes(o.name);return[o,i]});
      return{f,row:el("div",{class:"gh-fl"},el("span",{},f.label),ins.length?el("div",{class:"gh-lbls"},...ins.map(([o,i])=>el("label",{class:"gh-ck"},i,ghLabel(o)))):el("em",{class:"cx-mut"},tr("gh2.nolabels"))),
        get:()=>ins.filter(([,i])=>i.checked).map(([o])=>o.name)}});
    const next=el("button",{type:"button",class:"k-btn k-lg k-press gh-next",onclick:()=>{const v={};
      for(const r of rows){v[r.f.k]=r.get();if(r.f.req&&!String(v[r.f.k]).trim()){toast(tr("gh2.req",{f:r.f.label}),true);return}}fin(v)}},ok);
    const s=K.sheet({title,detents:["large"],content:el("div",{class:"gh-form"},...rows.map(r=>r.row),next,el("button",{type:"button",class:"k-btn k-lg k-gray k-press gh-cancel",onclick:()=>fin(null)},tr("cancel"))),
      onClose:()=>{if(!done){done=true;res(null)}}})})}
/* confirmación: qué, dónde y el texto exacto. warn = aviso rojo. */
function ghConfirm({title,rows,preview,warn,ok,danger}){
  return new Promise(res=>{let done=false;const fin=v=>{if(done)return;done=true;s.close();res(v)};
    const s=K.sheet({title,detents:["large"],content:el("div",{class:"cnf gh-cnf"},warn?el("div",{class:"cx-warn gh-warn"},warn):null,
      el("div",{class:"gh-kv"},...rows.map(([k,v])=>ctxKV(k,v))),
      preview!=null?el("pre",{class:"gh-prev k-select"},preview||tr("gh2.empty")):null,
      el("button",{type:"button",class:"k-btn k-lg k-press gh-ok"+(danger?" k-red":""),onclick:()=>fin(true)},ok),
      el("button",{type:"button",class:"k-btn k-lg k-gray k-press gh-cancel",onclick:()=>fin(false)},tr("cancel"))),onClose:()=>{if(!done){done=true;res(false)}}})})}
const ghBack=(fn)=>el("button",{type:"button",class:"d-ib gh-back",title:tr("wb.back2"),"aria-label":tr("wb.back2"),html:SVG('<path d="M15 5l-7 7 7 7"/>',2),onclick:fn});
/* Resumen de un repositorio (ramas, versiones, hitos, actividad): lo usan el panel de GitHub y la página de Repositorios. openPr(n,rama) abre la PR de una rama. */
function ghRepoCards(d,openPr){
  const sec=(t,...k)=>el("div",{class:"wb-card"},el("div",{class:"gh-lh"},t),...k);
  return[el("div",{class:"wb-prh"},el("h2",{},d.repo),d.description?el("p",{class:"cx-mut"},d.description):null,
    el("div",{class:"wb-by"},el("span",{class:"cx-chip"},tr("gh2.vis."+d.visibility)),el("span",{class:"cx-chip"},"★ "+(d.stars||0)),el("span",{class:"cx-chip"},el("span",{class:"cx-br",html:ICON.git}),d.default_branch||"–"))),
    sec(tr("gh2.branches"),el("ul",{class:"cx-tl"},...d.branches.map(b=>el("li",{},el("span",{class:"cx-br",html:ICON.git}),el("span",{class:"cx-tb"},el("b",{},b.name)),
      b.pr?el("button",{type:"button",class:"cx-chip gh-link",onclick:()=>openPr(b.pr,b)},"#"+b.pr):null,el("span",{class:"cx-tt"},tsAgo(b.time)))))),
    sec(tr("gh2.releases"),d.releases.length?el("ul",{class:"cx-tl"},...d.releases.map(r=>el("li",{},ghLink(r.url,[el("span",{class:"cx-tb"},el("b",{},r.name||r.tag),r.pre?el("span",{class:"cx-ts"},tr("gh2.pre")):null)],"cx-ghrow",1),el("span",{class:"cx-tt"},tsAgo(r.time))))):ctxMuted(tr("wb.empty"))),
    sec(tr("gh2.milestones"),d.milestones.length?el("ul",{class:"cx-tl gh-ms"},...d.milestones.map(m=>{const t=m.open+m.closed,p=t?Math.round(m.closed*100/t):0;
      return el("li",{},el("span",{class:"cx-tb"},ghLink(m.url,[el("b",{},m.title)],"cx-gh-a",1),el("div",{class:"cx-bar",role:"progressbar","aria-valuenow":String(p),"aria-valuemin":"0","aria-valuemax":"100"},el("i",{style:"width:"+p+"%"}))),el("span",{class:"cx-tt"},m.closed+"/"+t+" · "+p+"%"))})):ctxMuted(tr("wb.empty"))),
    sec(tr("gh2.activity"),el("ul",{class:"cx-tl wb-cm"},...d.activity.map(c=>el("li",{},el("code",{class:"wb-h"},c.oid),el("span",{class:"cx-tb"},el("span",{},c.subject),el("span",{class:"cx-ts"},c.author||"")),el("span",{class:"cx-tt"},tsAgo(c.time))))))]}
function GhWork(env){
  let gd=null,nav=[],tmr=0,rv=null,seg=store.get("wbSeg","prs");const gf={prs:{state:"open",label:"",author:"",assignee:"",q:"",res:null,seq:0},issues:{state:"open",label:"",author:"",assignee:"",q:"",res:null,seq:0}},bars={};
  const sess=()=>Object.fromEntries(new URLSearchParams(env.qs)),P=x=>({repo:env.g().repo,...sess(),...x});
  const setGd=v=>{clearTimeout(tmr);gd=v;env.paint(true)};
  const bust=()=>{rv=null;gf.prs.res=gf.issues.res=null;if(gd){const g=gd;if(g.t==="item")loadItem(g);else if(g.t==="run")loadRun(g,true)}env.refresh();env.paint(true)};
  /* ---- carga ---- */
  async function loadItem(me){try{const d=await ghFetch("/api/gh/item",P({kind:me.kind,n:me.n}));if(gd!==me)return;me.data=d;me.err=null}catch(e){if(gd!==me)return;me.err=e.message}env.paint(true)}
  async function loadRun(me,quiet){try{const d=await ghFetch("/api/gh/run",P({id:me.id}));if(gd!==me)return;me.data=d;me.err=null;
      if(d.status!=="completed"){clearTimeout(tmr);tmr=setTimeout(()=>{if(gd===me)loadRun(me,true)},5000)}}catch(e){if(gd!==me)return;me.err=e.message}env.paint(true)}
  async function loadLog(me){me.log={loading:true};env.paint(true);try{me.log={data:await ghFetch("/api/gh/runlog",P({id:me.id}))}}catch(e){me.log={err:e.message}}if(gd===me)env.paint(true)}
  async function loadList(kind){const f=gf[kind],me=++f.seq;f.res={loading:true};env.paint(true);
    try{const d=await ghFetch("/api/gh/list",P({kind:kind==="prs"?"pr":"issue",state:f.state,label:f.label,author:f.author,assignee:f.assignee,q:f.q}));if(me!==f.seq)return;f.res={data:d}}catch(e){if(me!==f.seq)return;f.res={err:e.message}}env.paint(true)}
  async function loadRepo(){rv={loading:true,t:Date.now()};try{rv={data:await ghFetch("/api/gh/repo",P({})),t:Date.now()}}catch(e){rv={err:e.message,t:Date.now()}}env.paint(true)}
  const openItem=(kind,n)=>{if(gd)nav.push(gd);const me={t:"item",kind,n,data:null,err:null};setGd(me);loadItem(me)};
  const openRun=id=>{if(!id)return;if(gd)nav.push(gd);const me={t:"run",id,data:null,err:null,log:null};setGd(me);loadRun(me)};
  const back=()=>{setGd(nav.pop()||null)};
  /* ---- escritura ---- */
  async function act(body){try{const r=await ghFetch("/api/gh/action",null,{...sess(),repo:env.g().repo,...body});toast(tr("gh2.done"));bust();return r}catch(e){toast(e.message,true);return null}}
  const repoRow=()=>[tr("gh2.repo"),env.g().repo];
  async function doComment(kind,n){const v=await ghForm({title:tr("gh2.comment")+" #"+n,ok:tr("gh2.continue"),fields:[{k:"body",type:"area",label:tr("gh2.text"),req:true}]});if(!v)return;
    if(await ghConfirm({title:tr("gh2.c.comment"),rows:[repoRow(),[tr(kind==="pr"?"gh2.pr":"gh2.issue"),"#"+n]],preview:v.body,ok:tr("gh2.comment")}))await act({action:"comment",kind,number:n,body:v.body})}
  async function doNewIssue(){let labels=[];try{labels=(await ghFetch("/api/gh/labels",P({}))).labels}catch{}
    const v=await ghForm({title:tr("gh2.newissue"),ok:tr("gh2.continue"),fields:[{k:"title",type:"text",label:tr("gh2.title"),req:true,max:256},{k:"body",type:"area",label:tr("gh2.text")},{k:"labels",type:"labels",label:tr("gh2.labels"),options:labels}]});if(!v)return;
    if(await ghConfirm({title:tr("gh2.c.issue"),rows:[repoRow(),[tr("gh2.title"),v.title],[tr("gh2.labels"),v.labels.join(", ")||"–"]],preview:v.body,ok:tr("gh2.create")})){
      const r=await act({action:"create_issue",title:v.title,body:v.body,labels:v.labels});if(r&&r.url)openUrl(r.url)}}
  async function doNewPr(){let d;try{d=await ghFetch("/api/gh/prdraft",P({}))}catch(e){toast(e.message,true);return}
    if(d.existing){toast(tr("gh2.prexists",{n:d.existing}),true);return}
    if(!d.pushed){await ghConfirm({title:tr("gh2.pushfirst"),rows:[repoRow(),[tr("gh2.branch"),d.branch]],preview:d.push_cmd,warn:tr("gh2.pushhint"),ok:tr("gh2.copycmd")})&&copyText(d.push_cmd);return}
    const v=await ghForm({title:tr("gh2.newpr"),ok:tr("gh2.continue"),fields:[{k:"title",type:"text",label:tr("gh2.title"),req:true,max:256,value:d.title},{k:"body",type:"area",label:tr("gh2.text"),value:d.body}]});if(!v)return;
    if(await ghConfirm({title:tr("gh2.c.pr"),rows:[repoRow(),[tr("gh2.branch"),d.branch+" → "+d.base],[tr("gh2.title"),v.title]],preview:v.body,ok:tr("gh2.create")})){
      const r=await act({action:"create_pr",title:v.title,body:v.body});if(r&&r.url)openUrl(r.url)}}
  const openUrl=u=>{if(ghUrl(u))window.open(u,"_blank","noopener,noreferrer")};
  async function doLabels(d){let all=[];try{all=(await ghFetch("/api/gh/labels",P({}))).labels}catch(e){toast(e.message,true);return}
    const cur=d.labels.map(l=>l.name);const v=await ghForm({title:tr("gh2.labels")+" #"+d.number,ok:tr("gh2.continue"),fields:[{k:"labels",type:"labels",label:tr("gh2.labels"),options:all,value:cur}]});if(!v)return;
    const add=v.labels.filter(x=>!cur.includes(x)),rem=cur.filter(x=>!v.labels.includes(x));if(!add.length&&!rem.length)return;
    if(await ghConfirm({title:tr("gh2.c.labels"),rows:[repoRow(),[tr(d.kind==="pr"?"gh2.pr":"gh2.issue"),"#"+d.number],[tr("gh2.add"),add.join(", ")||"–"],[tr("gh2.rem"),rem.join(", ")||"–"]],ok:tr("gh2.apply")}))
      await act({action:"labels",kind:d.kind,number:d.number,add,remove:rem})}
  async function doReview(d,type){const lab=tr("gh2.r."+type);const v=await ghForm({title:lab+" #"+d.number,ok:tr("gh2.continue"),fields:[{k:"body",type:"area",label:tr("gh2.text"),req:type!=="approve"}]});if(!v)return;
    if(await ghConfirm({title:tr("gh2.c.review"),rows:[repoRow(),[tr("gh2.pr"),"#"+d.number],[tr("gh2.review"),lab]],preview:v.body,ok:lab,danger:type==="request_changes"}))await act({action:"review",number:d.number,review:type,body:v.body})}
  async function doMerge(d){
    const v=await ghForm({title:tr("gh2.merge")+" #"+d.number,ok:tr("gh2.continue"),fields:[{k:"method",type:"radio",label:tr("gh2.method"),options:[["merge",tr("gh2.m.merge")],["squash",tr("gh2.m.squash")],["rebase",tr("gh2.m.rebase")]]},{k:"del",type:"check",label:tr("gh2.delbranch")}]});if(!v)return;
    const ck=d.checks||{failed:0,pending:0},risky=ck.failed>0||ck.pending>0;
    if(!await ghConfirm({title:tr("gh2.c.merge"),rows:[repoRow(),[tr("gh2.pr"),"#"+d.number+" "+(d.title||"")],[tr("gh2.branch"),d.head+" → "+d.base],[tr("gh2.method"),tr("gh2.m."+v.method)],[tr("gh2.delbranch"),v.del?tr("gh2.yes"):tr("gh2.no")]],
      warn:risky?tr("gh2.checkwarn",{f:ck.failed,p:ck.pending}):null,ok:tr("gh2.merge"),danger:true}))return;
    if(risky&&!await ghConfirm({title:tr("gh2.override"),rows:[repoRow(),[tr("gh2.pr"),"#"+d.number]],warn:tr("gh2.checkwarn2"),ok:tr("gh2.mergeanyway"),danger:true}))return;
    await act({action:"merge",number:d.number,method:v.method,delete_branch:v.del,force:risky})}
  async function doRerun(d){if(await ghConfirm({title:tr("gh2.c.rerun"),rows:[repoRow(),[tr("gh2.run"),"#"+d.id+" "+(d.name||"")]],ok:tr("gh2.rerun"),danger:false}))await act({action:"rerun",id:d.id})}
  const btn=(label,fn,cls)=>el("button",{type:"button",class:"wb-act gh-w "+(cls||""),onclick:fn},label);
  /* acciones de escritura de un PR/incidencia (la misma fila en el detalle y en la cabecera de la vista de trabajo) */
  function writeActions(d,st,labels){const a=[btn(tr("gh2.comment"),()=>doComment(d.kind,d.number))];if(labels)a.push(btn(tr("gh2.labels"),()=>doLabels(d)));
    if(d.kind==="pr"&&st==="open"){a.push(btn(tr("gh2.r.approve"),()=>doReview(d,"approve")),btn(tr("gh2.r.request_changes"),()=>doReview(d,"request_changes")),btn(tr("gh2.r.comment"),()=>doReview(d,"comment")));
      const ok=d.mergeable==="MERGEABLE";a.push(el("button",{type:"button",class:"wb-act gh-w gh-merge",disabled:ok?null:"disabled",title:ok?"":tr("gh2.notmergeable"),onclick:()=>doMerge(d)},tr("gh2.merge")))}
    return a}
  /* ---- vistas ---- */
  const who=(l,t)=>[l?wbAv(l):null,el("b",{},l||"?"),t?el("span",{class:"cx-mut"},tsAgo(t)):null];
  const head=(title,url,right)=>el("div",{class:"wb-dh gh-dh"},ghBack(back),el("b",{class:"gh-ttl"},title),right||null,ghLink(url,["↗"],"gh-ext",1));
  function detail(){
    if(gd.t==="run")return runView();
    const d=gd.data,me=gd;
    if(!d)return[head("#"+gd.n,null),gd.err?ctxMuted(gd.err):el("div",{class:"k-skel",style:"height:120px;border-radius:12px;margin:12px"})];
    const st=ghStateOf(d),w=env.g().write,out=[head("#"+d.number,d.url,el("button",{type:"button",class:"d-ib",title:tr("retry"),"aria-label":tr("retry"),html:SVG('<path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/>',2),onclick:()=>{me.data=null;loadItem(me);env.paint(true)}}))];
    out.push(el("div",{class:"wb-prh"},el("h2",{},d.title||"",el("span",{class:"wb-num"}," #"+d.number)),
      el("div",{class:"wb-by"},el("span",{class:"cx-chip gh-"+(st==="draft"?"":st)},tr("gh.s."+st)),...who(d.author,d.created),el("span",{class:"cx-mut"},"· "+tr("gh2.updated",{t:tsAgo(d.updated)})))));
    const meta=[];
    if(d.labels.length)meta.push(el("div",{class:"cx-chips gh-meta"},...d.labels.map(ghLabel)));
    if(d.assignees.length)meta.push(ctxKV(tr("gh2.assignees"),el("span",{class:"wb-avs"},...d.assignees.map(a=>el("span",{class:"wb-avn"},wbAv(a),a)))));
    if(d.milestone)meta.push(ctxKV(tr("gh2.milestone"),d.milestone));
    if(d.kind==="pr"){meta.push(ctxKV(tr("wb.mergeable"),d.mergeable?tr("wb.m."+String(d.mergeable).toLowerCase()):"–"),ctxKV(tr("wb.review"),d.review?tr("gh.r."+(d.review==="APPROVED"?"approved":d.review==="CHANGES_REQUESTED"?"changes":"required")):"–"),
      ctxKV(tr("gh2.branch"),(d.head||"")+" → "+(d.base||"")),ctxKV(tr("wb.cfiles"),el("span",{},String((d.files||[]).length)+" ",...sgn(d.additions||0,d.deletions||0))))}
    if(meta.length)out.push(el("div",{class:"wb-card"},...meta));
    if(d.links.length)out.push(el("div",{class:"wb-card"},el("div",{class:"gh-lh"},tr("gh2.linked")),el("div",{class:"cx-chips"},...d.links.map(x=>
      el("button",{type:"button",class:"cx-chip gh-link",onclick:()=>openItem(x.rel==="closed_by"?"pr":x.rel==="closes"&&d.kind==="pr"?"issue":d.kind==="pr"?"pr":"issue",x.number)},tr("gh2.rel."+x.rel,{n:x.number}))))));
    out.push(el("div",{class:"wb-card wb-md"},d.body&&d.body.trim()?el("div",{class:"md k-select",html:md(d.body)}):el("span",{class:"cx-mut"},tr("wb.nodesc"))));
    if(w)out.push(el("div",{class:"wb-row gh-actions"},...writeActions(d,st,true)))
    if(d.kind==="pr"){
      const items=d.check_items||[],by=k=>items.filter(c=>c.group===k),bad=by("failed"),pend=by("pending"),ok=by("passed");
      if(items.length)out.push(el("div",{class:"wb-card"},el("div",{class:"wb-chk "+(bad.length?"bad":pend.length?"pe":"ok")},el("b",{},bad.length?tr("wb.failedn",{n:bad.length}):pend.length?tr("wb.pendn",{n:pend.length}):tr("wb.allok"))),
        env.checkGroup(bad,"failed",true),env.checkGroup(pend,"pending",false),env.checkGroup(ok,"passed",false)));
      if(d.reviews.length)out.push(el("div",{class:"wb-card"},el("div",{class:"gh-lh"},tr("gh2.reviews")+" ("+d.reviews.length+")"),...d.reviews.map(r=>el("div",{class:"gh-cm"},el("div",{class:"wb-by"},...who(r.author,r.created),el("span",{class:"cx-chip"},tr("gh2.rs."+String(r.state||"").toLowerCase()))),
        r.body?el("div",{class:"md k-select",html:md(r.body)}):null))));
      if(d.files.length)out.push(el("div",{class:"wb-card"},el("div",{class:"gh-lh"},tr("gh2.files")+" ("+d.files.length+")"),el("ul",{class:"cx-tl gh-files"},...d.files.map(f=>el("li",{},el("span",{class:"cx-tb"},el("span",{class:"gh-fp"},f.path)),el("span",{class:"wb-nums"},...sgn(f.add||0,f.del||0)))))));
      if(d.commits.length)out.push(el("div",{class:"wb-card"},el("div",{class:"gh-lh"},tr("gh2.commits")+" ("+d.commits.length+")"),el("ul",{class:"cx-tl wb-cm"},...d.commits.map(c=>el("li",{},el("code",{class:"wb-h"},c.oid),el("span",{class:"cx-tb"},el("span",{},c.subject)),el("span",{class:"cx-tt"},tsAgo(c.time)))))))}
    out.push(el("div",{class:"wb-card"},el("div",{class:"gh-lh"},tr("gh2.comments")+" ("+d.comments.length+")"),
      ...(d.comments.length?d.comments.map(c=>el("div",{class:"gh-cm"},el("div",{class:"wb-by"},...who(c.author,c.created)),el("div",{class:"md k-select",html:md(c.body||"")}))):[el("span",{class:"cx-mut"},tr("gh2.nocomments"))])));
    if(d.timeline.length>1)out.push(el("details",{class:"wb-card gh-tlw"},el("summary",{},tr("gh2.timeline")),el("ul",{class:"cx-tl gh-tl"},...d.timeline.map(e=>
      el("li",{},el("span",{class:"cx-tb"},el("span",{},(e.who||"")+" "+tr("gh2.ev."+e.kind.split(":")[0])+(e.kind.startsWith("review:")?" ("+tr("gh2.rs."+e.kind.slice(7))+")":"")+(e.text?" · "+e.text:""))),el("span",{class:"cx-tt"},tsAgo(e.t)))))));
    out.push(el("div",{class:"wb-row"},ghLink(d.url,[tr("wb.opengh")],"k-btn k-gray k-sm wb-open")));
    return out}
  function logView(me){const L=me.log;if(!L)return null;if(L.loading)return el("div",{class:"k-skel",style:"height:90px;border-radius:12px;margin:12px 0"});if(L.err)return ctxMuted(L.err);
    const rows=[];let pj=null,ps=null;L.data.lines.forEach((l,i)=>{if(l.job!==pj||l.step!==ps){pj=l.job;ps=l.step;if(l.job||l.step)rows.push(el("div",{class:"gh-lg"},l.job+" › "+l.step))}
      rows.push(el("div",{class:"gh-ll"},el("span",{class:"ln"},i+1),el("span",{class:"tx"},l.text)))});
    return el("div",{class:"gh-log k-select",tabindex:"0"},L.data.truncated?el("div",{class:"gh-lg"},tr("gh2.logcut")):null,...(rows.length?rows:[el("div",{class:"gh-lg"},tr("gh2.nolog"))]))}
  function runView(){
    const d=gd.data,me=gd;
    if(!d)return[head("#"+gd.id,null),gd.err?ctxMuted(gd.err):el("div",{class:"k-skel",style:"height:120px;border-radius:12px;margin:12px"})];
    const [k,ic]=ghIcon(d.status,d.conclusion),live=d.status!=="completed",failed=d.jobs.some(j=>j.conclusion==="failure"||j.conclusion==="timed_out");
    const out=[head(d.name||"#"+d.id,d.url),el("div",{class:"wb-prh"},el("h2",{},d.title||d.name||"",el("span",{class:"wb-num"}," #"+d.id)),
      el("div",{class:"wb-by"},el("span",{class:"cx-gi gi-"+k},ic),el("b",{},live?tr("wb.inprog"):d.conclusion||d.status),el("span",{class:"cx-mut"},(d.branch||"")+" · "+(d.event||"")+" · "+tsAgo(d.created))))];
    if(live&&d.steps_total)out.push(el("div",{class:"wb-card"},el("div",{class:"cx-ctx"},el("span",{},tr("gh2.progress")),el("b",{},d.steps_done+"/"+d.steps_total)),
      el("div",{class:"cx-bar",role:"progressbar","aria-valuenow":String(d.steps_done),"aria-valuemax":String(d.steps_total)},el("i",{style:"width:"+Math.round(d.steps_done*100/d.steps_total)+"%"}))));
    out.push(...d.jobs.map(j=>{const [jk,ji]=ghIcon(j.status,j.conclusion);
      return el("details",{class:"wb-card gh-job",open:jk==="bad"||jk==="run"?"open":null},el("summary",{},el("span",{class:"cx-gi gi-"+jk},ji),el("b",{},j.name),el("span",{class:"cx-tt"},ghDur(j.secs))),
        el("ul",{class:"cx-tl gh-steps"},...j.steps.map(s=>{const [sk,si]=ghIcon(s.status,s.conclusion);return el("li",{class:"gh-step"},el("span",{class:"cx-gi gi-"+sk},si),el("span",{class:"cx-tb"},el("span",{},s.name)),el("span",{class:"cx-tt"},ghDur(s.secs)))})))}));
    const a=[];
    if(!live&&failed)a.push(el("button",{type:"button",class:"wb-act gh-viewlog",onclick:()=>loadLog(me)},tr("gh2.viewlog")));
    if(env.g().write&&!live&&failed)a.push(btn(tr("gh2.rerun"),()=>doRerun(d),"gh-rerun"));
    a.push(ghLink(d.url,[tr("wb.opengh")],"k-btn k-gray k-sm wb-open"));
    out.push(el("div",{class:"wb-row"},...a));
    const lv=logView(me);if(lv)out.push(lv);
    return out}
  /* lista con buscador y filtros */
  function listBar(kind){
    if(bars[kind])return bars[kind];const f=gf[kind];
    const inp=(k,ph,w)=>{const i=el("input",{type:"text",class:"gh-in gh-f-"+k,placeholder:ph,"aria-label":ph,maxlength:k==="q"?"200":"100",spellcheck:"false",autocomplete:"off"});i.style.width=w||"";
      i.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();apply()}});return i};
    const q=inp("q",tr("gh2.search")),st=K.menu({className:"gh-f-state",label:tr("gh2.state"),value:"open",search:false,minWidth:140,items:(kind==="prs"?["open","closed","merged","all"]:["open","closed","all"]).map(s=>({id:s,label:tr("gh2.st."+s)})),onChange:()=>apply()});
    const lb=inp("label",tr("gh2.labelf")),au=inp("author",tr("gh2.author")),as=inp("assignee",tr("gh2.assignee"));
    const apply=()=>{Object.assign(f,{q:q.value.trim(),state:st.value,label:lb.value.trim(),author:au.value.trim(),assignee:as.value.trim()});
      if(f.q||f.state!=="open"||f.label||f.author||f.assignee)loadList(kind);else{f.seq++;f.res=null;env.paint(true)}};
    const b=el("div",{class:"gh-bar"},el("div",{class:"gh-row"},q,st.el,el("button",{type:"button",class:"wb-act gh-go",onclick:apply},tr("search"))),
      el("div",{class:"gh-row gh-row2"},lb,au,as));
    return bars[kind]=b}
  const act2=(r)=>r.status!=="completed"?"run":r.conclusion==="success"?"ok":r.conclusion==="failure"?"bad":"na";
  function lists(g){
    const li=[];
    if(seg==="prs"||seg==="issues"){const f=gf[seg],pr=seg==="prs";let rows=pr?g.prs||[]:g.issues||[],note=null;
      if(f.res){if(f.res.loading)note=el("div",{class:"k-skel",style:"height:60px;border-radius:12px;margin:8px 0"});else if(f.res.err)note=ctxMuted(f.res.err);else rows=f.res.data.items}
      rows.forEach(p=>{const kind=pr?"pr":"issue",cls=pr?"gi-"+(p.draft?"na":p.state==="MERGED"?"merged":p.state==="CLOSED"?"bad":"ok"):"gi-"+(p.state==="CLOSED"?"na":"ok");
        li.push(el("li",{class:"wb-iss"},el("button",{type:"button",class:"cx-ghrow gh-row-open",onclick:()=>openItem(kind,p.number)},
          el("span",{class:"cx-gi "+cls},pr?(p.draft?"◌":"●"):(p.state==="CLOSED"?"●":"○")),
          el("span",{class:"cx-tb"},el("b",{},p.title||""),el("span",{class:"cx-ts"},p.author?wbAv(p.author):null,"#"+p.number+" · "+(p.author||"")+" · "+tsAgo(p.updated)+(p.review==="APPROVED"?" · "+tr("gh.r.approved"):p.review==="CHANGES_REQUESTED"?" · "+tr("gh.r.changes"):"")),
            p.labels&&p.labels.length?el("span",{class:"cx-chips wb-lb"},...p.labels.map(l=>el("span",{class:"cx-chip"},l))):null)),ghLink(p.url,["↗"],"gh-ext",1),
          !pr?wbAct(tr("wb.a.work",{n:p.number}),tr("wb.p.work",{n:p.number,t:p.title||""}),env.lk()):null))});
      return[listBar(seg),note,li.length?el("ul",{class:"cx-tl wb-gl"},...li):(note?null:ctxMuted(tr("wb.empty")))]}
    (g.repo_runs||[]).forEach(r=>{const k=act2(r);
      li.push(el("li",{class:"wb-iss"},el("button",{type:"button",class:"cx-ghrow gh-row-open",onclick:()=>openRun(r.id)},el("span",{class:"cx-gi gi-"+k},k==="ok"?"✓":k==="bad"?"✕":k==="na"?"–":"●"),
        el("span",{class:"cx-tb"},el("b",{},r.name||""),el("span",{class:"cx-ts"},(r.branch||"")+" · "+(r.status!=="completed"?tr("wb.inprog"):r.conclusion||"")+" · "+tsAgo(r.created)))),ghLink(r.url,["↗"],"gh-ext",1),
        k==="bad"?wbAct(tr("wb.a.inv"),tr("wb.p.inv",{n:r.name||"",u:r.url||""}),env.lk()):null))});
    return[li.length?el("ul",{class:"cx-tl wb-gl"},...li):ctxMuted(tr("wb.empty"))]}
  function repoView(){
    if(!rv||(!rv.loading&&Date.now()-rv.t>60000))loadRepo();
    if(!rv||rv.loading&&!rv.data)return[el("div",{class:"k-skel",style:"height:120px;border-radius:12px;margin:12px 0"})];
    if(rv.err&&!rv.data)return[ctxMuted(rv.err)];
    const d=rv.data;if(!d)return[];
    return ghRepoCards(d,n=>openItem("pr",n))}
  return{
    stop(){clearTimeout(tmr);tmr=0},
    /* para la vista de trabajo: abrir el detalle de un PR/incidencia/ejecución dentro del panel y crear desde aquí */
    has:()=>!!gd,detail:()=>detail(),openItem,openRun,back,newIssue:doNewIssue,newPr:doNewPr,writeActions,
    tick(){if(gd&&gd.t==="item"&&gd.data)loadItem(gd)},
    render(g){
      if(gd)return detail();
      const SEGS=[["prs",tr("wb.s.prs")+" "+(g.open_prs||0)],["issues",tr("wb.s.issues")+" "+(g.open_issues||0)],["runs",tr("wb.s.runs")],["repo",tr("gh2.repo")]];
      const out=[el("div",{class:"wb-seg",role:"tablist"},...SEGS.map(([id,l])=>el("button",{type:"button",role:"tab",class:id===seg?"on":"","aria-selected":String(id===seg),onclick:()=>{seg=id;store.set("wbSeg",id);env.paint(true)}},l))),
        el("div",{class:"wb-repo"},ghLink("https://github.com/"+g.repo,[g.repo],"cx-gh-a"))];
      if(g.write){const a=[btn(tr("gh2.newissue"),doNewIssue,"gh-newissue")];if(g.branch&&!g.pr)a.push(btn(tr("gh2.newpr"),doNewPr,"gh-newpr"));out.push(el("div",{class:"wb-row gh-actions"},...a))}
      out.push(...(seg==="repo"?repoView():lists(g)));return out}}}
const WB_GROUPS=[["M","wb.g.mod"],["A","wb.g.add"],["??","wb.g.new"],["D","wb.g.del"],["*","wb.g.oth"]];
const IC_TAB={sum:SVG('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/>',1.8),
  pr:SVG('<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="18" r="2.2"/><path d="M6 8.2v7.6M18 15.8V10a3 3 0 0 0-3-3h-3M14 4.8L11.8 7 14 9.2"/>',1.8),
  issue:SVG('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="1.3"/>',1.8),work:SVG('<path d="M4 8h16v11H4zM9 8V5.5h6V8"/>',1.8),
  term:SVG('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M7.5 10l3 2.5-3 2.5M13 15h4"/>',1.8)};
function Workbench(box,target,opt){
  const mobile=!!opt.mobile,strip=opt.strip||null,qs=ctxQuery(target),skey=qs;
  let ctx=null,chg=null,tabId=null,diff=null,ac=null,timer=0,dead=false,seq=0,xt=null,xtName=null,all=false,failed=false;
  let wrap=store.get("wbWrap",false);
  let gw=null,wv=null;
  const pane=el("div",{class:"wb-pane"}),termHost=el("div",{class:"wb-term",hidden:true});box.replaceChildren(pane,termHost);
  const termName=()=>target.kind==="term"?target.name:((lastTerms||[]).find(t=>t.session===target.id)||{}).name||null;
  const pr=()=>ctx&&ctx.github&&ctx.github.pr||null;
  const shells=()=>{const ids=[target.id,termName()].filter(Boolean);return((cache&&cache.shells)||[]).filter(x=>x.parent&&ids.includes(x.parent)).sort((a,b)=>a.created-b.created)};
  const sideKey=()=>termName()||target.id,sideName=()=>store.get("wbSide",{})[sideKey()];   // misma clave en la vista del terminal y en la de la sesión
  const side=()=>shells().find(x=>x.name===sideName())||null;   // shell de la pestaña Terminal (no se repite como «sh:»)
  const shOf=id=>String(id).startsWith("sh:")?shells().find(x=>"sh:"+x.name===id):null;
  const shLabel=x=>x.label?tr("run.tab",{c:x.label.length>24?x.label.slice(0,23)+"…":x.label}):tr("run.shell");
  const avail=()=>["overview","work",!mobile&&cwdNow()?"terminal":null,...(mobile?[]:shells().filter(x=>x!==side()).map(x=>"sh:"+x.name))].filter(Boolean);
  const lk=()=>target.kind==="sess"?termName():null;
  const cwdNow=()=>(ctx&&ctx.cwd)||(target.kind==="term"?((lastTerms||[]).find(t=>t.name===target.name)||{}).cwd:"")||"";
  const parentId=()=>target.kind==="term"?target.name:target.id;
  let sideBusy=false;const setSide=n=>{const m=store.get("wbSide",{});m[sideKey()]=n;const ks=Object.keys(m);if(ks.length>40)delete m[ks[0]];store.set("wbSide",m)};
  const added=n=>{drawStrip();select("sh:"+n)};
  async function closeSh(x){if(!await confirmSheet({title:tr("run.close"),text:tr("run.close.t"),ok:tr("run.closeok")}))return;
    try{const r=await fetch("/api/kill",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:x.name})});if(!r.ok)throw new Error((await r.json().catch(()=>({}))).error||"");
      if(tabId==="sh:"+x.name)select("overview");await refresh();paint()}catch(e){toast(e.message,true)}}
  function plusMenu(ev){const cwd=cwdNow();if(!cwd){toast(tr("run.nocwd"),true);return}
    const b=ev.currentTarget,off=K.contextMenu(b,[{label:tr("run.shellhere"),onTap:()=>wbRun(cwd,parentId(),"",added)},{label:tr("run.cmd"),onTap:()=>wbRunDialog(cwd,parentId(),added)}]);
    b.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true}));off()}
  const OLD_TABS={changes:"work",pr:"work",github:"work"},norm=id=>OLD_TABS[id]||id;   // pestañas de versiones anteriores
  const saved=()=>norm(store.get("wbTabs",{})[skey]);
  function select(id){id=norm(id);const m=store.get("wbTabs",{});m[skey]=id;const ks=Object.keys(m);if(ks.length>40)delete m[ks[0]];store.set("wbTabs",m);tabId=id;diff=null;all=false;paint();if(id==="work"&&!timer)go()}
  function drawStrip(){if(!strip||document.querySelector(".k-pop"))return;const tabs=avail(),sl=strip.scrollLeft;   // with a menu open the strip stays as it is: scrolling it would close the menu
    const kids=[...tabs.map(id=>{
      const x=shOf(id);
      if(x)return el("span",{class:"wb-tabw"+(id===tabId?" on":"")},
        el("button",{type:"button",role:"tab",class:"wb-tab"+(id===tabId?" on":""),"aria-selected":String(id===tabId),onclick:()=>select(id),title:x.label||""},
          el("span",{class:"wb-sd "+(x.dead?(x.exit?"bad":"done"):"run"),title:x.dead?tr("run.exited",{n:x.exit==null?0:x.exit}):tr("run.running")}),shLabel(x),
          x.dead?el("span",{class:"wb-cnt"},tr("run.exited",{n:x.exit==null?0:x.exit})):null),
        el("button",{type:"button",class:"wb-tx","aria-label":tr("run.close"),title:tr("run.close"),onclick:()=>closeSh(x)},"×"));
      const lab=id==="overview"?[wbTi(IC_TAB.sum),tr("wb.overview")]:id==="work"?workLabel():[wbTi(IC_TAB.term),tr("terminal")];
      return el("button",{type:"button",role:"tab",class:"wb-tab"+(id===tabId?" on":""),"aria-selected":String(id===tabId),onclick:()=>select(id)},lab)}),
      ...(mobile?[]:[el("button",{type:"button",class:"wb-tab wb-plus","aria-label":tr("run.new"),title:tr("run.new"),"aria-haspopup":"menu",onclick:plusMenu},"+")])];
    /* an unchanged strip is left alone: replacing it resets its scroll position, and a scroll event closes an open menu */
    const sig=el("div",{},...kids).innerHTML;if(strip.dataset.sig===sig&&strip.firstChild)return;strip.dataset.sig=sig;
    strip.replaceChildren(...kids);strip.scrollLeft=sl;
    const on=strip.querySelector(".wb-tab.on");if(on){const w=on.closest(".wb-tabw")||on,r=w.getBoundingClientRect(),q=strip.getBoundingClientRect();
      if(r.right>q.right)strip.scrollLeft+=r.right-q.right+8;else if(r.left<q.left)strip.scrollLeft-=q.left-r.left+8}}
  const wbTi=h=>el("span",{class:"wb-ti","aria-hidden":"true",html:h});
  /* «Trabajo»: #PR si la rama tiene PR, #incidencia si hay una vinculada, si no «Trabajo»; con +a −d de los cambios */
  function workLabel(){const p=pr(),n=p?p.number:wv&&wv.issueNumber();
    return[wbTi(p?IC_TAB.pr:n?IC_TAB.issue:IC_TAB.work),n?"#"+n:tr("wk.tab"),chg&&chg.available&&(chg.add||chg.del)?el("span",{class:"wb-cnt"},...sgn(chg.add,chg.del)):null]}
  /* --- Resumen --- */
  function overview(){
    const d=ctx,out=[],u=d.usage||{},tl=d.tools||{};
    if(d.pending_approval)out.push(el("div",{class:"cx-warn"},tr("cx.pending")));
    if(!mobile)out.push(cbTop(d,chg,()=>select("work")));
    const kv=[ctxKV(tr("cx.model"),d.model?srv(d.model):"–"),d.effort?ctxKV(tr("cx.effort"),d.effort):null,ctxKV(tr("cx.cwd"),d.cwd?short(d.cwd):"–","cx-path"),
      d.git?el("div",{class:"cx-kv"},el("span",{class:"cx-k"},tr("cx.branch")),el("span",{class:"cx-v"},el("span",{class:"cx-br",html:ICON.git}),d.git.branch||"–",
        el("span",{class:"cx-chip "+(d.git.dirty?"warn":"")},d.git.dirty?tr("cx.changed",{n:d.git.dirty}):tr("cx.clean")))):ctxKV(tr("cx.branch"),tr("cx.nogit"),"cx-dim"),
      ctxKV(tr("cx.started"),d.started?new Date(d.started*1000).toLocaleString(LOC,{dateStyle:"medium",timeStyle:"short"}):"–"),ctxKV(tr("cx.duration"),fmtDur(d.duration_s)),
      ctxKV(tr("cx.turns"),d.turns&&d.turns.user!=null?tr("cx.turnsv",{u:d.turns.user,a:d.turns.assistant}):"–")];
    out.push(ctxSec(tr("session"),el("div",{class:"cx-agent"},av(d.agent),el("b",{},agentLabel(d.agent))),...kv.filter(Boolean),d.session?null:ctxMuted(tr("cx.nolink"))));
    if(u.available){
      const p=u.context_pct,cls=p>=90?"hi":p>=70?"mid":"";
      out.push(ctxSec(tr("cx.usage"),
        el("div",{class:"cx-ctx"},el("span",{},tr("cx.context")),el("b",{},p==null?"–":p+"%"),u.estimated?el("em",{},tr("cx.est")):null,
          u.context_window?el("span",{class:"cx-mut"},fmtTok(u.last_context_tokens)+" "+tr("cx.of",{n:fmtTok(u.context_window)})):null),
        el("div",{class:"cx-bar "+cls,role:"progressbar","aria-valuenow":p==null?"":String(p),"aria-valuemin":"0","aria-valuemax":"100"},el("i",{style:"width:"+Math.min(p||0,100)+"%"})),
        el("div",{class:"cx-tok"},...[["cx.in",u.input],["cx.out",u.output],["cx.cread",u.cache_read],["cx.cwrite",u.cache_write]].map(([k,v])=>el("div",{},el("b",{},fmtTok(v)),el("span",{},tr(k)))))));
    }else out.push(ctxSec(tr("cx.usage"),ctxMuted(tr("cx.nousage"))));
    const ak=[];
    if(tl.available===false||!tl.recent)ak.push(ctxMuted(tr("cx.unavail")));
    else if(!tl.recent.length)ak.push(ctxMuted(tr("cx.noact")));
    else{
      const counts=Object.entries(tl.counts||{}),total=counts.reduce((a,[,c])=>a+c,0);
      ak.push(el("p",{class:"wb-sum"},tr("wb.actions",{n:total})+(counts.length?" · "+counts.slice(0,3).map(([n,c])=>n+" "+c).join(" · "):"")));
      const rows=all?tl.recent:tl.recent.slice(0,3);
      ak.push(el("ul",{class:"cx-tl"},...rows.map(e=>el("li",{class:"st-"+(e.status||"none"),title:e.status?tr("cx."+(e.status==="pending"?"pend":e.status)):""},
        el("span",{class:"cx-ti",html:e.name==="Bash"||e.name==="shell"||e.name==="run_command"||e.name==="exec"?ICON.term:ICON.wrench}),
        el("span",{class:"cx-tb"},el("b",{},e.name),el("span",{class:"cx-ts"},e.summary||"")),el("span",{class:"cx-tt"},e.time?ago(e.time):"")))));
      if(tl.recent.length>3)ak.push(el("button",{type:"button",class:"wb-more",onclick:()=>{all=!all;paint()}},all?tr("wb.less"):tr("wb.showall",{n:tl.recent.length})));
    }
    out.push(ctxSec(tr("d.activity"),...ak));
    if(d.background&&d.background.length)out.push(ctxSec(tr("cx.bg"),el("ul",{class:"cx-bgl"},...d.background.map(b=>
      el("li",{class:"bg-"+b.state},K.stateIcon(b.state==="running"?"working.background":b.state==="error"?"error.processing":"done.background",{size:14,label:tr(b.state==="running"?"cx.run":b.state==="error"?"cx.error":"cx.done")}),el("span",{class:"cx-ts"},b.title),el("span",{class:"cx-tt"},tr(b.state==="running"?"cx.run":b.state==="error"?"cx.error":"cx.done")))))));
    return out}
  /* --- Cambios --- */
  async function loadDiff(path,sig){
    diff={path,sig,res:null,err:false};
    try{const r=await fetch("/api/diff?"+qs+"&path="+encodeURIComponent(path),{cache:"no-store"});
      if(r.status===401)return location.reload();
      const j=await r.json().catch(()=>({}));if(dead||!diff||diff.path!==path)return;
      if(!r.ok)throw new Error(j.error||"");diff.res=j}catch(e){if(dead||!diff||diff.path!==path)return;diff.err=true}
    if(mobile)return;paint()}
  function openFile(f){
    if(!mobile){loadDiff(f.path,f.add+"/"+f.del);paint();return}
    diffSheet(qs,f)}
  function fileRow(f){
    const i=f.path.lastIndexOf("/"),mx=Math.max(1,f.add+f.del);
    const sq=n=>Math.round(n*5/mx);const na=f.binary?0:sq(f.add),nd=f.binary?0:Math.min(5-na,sq(f.del));
    return el("button",{type:"button",class:"wb-file",title:f.path,onclick:()=>openFile(f)},
      el("span",{class:"wb-st st-"+f.status.replace("?","u")},f.status==="??"?"U":f.status),
      el("span",{class:"wb-fp"},i>=0?el("span",{class:"dir"},f.path.slice(0,i+1)):null,f.path.slice(i+1)),
      f.touched_by_session?el("span",{class:"wb-me",title:tr("wb.touched"),"aria-label":tr("wb.touched")}):null,
      f.binary?el("span",{class:"wb-bin"},tr("wb.bin")):el("span",{class:"wb-nums"},...sgn(f.add,f.del)),
      el("span",{class:"wb-bars","aria-hidden":"true"},...Array.from({length:5},(_,k)=>el("i",{class:k<na?"a":k<na+nd?"d":""}))))}
  function changes(){
    if(diff){
      const f=chg&&chg.files&&chg.files.find(x=>x.path===diff.path);
      if(!f){diff=null}else{
        if(diff.sig!==f.add+"/"+f.del)loadDiff(f.path,f.add+"/"+f.del);
        return[el("div",{class:"wb-dh"},el("button",{type:"button",class:"d-ib",title:tr("wb.back"),"aria-label":tr("wb.back"),html:SVG('<path d="M15 5l-7 7 7 7"/>',2),onclick:()=>{diff=null;paint()}}),
          el("code",{},f.path),el("span",{class:"wb-nums"},...sgn(f.add,f.del)),
          el("button",{type:"button",class:"wb-more",onclick:()=>{wrap=!wrap;store.set("wbWrap",wrap);paint()}},wrap?tr("wb.nowrap"):tr("wb.wrap"))),
          diff.res?wbDiffNode(diff.res,wrap):diff.err?ctxMuted(tr("cx.err")):el("div",{class:"k-skel",style:"height:120px;border-radius:12px;margin:12px"})]}}
    if(!chg||!chg.available)return[ctxSec(tr("wb.changes"),ctxMuted(chg?tr("cx.nogit"):tr("cx.err")))];
    const out=[el("div",{class:"wb-head2"},el("span",{class:"cx-br",html:ICON.git}),el("b",{},chg.branch),chg.base&&chg.base!==chg.branch?[el("span",{class:"cx-mut"},"→"),el("span",{},chg.base)]:null,
      chg.ahead||chg.behind?el("span",{class:"cx-chip"},"↑"+chg.ahead+" ↓"+chg.behind):null,el("span",{class:"wb-nums"},...sgn(chg.add,chg.del)))];
    if(!chg.files.length)out.push(ctxSec(tr("wb.files"),ctxMuted(tr("wb.clean"))));
    else{
      const used=new Set();
      for(const[st,lab]of WB_GROUPS){const l=chg.files.filter(f=>!used.has(f)&&(st==="*"||f.status===st));l.forEach(f=>used.add(f));
        if(l.length)out.push(el("section",{class:"cx-sec wb-grp"},el("h3",{},tr(lab)+" · "+l.length),...l.map(fileRow)))}
      if(chg.truncated)out.push(ctxMuted(tr("wb.cut")))}
    if(chg.commits.length)out.push(ctxSec(tr("wb.commits",{n:chg.ahead||chg.commits.length,b:chg.base||""}),el("ul",{class:"cx-tl wb-cm"},...chg.commits.map(c=>
      el("li",{},el("code",{class:"wb-h"},c.hash),el("span",{class:"cx-tb"},el("span",{},c.subject)),el("span",{class:"wb-nums"},...sgn(c.add,c.del)))))));
    return out}
  /* --- Terminal --- */
  function mountTerm(){
    let name=tabId.startsWith("sh:")?tabId.slice(3):(side()||{}).name;
    if(!name&&tabId==="terminal"){   // primera apertura: reutiliza un shell de la sesión o crea uno en su carpeta; nunca el agente
      if(!sideBusy){const f=shells().find(x=>!x.label);if(f){setSide(f.name);paint(true)}else{sideBusy=true;wbRun(cwdNow(),parentId(),"",n=>{sideBusy=false;setSide(n);paint(true)});setTimeout(()=>{sideBusy=false},4000)}}
      return}
    if(!name)return;
    if(xt&&xtName!==name)unmountTerm();if(xt)return;
    xt="loading";xtName=name;termHost.replaceChildren(el("div",{class:"wb-xt"}));
    loadXterm().then(()=>{if(dead||!(tabId==="terminal"||tabId.startsWith("sh:"))||xt!=="loading"||xtName!==name)return;xt=XTerm(name,termHost.firstChild,()=>{})}).catch(()=>{xt=null;termHost.replaceChildren(ctxMuted(tr("xt.off")))})}
  function unmountTerm(){if(xt&&xt!=="loading")xt.destroy();xt=null;xtName=null;termHost.replaceChildren()}
  function paint(force){
    if(dead)return;
    if(!ctx){return}
    const ae=document.activeElement;if(!force&&ae&&pane.contains(ae)&&/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))return;   // no robar el foco al buscador mientras se escribe
    const tabs=avail();
    if(!mobile&&!tabs.includes(tabId))tabId=tabs.includes(saved())?saved():"overview";
    drawStrip();
    if(!mobile&&(tabId==="terminal"||tabId.startsWith("sh:"))){pane.hidden=true;termHost.hidden=false;wv.sync(false);mountTerm();return}
    if(!mobile&&xt)unmountTerm();
    pane.hidden=false;termHost.hidden=true;
    const sc=box.scrollTop;
    let nodes;
    if(mobile)nodes=[...overview(),ctxSec(tr("wk.tab"),...wv.render())];
    else nodes=tabId==="work"?wv.render():overview();
    pane.replaceChildren(...nodes);box.scrollTop=sc;
    wv.sync(mobile||tabId==="work")}
  async function go(){
    if(document.hidden){timer=0;return}   // página oculta: no se pide nada hasta que vuelva (visibilitychange)
    ac&&ac.abort();ac=new AbortController();const me=++seq,sig=ac.signal;
    const get=async u=>{const r=await fetch(u,{cache:"no-store",signal:sig});if(r.status===401){location.reload();throw new Error("auth")}const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error(j.error||"");return j};
    const [c,h]=await Promise.allSettled([get("/api/context?"+qs),get("/api/changes?"+qs)]);
    if(dead||me!==seq)return;
    if(h.status==="fulfilled")chg=h.value;
    if(c.status==="fulfilled"){ctx=c.value;failed=false;paint()}
    else if(!(c.reason&&c.reason.name==="AbortError")){failed=true;if(!ctx)pane.replaceChildren(ctxMuted(tr("cx.err")))}
    timer=0;   // el sondeo sigue mientras la sesión está viva o la pestaña Trabajo está a la vista; se pausa con la página oculta
    if(!dead&&me===seq&&!document.hidden&&(opt.live||mobile||tabId==="work"))timer=setTimeout(go,opt.live?4000:10000)}
  gw=GhWork({g:()=>ctx.github,qs,mobile,lk,paint:f=>paint(f),refresh:()=>go(),checkGroup});
  wv=WorkView({qs,mobile,gw,g:()=>ctx&&ctx.github,chg:()=>chg,changes:()=>changes(),checkGroup,lk,paint:f=>paint(f),ctxKV,ctxSec});
  const onVis=()=>{if(dead)return;if(!document.hidden&&!timer)go();wv.sync(!!ctx&&(mobile||tabId==="work"))};
  document.addEventListener("visibilitychange",onVis);
  pane.replaceChildren(el("div",{class:"k-skel",style:"height:120px;border-radius:12px;margin:14px 16px"}));
  go();
  return{repaint(){ctx&&paint()},stop(){dead=true;seq++;clearTimeout(timer);ac&&ac.abort();gw&&gw.stop();wv.stop();document.removeEventListener("visibilitychange",onVis);unmountTerm()},select(id){if(ctx&&avail().includes(id))select(id);else{const m=store.get("wbTabs",{});m[skey]=id;store.set("wbTabs",m);tabId=id}}}}
/* --- grupo de comprobaciones (lo usan la vista de trabajo y el detalle de un PR) --- */
function checkGroup(items,kind,open){
  if(!items.length)return null;
  return el("details",{class:"wb-cg g-"+kind,open:open||null},el("summary",{},el("span",{class:"wb-cs"},tr("wb.c."+kind)+" ("+items.length+")")),
    el("ul",{class:"cx-tl"},...items.map(c=>el("li",{},ghLink(c.url,[el("span",{class:"cx-gi gi-"+(kind==="passed"?"ok":kind==="failed"?"bad":"na")},kind==="passed"?"✓":kind==="failed"?"✕":"…"),
      el("span",{class:"cx-tb"},el("b",{},c.name||"?"))],"cx-ghrow",true)))))}
const ctxLive=t=>t.kind==="term"||!!(cache&&cache.sessions&&cache.sessions.some(s=>s.id===t.id&&s.live));
/* Móvil: hoja con todas las secciones del banco de trabajo (la hoja de detalles enlaza aquí con «Todos los detalles») */
function openDetailsFull(target){
  const box=el("div",{class:"cx-body"});
  let wb=null;
  const s=K.sheet({title:tr("cx.details"),detents:["large"],content:box,onClose:()=>{wb&&wb.stop()}});
  wb=Workbench(box,target,{mobile:true,live:ctxLive(target)});return s}
/* ---------- Details as on the design boards: Branch, Pull request with its checks, Changes, Background ----------
   One set of sections for the top of the PC panel and the phone sheet. Data: /api/context (git, github, background) and /api/changes. */
const IC_EXT=SVG('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',1.8);
const CK_ST={failed:["error.checks","ch.k.bad",0],pending:["working.checks","ch.k.run",1],passed:["done.checks","ch.k.ok",2]};
const cbSec=(title,...kids)=>el("section",{class:"cb-sec"},el("h3",{},title),...kids);
const cbBranchName=(ctx,chg)=>(chg&&chg.available&&chg.branch)||(ctx&&ctx.git&&ctx.git.branch)||"";
function cbBranchBody(ctx,chg){
  const b=cbBranchName(ctx,chg);if(!b)return[ctxMuted(tr("ch.nobranch"))];
  const dirty=chg&&chg.available?chg.files.length:ctx&&ctx.git?ctx.git.dirty||0:0;
  const sub=[chg&&chg.available&&chg.ahead&&chg.base?tr("ch.ahead",{n:chg.ahead,b:chg.base}):"",dirty?tr("ch.dirty",{n:dirty}):""].filter(Boolean).join(" · ");
  return[el("span",{class:"cb-br"},el("span",{html:ICON.git}),el("span",{class:"cb-bn"},b)),sub?el("span",{class:"cb-sub"},sub):null].filter(Boolean)}
function cbChecks(pr){
  const items=(pr&&pr.check_items||[]).slice().sort((a,b)=>(CK_ST[a.group]||CK_ST.passed)[2]-(CK_ST[b.group]||CK_ST.passed)[2]);
  return items.slice(0,12).map(c=>{const [si,lbl]=CK_ST[c.group]||CK_ST.passed;
    return el("div",{class:"cb-ck "+c.group},K.stateIcon(si,{size:16,label:tr(lbl)}),ghLink(c.url,[c.name||"?"],"cb-ckn",true),el("span",{class:"cb-cs"},tr(lbl)))})
    .concat(items.length>12?[ctxMuted("+"+(items.length-12))]:[])}
function cbPrBody(ctx){
  const pr=ctx&&ctx.github&&ctx.github.pr;
  if(!pr)return[ctxMuted(ctx&&ctx.github&&ctx.github.loading?tr("loading"):tr("ch.nopr"))];
  const ck=cbChecks(pr);
  return[ghLink(pr.url,[el("span",{class:"cb-pi",html:IC_TAB.pr}),el("b",{},"#"+pr.number+" "+(pr.title||""))],"cb-prl"),...(ck.length?ck:[ctxMuted(tr("ch.nochk"))])]}
function cbFile(f,onFile){const i=f.path.lastIndexOf("/");
  return el("button",{type:"button",class:"cb-f",title:f.path,onclick:()=>onFile&&onFile(f)},el("span",{class:"cb-fp"},f.path),f.binary?el("span",{class:"cb-fn"},tr("wb.bin")):el("span",{class:"cb-fn"},...sgn(f.add,f.del)))}
function cbChangesBody(chg,onFile,max){
  if(!chg||!chg.available)return[ctxMuted(chg?tr("cx.nogit"):tr("cx.err"))];
  if(!chg.files.length)return[ctxMuted(tr("ch.nochg"))];
  const rows=chg.files.slice(0,max||chg.files.length).map(f=>cbFile(f,onFile));
  if(max&&chg.files.length>max)rows.push(el("button",{type:"button",class:"cb-more",onclick:()=>onFile&&onFile(null)},tr("wb.showall",{n:chg.files.length})));
  return rows}
function cbBgBody(ctx){const bg=ctx&&ctx.background||[];if(!bg.length)return null;
  return bg.map(b=>el("div",{class:"cb-bg bg-"+b.state},K.stateIcon(b.state==="running"?"working.background":b.state==="error"?"error.processing":"done.background",{size:16,label:tr(b.state==="running"?"cx.run":b.state==="error"?"cx.error":"cx.done")}),
    el("span",{class:"cb-bgt"},b.title),el("span",{class:"cb-cs"},tr(b.state==="running"?"cx.run":b.state==="error"?"cx.error":"cx.done"))))}
function cbTop(ctx,chg,onFile){
  const bg=cbBgBody(ctx);
  return el("div",{class:"cb-top"},cbSec(tr("cx.branch"),...cbBranchBody(ctx,chg)),cbSec(tr("ch.pr"),...cbPrBody(ctx)),
    cbSec(tr("wb.changes"),...cbChangesBody(chg,onFile,8)),bg?cbSec(tr("cx.bg"),...bg):null)}
/* a file's diff in a sheet (phone) */
function diffSheet(qs,f){
  const body=el("div",{class:"cx-body wb-sheet"},el("div",{class:"k-skel",style:"height:120px;border-radius:12px"}));
  K.sheet({title:f.path.split("/").pop(),detents:["large"],content:body});
  fetch("/api/diff?"+qs+"&path="+encodeURIComponent(f.path),{cache:"no-store"}).then(r=>r.json()).then(j=>{if(j.error)throw new Error(j.error);
    body.replaceChildren(el("div",{class:"wb-dh"},el("code",{},f.path)),wbDiffNode(j,true))}).catch(()=>body.replaceChildren(ctxMuted(tr("cx.err"))))}
/* Phone and tablet details sheet: Checks / Changes / Branch and "Open the terminal"; "All details" opens the full sheet with every section */
function openDetails(target,opt){
  opt=opt||{};
  const qs=ctxQuery(target);let ctx=null,chg=null,tab=opt.tab||"checks",dead=false,timer=0,ac=null,sh=null;
  const seg=K.seg({items:[{id:"checks",label:tr("ch.t.checks")},{id:"changes",label:tr("wb.changes")},{id:"branch",label:tr("cx.branch")}],selected:tab,onChange:t=>{tab=t;paint()}});
  const head=el("div",{class:"cd-head"}),list=el("div",{class:"cd-list"});
  const foot=el("div",{class:"cd-foot"},opt.onTerm?el("button",{type:"button",class:"cd-term k-press",onclick:()=>{sh&&sh.close();opt.onTerm()}},el("span",{html:ICON.term,style:"display:contents"}),tr("ch.openterm")):null,
    el("button",{type:"button",class:"cd-all",onclick:()=>{sh&&sh.close();openDetailsFull(target)}},tr("ch.alldet")));
  const wrap=el("div",{class:"cd"},head,seg.el,list,foot);
  function paint(){
    const pr=ctx&&ctx.github&&ctx.github.pr;
    head.replaceChildren(...[el("h2",{},tr("cx.details")),pr?ghLink(pr.url,[el("span",{class:"cd-x",html:IC_EXT}),"#"+pr.number],"cd-pr"):null].filter(Boolean));
    if(!ctx&&!chg){list.replaceChildren(el("div",{class:"k-skel",style:"height:120px;border-radius:12px"}));return}
    if(tab==="checks")list.replaceChildren(...(pr?(cbChecks(pr).length?cbChecks(pr):[ctxMuted(tr("ch.nochk"))]):[ctxMuted(ctx&&ctx.github&&ctx.github.loading?tr("loading"):tr("ch.nopr"))]),
      ...(chg&&chg.available&&chg.files.length?[el("h3",{class:"cd-h"},tr("ch.chn",{n:chg.files.length})),...cbChangesBody(chg,f=>{if(f)diffSheet(qs,f);else{tab="changes";seg.select("changes");paint()}},5)]:[]));
    else if(tab==="changes")list.replaceChildren(el("h3",{class:"cd-h"},tr("ch.chn",{n:chg&&chg.available?chg.files.length:0})),...cbChangesBody(chg,f=>f&&diffSheet(qs,f)));
    else list.replaceChildren(...cbBranchBody(ctx,chg),...(chg&&chg.available&&chg.commits.length?[el("h3",{class:"cd-h"},tr("wb.commits",{n:chg.ahead||chg.commits.length,b:chg.base||""})),
      ...chg.commits.map(c=>el("div",{class:"cb-cm"},el("code",{},c.hash),el("span",{},c.subject),el("span",{class:"cb-fn"},...sgn(c.add,c.del))))]:[]))}
  async function go(){
    if(dead||document.hidden){timer=0;return}
    ac&&ac.abort();ac=new AbortController();const sig=ac.signal;
    const get=async u=>{const r=await fetch(u,{cache:"no-store",signal:sig});if(r.status===401){location.reload();throw new Error("auth")}const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error(j.error||"");return j};
    const [c,h]=await Promise.allSettled([get("/api/context?"+qs),get("/api/changes?"+qs)]);
    if(dead)return;
    if(c.status==="fulfilled")ctx=c.value;if(h.status==="fulfilled")chg=h.value;
    if(!ctx&&!chg)ctx=chg={available:false,files:[],commits:[]};
    paint();timer=setTimeout(go,5000)}
  paint();go();
  sh=K.sheet({detents:[0.72,1],detent:0,close:false,content:wrap,onClose:()=>{dead=true;clearTimeout(timer);ac&&ac.abort()}});
  return sh}
/* ---------- PC: panel derecho vacío y cambio de tamaño ---------- */
$("#p0-home").append(K.empty({icon:"bubble",title:tr("p0.none"),text:tr("p0.none.t"),action:{text:tr("newchat"),onTap:()=>openLaunch()}}));
$("#p0-hist").append(K.empty({icon:"clock",title:tr("p0.nosess"),text:tr("p0.nosess.t")}));
K.onDevice&&K.onDevice(()=>{barSync();schedule();markSel()});


/* ---------- Escritorio (ratón, >= 480 px; por debajo de 1100 px la barra lateral y el panel son capas): barra lateral, área principal y panel de contexto ----------
   Reutiliza los datos de «refresh» y las funciones openTerm/openSess/openLaunch; por debajo de 1024 px no se construye nada. */
const DSK_MQ=matchMedia("(min-width:480px)"),NARROW_MQ=matchMedia("(max-width:1099px)");
let dsk=false,dskEls=null,dskKey="";
const dskWant=()=>DSK_MQ.matches&&!!K.device&&K.device.kind==="pc";
const dskFlag=(cls,on)=>document.documentElement.classList.toggle(cls,on);
/* The details panel is open by default where it fits next to the chat (>= 1100 px); a choice made with the toggle is remembered */
const ctxOn=()=>store.get("ctx",innerWidth>=1100);
const dskTog=(k,cls)=>{const v=!(k==="ctx"?ctxOn():store.get(k,k==="side"));store.set(k,v);dskFlag(cls,v);return v};
const PANEL=(a)=>SVG('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="'+a+'"/>',1.8);
const IC_SIDE=PANEL("M9.5 4.5v15"),IC_CTX=PANEL("M14.5 4.5v15");
const IC_EXPAND=SVG('<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>',1.8);
function dskBuild(){
  const btn=(cls,label,html,fn,extra={})=>el("button",Object.assign({class:cls,type:"button","aria-label":label,title:label,html,onclick:fn},extra));
  const list=el("div",{class:"d-list",id:"d-list"});
  const bk=btn("d-ib d-hb d-back",tr("nav.back"),K.icons.back,()=>navStep(-1),{disabled:true});
  const fw=btn("d-ib d-hb d-fwd",tr("nav.fwd"),K.icons.forward,()=>navStep(1),{disabled:true});
  const filt=btn("d-ib d-filt",tr("sb.filter"),K.icons.filter,()=>sbFilterMenu(filt),{"aria-haspopup":"menu","aria-expanded":"false"});
  const plus=btn("d-ib d-plus",tr("newchat")+" (Alt+N)",K.icons.plus,()=>openLaunch());
  const grip=sbGrip();
  const side=el("aside",{id:"dsk-side","aria-label":tr("d.convs")},
    el("div",{class:"d-head"},el("span",{class:"d-hbs"},bk,fw,btn("d-ib",tr("d.hidesb"),IC_SIDE,()=>dskToggleSide()))),
    el("div",{class:"d-sech"},el("span",{},tr("sb.sessions")),el("span",{class:"d-sha"},filt,plus)),
    list,grip);
  const ctxBody=el("div",{class:"cx-body",id:"dsk-ctx-body"},ctxMuted(tr("cx.pick")));
  const wbStrip=el("div",{class:"wb-strip",role:"tablist","aria-label":tr("d.ctx")});
  const wbExp=btn("d-ib wb-exp",tr("wb.expand"),IC_EXPAND,()=>wbFull());
  const wbX=btn("d-ib wb-x",tr("ch.det.hide"),K.icons.close||SVG('<path d="M6 6l12 12M18 6L6 18"/>',2),()=>dskToggleCtx());
  const ctx=el("aside",{id:"dsk-ctx","aria-label":tr("d.ctx")},wbGrip(),el("div",{class:"d-head wb-head"},wbStrip,wbExp,wbX),ctxBody);
  const tgS=btn("d-fab d-fab-side",tr("d.showsb"),IC_SIDE,()=>dskToggleSide());
  const tgC=btn("d-fab d-fab-ctx",tr("d.ctxpanel"),IC_CTX,()=>dskToggleCtx());
  document.body.append(side,ctx,tgS,tgC);
  dskEls={side,ctx,list,tgC,ctxBody,wbStrip,wbExp,bk,fw,filt};
  const home=dskEmpty();dskEls.home=home;$("#p0-home").append(home);
}
const isMac=/Mac|iPhone|iPad/.test(navigator.platform||"");
/* tablet widths: next to an open chat the session list is a column, as on the boards */
const sideDocked=()=>innerWidth>=700&&document.documentElement.classList.contains("in-chat");
function dskToggleSide(){
  if(NARROW_MQ.matches&&!sideDocked()){dskFlag("side-ov",!document.documentElement.classList.contains("side-ov"));return}   // narrow: an overlay, not remembered
  dskTog("side","side-off");const on=store.get("side",true);dskFlag("side-off",!on)}
function dskNarrow(){const n=NARROW_MQ.matches;if(n===document.documentElement.classList.contains("narrow"))return;dskFlag("narrow",n);dskFlag("side-ov",false);
  if(dskEls&&store.get("ctx",null)===null){dskFlag("ctx-on",ctxOn());dskEls.tgC.setAttribute("aria-pressed",String(ctxOn()));ctxSync();detSync()}}   // no choice made yet: the default follows the width
NARROW_MQ.addEventListener("change",dskNarrow);addEventListener("resize",dskNarrow,{passive:true});dskNarrow();
document.addEventListener("click",e=>{const r=document.documentElement;if(!r.classList.contains("side-ov"))return;
  if(e.target.closest("#dsk-side .d-row,#dsk-side .d-frow")||!e.target.closest("#dsk-side,.d-fab-side"))r.classList.remove("side-ov")},true);
document.addEventListener("keydown",e=>{if(e.key==="Escape")document.documentElement.classList.remove("side-ov")});
/* narrow windows: the details panel is an overlay, a click on the page outside it closes it */
document.addEventListener("click",e=>{const r=document.documentElement;if(!r.classList.contains("narrow")||!r.classList.contains("ctx-on")||r.classList.contains("ctx-idle")||!dskEls)return;
  if(e.target.closest("#dsk-ctx,.ch-det,.d-fab-ctx,.k-sheet,.k-pop,.k-cmenu,.k-scrim"))return;dskToggleCtx()},true);
function dskDetails(){if(!ctxOn())dskToggleCtx()}
function dskToggleCtx(){const v=dskTog("ctx","ctx-on");dskEls.tgC.setAttribute("aria-pressed",String(v));ctxSync();detSync()}
/* El panel solo pide datos con el panel abierto, la página visible y algo seleccionado; al cambiar de selección se cancela lo anterior. */
let ctxCur=null,ctxKey="";
function ctxSync(){
  const c=dsk&&dskEls?topOf(tab):null,rp=c&&c.kind==="page"&&c.page==="repo"&&RP&&RP.root===c.repo?RP:null;
  const subj=c&&(c.kind==="term"||c.kind==="sess"||rp);
  if(dsk&&dskEls)dskFlag("ctx-idle",!subj);   // Home and the other pages have no panel: it belongs to a chat
  const want=dsk&&dskEls&&ctxOn()&&K.visible!==false&&subj;
  const key=want?(rp?"r:"+rp.root+":"+rp.kind+rp.n:c.kind==="term"?"t:"+c.name:"s:"+c.id):"";
  if(key===ctxKey)return;
  ctxCur&&ctxCur.stop();ctxCur=null;ctxKey=key;
  if(!dsk||!dskEls)return;
  dskEls.wbStrip.replaceChildren();
  if(!key){if(!(dsk&&ctxOn()&&K.visible!==false))return;dskEls.ctxBody.replaceChildren(ctxMuted(tr("cx.pick")));return}
  if(rp){ctxCur=RepoPanel(dskEls.ctxBody,rp);return}
  const t=c.kind==="term"?{kind:"term",name:c.name}:{kind:"sess",id:c.id};
  ctxCur=Workbench(dskEls.ctxBody,t,{strip:dskEls.wbStrip,live:ctxLive(t)})}
K.onVisibility(ctxSync);
/* Panel de un PR o incidencia abierto desde la página de un repositorio (sin sesión): el mismo detalle que en la pestaña Trabajo */
let RP=null;
function RepoPanel(box,rp){
  let dead=false,gw=null;const g={repo:rp.slug,write:false};
  const paint=()=>{if(dead)return;const sc=box.scrollTop;box.replaceChildren(el("div",{class:"wb-pane"},...(gw.has()?gw.detail():gw.render(g))));box.scrollTop=sc};
  gw=GhWork({g:()=>g,qs:"",mobile:false,lk:()=>null,paint,refresh:()=>{},checkGroup});
  gw.openItem(rp.kind,rp.n);
  /* se refresca en vivo como la vista Trabajo: sondea el detalle mientras la página está visible */
  let tm=0;
  const poll=()=>{clearTimeout(tm);tm=0;if(dead||document.hidden)return;tm=setTimeout(()=>{gw.tick();poll()},10000)};
  const onVis=()=>{if(dead)return;if(!document.hidden){gw.tick();poll()}else{clearTimeout(tm);tm=0}};
  document.addEventListener("visibilitychange",onVis);poll();
  return{stop(){dead=true;clearTimeout(tm);document.removeEventListener("visibilitychange",onVis);gw.stop()},select(){}}}
function pgOpenItem(slug,root,kind,n){if(!dsk||!dskEls||!slug)return;
  RP={slug,root,kind:kind==="issue"?"issue":"pr",n};
  if(!ctxOn()){store.set("ctx",true);dskFlag("ctx-on",true);dskEls.tgC.setAttribute("aria-pressed","true")}
  ctxSync()}
/* Ancho del banco de trabajo: arrastrar el borde izquierdo (320 px – 70 % de la ventana); «expandir» lo pone a pantalla completa y Esc vuelve */
const WB_W=[320,.7,360];
function wbWidth(w){w=Math.max(WB_W[0],Math.min(Math.round(innerWidth*WB_W[1]),Math.round(w)));document.documentElement.style.setProperty("--wbw",w+"px");return w}
function wbGrip(){const g=el("div",{class:"wb-grip",role:"separator","aria-orientation":"vertical","aria-label":tr("wb.resize"),title:tr("wb.resize")});
  g.addEventListener("pointerdown",e=>{e.preventDefault();g.setPointerCapture(e.pointerId);dskFlag("d-drag",true);
    const mv=ev=>wbWidth(innerWidth-ev.clientX),up=()=>{g.removeEventListener("pointermove",mv);g.removeEventListener("pointerup",up);g.removeEventListener("pointercancel",up);dskFlag("d-drag",false);
      store.set("wbW",wbWidth(parseFloat(getComputedStyle(dskEls.ctx).width)))};
    g.addEventListener("pointermove",mv);g.addEventListener("pointerup",up);g.addEventListener("pointercancel",up)});
  g.addEventListener("dblclick",()=>{store.set("wbW",WB_W[2]);wbWidth(WB_W[2])});
  wbWidth(store.get("wbW",WB_W[2]));return g}
function wbFull(on){const v=on==null?!document.documentElement.classList.contains("wb-full"):on;dskFlag("wb-full",v);
  dskEls&&dskEls.wbExp.setAttribute("aria-pressed",String(v))}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&document.documentElement.classList.contains("wb-full")&&!e.defaultPrevented){e.preventDefault();wbFull(false)}},true);
/* Abre el panel en una pestaña (lo usan las fichas sobre el compositor) */
function wbOpen(id){if(!dsk||!dskEls)return;
  const c=topOf(tab);if(!c||(c.kind!=="term"&&c.kind!=="sess"))return;
  if(!ctxOn()){store.set("ctx",true);dskFlag("ctx-on",true);dskEls.tgC.setAttribute("aria-pressed","true")}
  const key=c.kind==="term"?"t:"+c.name:"s:"+c.id,m=store.get("wbTabs",{});m[c.kind==="term"?"term="+encodeURIComponent(c.name):"session="+encodeURIComponent(c.id)]=id;store.set("wbTabs",m);
  ctxSync();if(ctxKey===key&&ctxCur)ctxCur.select(id)}
/* ---------- Inicio (PC, área principal sin nada abierto) ----------
   Saludo, compositor que lanza una sesión, lo que te espera, lo que corre, proyectos recientes, tu trabajo en GitHub y sesiones recientes.
   Los datos de proyectos (/api/projects) y de GitHub (/api/mywork) solo se piden con Inicio a la vista; lo demás sale de /api/sessions. */
const HM={proj:null,pt:0,ag:null,cwd:null,model:"",effort:"",els:null,key:"",ckey:"",busy:false,timer:0,atts:[]};
/* The desktop and the phone blocks are separate DOM trees sharing one state: switching trees must repaint (greeting, sections, pickers) */
function hmUse(els){HM.els=els;HM.key=HM.ckey=""}
const hmShown=()=>!!HM.els&&tab==="home"&&!topOf("home")&&visible();
function dskEmpty(){HM.els=null;const root=el("div",{class:"hm",id:"d-empty"});hmBuild(root);return root}
/* Phones: the same Home block opens the Agents screen (compact composer); the list below it stays */
function phoneHome(){let root=$("#m-home");if(!root){root=el("div",{class:"hm hm-m",id:"m-home"});hmBuild(root);$("#home-body").before(root)}else if(root._els)hmUse(root._els)}
function hmGreet(){const h=new Date().getHours();return tr(h<12?"hm.morning":h<18?"hm.afternoon":"hm.evening")}
function hmStatus(){const d=cache;if(!d)return"";const w=d.terminals.filter(t=>!wants(t)&&(t.working||bgRun(t.bg)>0)).length,a=d.terminals.filter(wants).length,au=d.terminals.filter(t=>t.automation&&(t.working||wants(t))).length;
  return[w?bgN(w,"hm.working"):"",a?bgN(a,"hm.needs"):"",au?bgN(au,"hm.autorun"):""].filter(Boolean).join(" · ")||tr("hm.idle")}
function hmBuild(root){
  const ta=el("textarea",{class:"hm-ta",rows:"2",placeholder:tr("hm.ph"),"aria-label":tr("hm.ph"),maxlength:"20000",
    oninput:()=>{fit();upd()},onkeydown:e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();hmSend()}}});
  const fit=()=>{ta.style.height="auto";ta.style.height=Math.min(ta.scrollHeight,240)+"px"};
  const upd=()=>{send.disabled=HM.busy||(!ta.value.trim()&&!HM.atts.length)||!AGENT_CATALOG.some(a=>a.installed)};
  const ag=K.menu({className:"hm-ag",label:tr("hm.agent"),search:false,minWidth:200,
    onChange:v=>{HM.ag=v;HM.model="";HM.effort="";store.set("agent",v);HM.ckey="";hmCtl()}});
  const ags=el("span",{class:"hm-ags"},ag.el);
  /* phones: model and effort live in the agent pill's menu so the composer keeps one row */
  const phoneMenu=e=>{if(dsk)return;const a=HM.ag?agentMeta(HM.ag):null,caps=a?.capabilities||[],hasM=caps.includes("launch_model")&&a?.models?.length,hasE=caps.includes("launch_effort");
    if(!hasM&&!hasE)return;
    if(e.type==="keydown"&&e.key!=="ArrowDown"&&e.key!=="ArrowUp")return;
    e.stopImmediatePropagation();e.preventDefault();
    if(ag.el.getAttribute("aria-expanded")==="true"){ag.close(true);return}
    const E=HM.els,agents=AGENT_CATALOG.filter(x=>x.installed);
    const items=[{header:tr("hm.agent")},...agents.map(x=>({id:"a:"+x.id,label:x.label,icon:MARK[x.id]||MARK.claude}))];
    if(hasM)items.push({header:tr("model")},...modelItems(a).map(m=>({...m,id:"m:"+m.id})));
    if(hasE)items.push({header:tr("effort")},{id:"e:",label:tr("eff.auto")},...(a.efforts||[]).map(id=>({id:"e:"+id,label:EFFN[id]||id})));
    K.popover(ag.el,{items,value:"a:"+HM.ag,label:tr("hm.agent"),search:false,minWidth:220,
      onPick:it=>{const v=it.id.slice(2);
        if(it.id[0]==="a"){HM.ag=v;HM.model="";HM.effort="";store.set("agent",v);HM.ckey="";hmCtl()}
        else if(it.id[0]==="m"){HM.model=v;E.mm.setValue(v)}else{HM.effort=v;E.em.setValue(v)}}});
    const kids=document.querySelector(".k-pop .k-pop-list")?.children||[];
    items.forEach((it,i)=>{if(it.header||!kids[i])return;const sel=it.id==="m:"+HM.model||it.id==="e:"+HM.effort;
      if(sel){kids[i].classList.add("k-picked");kids[i].setAttribute("aria-selected","true");const ck=kids[i].querySelector(".k-pop-ck");if(ck)ck.innerHTML=K.icons.check||""}})};
  ag.el.addEventListener("click",phoneMenu,true);ag.el.addEventListener("keydown",phoneMenu,true);
  const fm=K.menu({className:"hm-fold",label:tr("folder"),icon:K.icons.folder,minWidth:280,
    onChange:v=>{HM.cwd=v;store.set("cwd",v)},
    onAction:()=>pickFolder(HM.cwd,v=>{HM.cwd=v;HM.ckey="";hmCtl()})});
  const mm=K.menu({className:"hm-mdl",label:tr("model"),icon:K.icons.sparkles,onChange:v=>{HM.model=v}});
  const em=K.menu({className:"hm-eff",label:tr("effort"),icon:K.icons.pulse,onChange:v=>{HM.effort=v}});
  const send=el("button",{class:"hm-go",type:"button","aria-label":tr("hm.send"),title:tr("hm.send"),onclick:()=>hmSend()},
    el("span",{class:"hm-go-t"},tr("hm.send")),el("span",{class:"hm-go-i","aria-hidden":"true",html:ICON.send}));
  /* adjuntos: se guardan aquí y se suben al enviar, a la carpeta elegida en ese momento (la sesión aún no existe) */
  const inFile=el("input",{type:"file",multiple:true,hidden:true,onchange:()=>{hmAddFiles([...inFile.files]);inFile.value=""}});
  const att=el("button",{class:"hm-att",type:"button","aria-label":tr("hm.attach"),title:tr("hm.attach"),html:ICON.plus,onclick:()=>inFile.click()});
  const tray=el("div",{class:"tray hm-tray",hidden:true});
  ta.addEventListener("paste",e=>{const f=[...(e.clipboardData?.files||[])];if(f.length){e.preventDefault();hmAddFiles(f)}});
  const card=el("div",{class:"hm-comp"},tray,ta,el("div",{class:"hm-ctl"},att,ags,fm.el,mm.el,em.el,send),inFile);
  card.addEventListener("dragover",e=>{if(e.dataTransfer?.types?.includes("Files")){e.preventDefault();card.classList.add("drop")}});
  card.addEventListener("dragleave",()=>card.classList.remove("drop"));
  card.addEventListener("drop",e=>{card.classList.remove("drop");if(e.dataTransfer?.files?.length){e.preventDefault();hmAddFiles([...e.dataTransfer.files])}});
  const head=el("div",{class:"hm-head"},hmAzul(),el("h1",{},hmGreet()),el("p",{},hmStatus()));
  const body=el("div",{class:"hm-body"});
  root.replaceChildren(el("div",{class:"hm-in"},el("section",{class:"hm-top"},el("div",{class:"hm-wm","aria-hidden":"true"},"ⵔ"),head,card),body));
  HM.els=root._els={root,ta,ags,ag,fm,mm,em,send,head,body,fit,upd,tray};HM.key=HM.ckey="";hmTray()}
/* The Tifinagh greeting above the time-of-day greeting (BRAND.md: 40% of the greeting size, ocre/oro, decorative). */
function tfngGreeting(word,px){const s=el("span",{class:"tfng-g","aria-hidden":"true"},word);if(px)s.style.setProperty("--tg",px+"px");return s}
function hmAzul(){return tfngGreeting("ⴰⵣⵓⵍ")}
/* First access: the token link redirects to /?welcome=1 once the cookie is set. The page drops the hint at once and shows the welcome
   unless this browser already saw it (localStorage adrar.welcomed). The hint grants nothing: the page is only served to authenticated clients. */
/* The backdrop: large Tifinagh letters of ⴰⴷⵔⴰⵔ and ⴰⵏⵙⵓⴼ drifting slowly behind the card (decorative, aria-hidden).
   Each entry: letter, left %, top %, size (vmin), tilt (deg), drift period (s), outlined. */
const WL_GLYPHS=[["ⵔ",-6,-4,62,-8,26,0],["ⴷ",70,4,34,10,21,1],["ⴰ",80,58,46,-6,24,0],["ⵏ",2,62,30,12,19,1],["ⵙ",40,78,24,-14,22,1],
  ["ⵓ",56,-2,18,6,17,0],["ⴼ",24,30,14,-4,20,1],["ⵣ",88,30,16,14,18,1]];
function welcomeBackdrop(){
  const glyphs=WL_GLYPHS.map(([g,x,y,s,r,d,o],i)=>{const n=el("span",{class:"wl-g"+(o?" wl-g-o":"")},g);
    n.style.cssText=`left:${x}%;top:${y}%;--s:${s}vmin;--r:${r}deg;--d:${d}s;--i:${i}`;return n});
  return el("div",{class:"wl-bg","aria-hidden":"true"},el("div",{class:"wl-glow"}),...glyphs)}
function welcomeShow(){
  const done=()=>{try{localStorage.setItem("adrar.welcomed","1")}catch{}w.classList.add("out");setTimeout(()=>w.remove(),140)};
  const logo=K.stateIcon("rest",{size:56});logo.removeAttribute("role");logo.setAttribute("aria-hidden","true");
  const w=el("div",{class:"wl",id:"welcome"},welcomeBackdrop(),el("div",{class:"wl-card",role:"dialog","aria-labelledby":"wl-h"},el("span",{class:"wl-logo"},logo),
    el("div",{class:"wl-t"},tfngGreeting("ⴰⵏⵙⵓⴼ",12),el("h1",{id:"wl-h"},tr("wl.title",{app:APP}))),
    el("p",{},tr("wl.body")),el("button",{class:"wl-go",type:"button",onclick:done},tr("wl.go"))));
  document.body.append(w);w.querySelector("button").focus()}
function welcomeInit(){let ask=false;
  try{const u=new URL(location.href);if(u.searchParams.has("welcome")){ask=true;u.searchParams.delete("welcome");history.replaceState(null,"",u.pathname+u.search+u.hash)}}catch{}
  if(ask){let seen=false;try{seen=!!localStorage.getItem("adrar.welcomed")}catch{}if(!seen)welcomeShow()}}
function hmAddFiles(files){
  for(const f of files){if(f.size>100*1048576){toast(tr("att.max",{f:f.name}),true);continue}
    HM.atts.push({file:f,name:f.name||tr("att.defname"),type:f.type||"application/octet-stream",size:f.size,status:"wait",p:0,url:/^(image|video)\//.test(f.type)?URL.createObjectURL(f):null})}
  hmTray()}
function hmTray(){const E=HM.els;if(!E)return;const tray=E.tray;
  tray.hidden=!HM.atts.length;
  tray.replaceChildren(...HM.atts.map(a=>{
    const ext=(a.name.split(".").pop()||"").slice(0,4),kids=[];
    if(a.type.startsWith("image/")&&a.url)kids.push(el("img",{src:a.url,alt:""}));
    else if(a.type.startsWith("video/")&&a.url)kids.push(el("video",{src:a.url,muted:true,playsinline:true,preload:"metadata"}));
    else kids.push(el("span",{html:a.type.startsWith("audio/")?ICON.music:ICON.file,style:"display:contents"}),el("span",{class:"ext"},ext),el("span",{class:"fn"},a.name));
    if(a.status==="up"||a.status==="err")kids.push(el("span",{class:"prog"},a.status==="err"?tr("err"):el("span",{class:"pg"},K.stateIcon("uploading",{size:16}),el("span",{class:"pc"},Math.round(a.p*100)+"%"))));
    kids.push(el("button",{class:"x",type:"button","aria-label":tr("remove"),html:ICON.x,disabled:HM.busy,onclick:()=>{if(HM.busy)return;a.url&&URL.revokeObjectURL(a.url);HM.atts.splice(HM.atts.indexOf(a),1);hmTray()}}));
    const n=el("div",{class:"att"+(a.status==="err"?" err":""),title:a.name+(a.err?" — "+a.err:"")},kids);
    n.querySelector("svg")?.classList.add("ic");return n}));
  E.upd()}
/* sube un adjunto a la carpeta donde arrancará la sesión; si ya se subió a esa carpeta no lo repite */
async function hmUpload(a,cwd){if(a.status==="ok"&&a.cwd===cwd)return a.info;
  a.status="up";a.p=0;a.err="";hmTray();const f=await shrinkImg(a.file);
  return new Promise((ok,ko)=>{const x=new XMLHttpRequest();
    x.open("POST",`/api/upload?cwd=${encodeURIComponent(cwd)}&filename=${encodeURIComponent(f.name||"file")}`);
    x.upload.onprogress=e=>{if(e.lengthComputable){a.p=e.loaded/e.total;const pr=HM.els?.tray.children[HM.atts.indexOf(a)]?.querySelector(".prog .pc");if(pr)pr.textContent=Math.round(a.p*100)+"%"}};
    x.onload=()=>{let j={};try{j=JSON.parse(x.responseText)}catch{}
      if(x.status===200&&j.path){Object.assign(a,{info:j,cwd,status:"ok"});hmTray();ok(j)}
      else{a.status="err";a.err=j.error||tr("err.http",{n:x.status});hmTray();ko(new Error(a.name+": "+a.err))}};
    x.onerror=()=>{a.status="err";a.err=tr("err.offline");hmTray();ko(new Error(a.name+": "+a.err))};
    x.send(f)})}
/* model menu items: the catalog may already carry its own default entry (empty id) */
function modelItems(a){const ms=(a.models||[]).map(m=>({id:m.id,label:srv(m.label),desc:srv(m.desc||""),short:m.id?undefined:tr("default")}));
  return ms.some(m=>!m.id)?ms:[{id:"",label:tr("default"),short:tr("default")},...ms]}
function hmFolderItems(){
  const seen=new Set(),out=[],proj=[],other=[];
  for(const p of HM.proj?.projects||[]){const c=short(p.cwd);if(seen.has(c))continue;seen.add(c);proj.push({id:c,label:p.name,short:dsk?c:p.name,desc:(p.branch?p.branch+" · ":"")+c,icon:K.icons.git||ICON.git})}
  for(const p of HM.proj?.projects||[])for(const w of p.worktrees||[])seen.add(short(w.cwd));   // worktrees live under their repository
  const more=[HM.cwd,...(cache?.sessions||[]).filter(s=>s.kind==="interactive").map(s=>short(s.cwd))].filter(Boolean);
  for(const c of more){if(seen.has(c))continue;seen.add(c);other.push({id:c,label:base(c),short:dsk?c:base(c),desc:c,icon:K.icons.folder})}
  if(proj.length)out.push({header:tr("hm.recentproj")},...proj);
  if(other.length)out.push({header:tr("hm.otherfold")},...other.slice(0,12));
  out.push({id:"__browse__",action:true,label:tr("hm.browse"),icon:K.icons.folder});
  return out}
function hmCtl(){const E=HM.els;if(!E)return;
  const ch=AGENT_CATALOG.filter(a=>a.installed);
  if(!HM.ag||!ch.some(a=>a.id===HM.ag))HM.ag=ch.some(a=>a.id===store.get("agent","claude"))?store.get("agent","claude"):ch[0]?.id||null;
  if(HM.cwd==null)HM.cwd=store.get("cwd","~/Work");
  const a=HM.ag?agentMeta(HM.ag):null,caps=a?.capabilities||[];
  const key=JSON.stringify([ch.map(x=>x.id),HM.ag,HM.proj?.projects?.map(p=>[p.cwd,p.branch]),HM.cwd,HM.model,HM.effort,a?.models?.length,a?.efforts,(cache?.sessions||[]).length,dsk]);if(key===HM.ckey)return;HM.ckey=key;
  E.ag.set(ch.map(x=>({id:x.id,label:x.label,icon:MARK[x.id]||MARK.claude})),HM.ag);
  E.ag.el.hidden=!ch.length;E.ags.querySelector(".hm-mut")?.remove();
  if(!ch.length)E.ags.append(el("span",{class:"hm-mut"},tr("hm.noagent")));
  E.fm.set(hmFolderItems(),HM.cwd);
  const hasM=caps.includes("launch_model")&&a?.models?.length,hasE=caps.includes("launch_effort");
  E.mm.el.hidden=!hasM;E.em.el.hidden=!hasE;
  if(hasM)E.mm.set(modelItems(a),HM.model);
  if(hasE)E.em.set([{id:"",label:tr("effort")+" · "+tr("eff.auto"),short:tr("eff.auto")},...(a.efforts||[]).map(id=>({id,label:EFFN[id]||id}))],HM.effort);
  E.upd()}
async function hmSend(){const E=HM.els;if(!E||HM.busy)return;let text=E.ta.value.trim();if((!text&&!HM.atts.length)||!HM.ag)return;
  HM.busy=true;E.send.dataset.busy="1";E.send.title=tr("hm.sending");E.upd();
  try{if(HM.atts.length){E.send.title=tr("hm.uploading");hmTray();const cwd=HM.cwd||"~";const list=[];
      for(const a of HM.atts)list.push(await hmUpload(a,cwd));
      text=(text||(list.length===1?"I am sending you this file.":"I am sending you these files."))+attBlock(list);E.send.title=tr("hm.sending")}
    const r=await api("/api/launch",{agent:HM.ag,cwd:HM.cwd,args:"",model:HM.model,effort:HM.effort,text});
    store.set("agent",HM.ag);store.set("cwd",HM.cwd);E.ta.value="";E.fit();vibe();
    HM.atts.forEach(a=>a.url&&URL.revokeObjectURL(a.url));HM.atts.length=0;
    if(tab!=="home")showTab("home");
    openTerm({name:r.name,agent:HM.ag,title:tr("newchat")});
    if(r.sent)(pendingBy[r.name]||(pendingBy[r.name]=[])).push({text,at:Date.now()});
    else{toast(tr("hm.notsent"),true);setTimeout(()=>topOf(tab)?.prefill?.(text),400)}
    ROOT.home.tick()}
  catch(e){toast(e.message,true)}
  finally{HM.busy=false;delete E.send.dataset.busy;E.send.title=tr("hm.send");hmTray()}}
/* «Nuevo chat aquí» y «Trabajar en esto»: rellenan el compositor */
function hmFill({cwd,text}){if(topOf(tab))popToRoot(tab);const E=HM.els;if(!E)return;
  if(cwd){HM.cwd=short(cwd);HM.ckey=""}if(text!=null){E.ta.value=text;E.fit()}hmCtl();E.upd();setTimeout(()=>{E.ta.focus();E.ta.setSelectionRange(E.ta.value.length,E.ta.value.length)},60)}
function hmGo(){if(!dsk)return;if(tab!=="home")showTab("home");if(topOf("home"))popToRoot("home");hmShow();navPush({k:"home"});setTimeout(()=>HM.els?.ta.focus(),80)}
function hmShow(){if(!hmShown()){hmClosePickers();return}hmCtl();hmPaint();hmFetch()}
/* a picker menu is only meaningful while Home is on screen: never leave one mounted when it is hidden */
function hmClosePickers(){const E=HM.els;if(!E)return;for(const m of[E.ag,E.fm,E.mm,E.em])if(m.el.getAttribute("aria-expanded")==="true"){m.close(false);break}}
async function hmFetch(){if(!hmShown())return;const n=Date.now();
  if(n-HM.pt>(HM.proj?.loading?2500:9000)){HM.pt=n;try{HM.proj=await api("/api/projects");hmCtl();hmPaint()}catch{}}
}
clearInterval(HM.timer);HM.timer=setInterval(hmFetch,2500);
const hmSec=(title,node,cls,o)=>el("section",{class:"hm-sec "+(cls||"")},el("div",{class:"hm-sh"},el("h2",{},title),o&&o.n!=null?el("span",{class:"hm-n"},String(o.n)):null,o&&o.right||null),node);
/* one row component for attention, running, work and recent lists */
function hmRow({tag,cls,lead,leadCls,title,href,meta,line,actions,onclick}){
  const u=href&&ghUrl(href);
  const r=el(tag||"div",{class:"hm-row "+(cls||"")},
    el("span",{class:"hm-lead "+(leadCls||""),html:lead||""}),
    el("span",{class:"hm-main"},el(u?"a":"span",u?{class:"hm-rt",href:u,target:"_blank",rel:"noopener noreferrer",title}:{class:"hm-rt",title},title),
      meta&&meta.length?el("span",{class:"hm-rm"},...meta):null,line||null),
    actions&&actions.length?el("span",{class:"hm-ra"},...actions):null);
  if(onclick){if(tag!=="button"){r.setAttribute("role","button");r.tabIndex=0;r.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target===r){e.preventDefault();onclick()}})}
    r.addEventListener("click",e=>{if(e.target.closest("a,button:not(.hm-row)"))return;onclick()})}
  return r}
const hmMark=a=>MARK[a]||MARK.claude;
/* attention and running cards: state symbol, name, what it asks or since when, and the reply action */
function hmCard(t,kind){
  const wait=kind==="wait",sum=agentSummary(t),title=trName(t);
  const go=()=>openTerm(t);
  const auto=t.automation?K.chip(tr("au.chip"),{icon:IC_BOLT,tone:"warn",title:tr("nav.auto")}):null;
  const sub=wait?(sum.text?el("span",{class:"hm-line"},sum.text):null):el("span",{class:"hm-sub"},tr("si.working")+" · "+tr("hm.since",{t:bgDur(t.created)}));
  const r=el("div",{class:"hm-cd hm-"+kind,role:"button",tabindex:"0",onclick:e=>{if(e.target.closest("a,button"))return;go()},
      onkeydown:e=>{if((e.key==="Enter"||e.key===" ")&&e.target===e.currentTarget){e.preventDefault();go()}}},
    el("span",{class:"hm-st"},K.stateIcon(wait?"waiting":"working",{size:wait?44:40})),
    el("span",{class:"hm-main"},el("span",{class:"hm-ct"},el("span",{class:"hm-rt",title},title),wait?el("span",{class:"hm-tag"},tr("si.waiting")):null,auto),sub),
    wait?el("button",{class:"hm-reply",type:"button",onclick:e=>{e.stopPropagation();go()}},tr("hm.reply")):null);
  return r}
function hmChecks(g){if(!g||!g.available)return null;
  const pr=g.pr;let st="",txt="";
  if(pr){const c=pr.checks||{};st=c.failed?"bad":c.pending?"pend":(c.passed?"ok":"");txt="#"+pr.number+(pr.draft?" · "+tr("hm.draft"):"")}
  else if(g.ci){st=g.ci==="success"?"ok":/fail|cancel|timed|error/.test(g.ci)?"bad":"pend";txt=tr("hm.ci")}
  else return null;
  const u=pr&&ghUrl(pr.url);
  return el(u?"a":"span",Object.assign({class:"hm-bdg "+st},u?{href:u,target:"_blank",rel:"noopener noreferrer",onclick:e=>e.stopPropagation()}:{}),K.stateIcon(st==="ok"?"done.checks":st==="bad"?"error.checks":st==="pend"?"working.checks":"rest",{size:14}),txt)}
function hmOpenSession(s){const x=(cache?.sessions||[]).find(q=>q.id===s.id);openAny(x||{id:s.id,agent:s.agent})}
function hmProject(p){
  const wts=p.worktrees||[];
  const wtItems=()=>wts.map(w=>({id:w.cwd,label:w.name,desc:(w.branch?w.branch+" · ":"")+ago(w.last),icon:K.icons.git||ICON.git,wt:w}));
  const pick=(it)=>{if(it.id==="open")hmOpenSession(p.session);else if(it.id==="new")hmFill({cwd:p.cwd,text:null});else if(it.wt)hmOpenSession(it.wt.session)};
  const st=p.git?el("span",{class:"hm-chg"+(p.dirty?" on":" ok")},p.dirty?bgN(p.dirty,"hm.changes"):tr("hm.clean")):el("span",{class:"hm-chg"},tr("hm.nogit"));
  const wtc=wts.length?el("button",{class:"k-chip hm-wtc",type:"button","aria-haspopup":"menu",title:tr("hm.worktrees"),onclick:e=>{e.stopPropagation();
    K.popover(wtc,{minWidth:240,label:tr("hm.worktrees"),search:false,onPick:pick,items:wtItems()})}},bgN(wts.length,"hm.wt")):null;
  const lnk=(label,fn,title)=>el("button",{class:"hm-lnk",type:"button",title:title||null,onclick:e=>{e.stopPropagation();fn()}},label);
  const card=el("div",{class:"hm-card hm-proj",role:"button",tabindex:"0",title:short(p.cwd),onclick:e=>{if(e.target.closest("a,button"))return;hmOpenSession(p.session)},
    onkeydown:e=>{if(e.key==="Enter"&&e.target===e.currentTarget){e.preventDefault();hmOpenSession(p.session)}}},
    el("div",{class:"hm-ph"},el("b",{title:p.name},p.name),hmChecks(p.github),st),
    el("div",{class:"hm-gl"},el("span",{class:"hm-br"},p.git?(p.branch||"–"):short(p.cwd)),wtc),
    el("div",{class:"hm-acts"},lnk(tr("hm.newhere"),()=>hmFill({cwd:p.cwd,text:null})),el("span",{class:"hm-dot","aria-hidden":"true"},"·"),
      lnk(tr("hm.last"),()=>hmOpenSession(p.session),srv(p.session.title)+" · "+ago(p.last))));
  return card}
function hmItem(it,kind){
  const proj=((SB.proj||HM.proj)?.projects||[]).find(p=>p.repo&&p.repo===it.repo);
  const icon=kind==="issues"?K.icons.info:K.icons.merge;
  return hmRow({cls:"hm-it",lead:icon,leadCls:it.draft?"draft":kind==="issues"?"iss":"ok",title:it.title,href:it.url,
    meta:[K.chip(it.repo,{icon:K.icons.git||ICON.git,title:it.repo}),el("span",{},"#"+it.number),it.draft?K.chip(tr("hm.draft")):null,it.updated?el("span",{},tsAgo(it.updated)):null].filter(Boolean),
    actions:[el("button",{class:"btn-icon btn-sm",type:"button","aria-label":tr("hm.workon"),title:tr("hm.workon"),html:K.icons.sparkles,
      onclick:()=>hmFill({cwd:proj?proj.cwd:null,text:tr("hm.workon.text",{repo:it.repo,n:it.number,title:it.title})})})]})}
/* nothing running: the symbol at rest as ⴰ and what it means */
function hmEmpty(){return el("aside",{class:"hm-sec hm-empty"},el("div",{class:"hm-sh"},el("h2",{},tr("hm.emptyh"))),
  el("div",{class:"hm-ec"},K.stateIcon("free.empty",{size:72}),el("span",{class:"hm-tf","aria-hidden":"true"},"ⴰ"),el("span",{class:"hm-et"},tr("hm.idle")),el("span",{class:"hm-ed"},tr("hm.empty.t"))))}
function hmPaint(){const E=HM.els;if(!E||!cache||!hmShown())return;
  const d=cache,att=d.terminals.filter(wants),pend=pendItems(d),pnow=pend.filter(x=>x.state==="open"),run=d.terminals.filter(t=>!wants(t)&&(t.working||bgRun(t.bg)>0));
  const recent=d.sessions.filter(s=>s.kind==="interactive").slice(0,8);
  const key=JSON.stringify([hmGreet(),hmStatus(),att.map(t=>[t.name,trName(t),agentSummary(t).text,t.automation]),run.map(t=>[t.name,trName(t),agentSummary(t).text,bgDur(t.created),t.automation]),
    HM.proj,recent.map(s=>[s.id,s.title,ago(s.mtime),s.live]),pend.map(x=>[x.t.name,trName(x.t),x.text,x.state])]);
  if(key===HM.key)return;HM.key=key;
  E.head.querySelector("h1").textContent=hmGreet();E.head.querySelector("p").textContent=hmStatus();
  const out=[];
  if(att.length||pnow.length)out.push(hmSec(tr("hm.attn"),el("div",{class:"hm-rows hm-cards"},...att.map(t=>hmCard(t,"wait")),pnow.length?pnNote(pnow.length):null),"hm-attn"));
  if(run.length)out.push(hmSec(tr("hm.run"),el("div",{class:"hm-rows hm-cards hm-runs"},...run.map(t=>hmCard(t,"run"))),"hm-runsec"));
  const pj=HM.proj?.projects||[];
  const proj=hmSec(tr("hm.proj"),pj.length?el("div",{class:"hm-grid hm-pg"},...pj.map(hmProject)):el("p",{class:"hm-mut"},...(HM.proj?[tr("hm.noproj")]:[el("span",{class:"ld"},K.stateIcon("loading.data",{size:14}),tr("loading"))])),"hm-projsec");
  out.push(el("div",{class:"hm-lower"},proj,!att.length&&!run.length?hmEmpty():null));
  out.push(hmSec(tr("hm.recent"),recent.length?el("div",{class:"hm-rows hm-rec"},...recent.map(s=>hmRow({tag:"button",cls:"hm-r",lead:hmMark(s.agent),leadCls:"hm-mk "+s.agent,title:(sbPrefs().names[s.id]||srv(s.title)),onclick:()=>openAny(s),
    meta:[K.chip(s.project||base(s.cwd),{icon:K.icons.folder}),el("span",{},ago(s.mtime))]}))):el("p",{class:"hm-mut"},tr("hm.nosess")),"hm-recsec"));
  E.body.replaceChildren(...out)}
function langRow(){const I=window.AdrarI18n;
  const m=K.menu({className:"d-lang",label:tr("set.lang"),value:I.pref,search:false,align:"end",minWidth:180,
    items:[{id:"",label:tr("set.auto")},...I.list.map(([c,n])=>({id:c,label:n}))],onChange:v=>{I.setPref(v);location.reload()}});
  return el("div",{class:"d-langrow"},el("span",{},tr("set.lang")),m.el)}
const dskStatus=t=>wants(t)?"wait":(t.working||bgRun(t.bg)>0)?"work":"idle";
function dskGroup(sec){const n=Math.round((()=>{const a=new Date();a.setHours(0,0,0,0);const b=new Date(sec*1000);b.setHours(0,0,0,0);return(a-b)/864e5})());
  return n<=0?tr("today"):n===1?tr("yesterday"):n<7?tr("d.last7"):tr("d.older")}
/* Barra lateral: preferencias locales en localStorage (adrar.sb*) y las compartidas (nombres, fijadas, ocultas) en el servidor (/api/sidebar). */
const SB_AGENTS=["claude","codex","gemini"];
const sbPrefs=()=>(cache&&cache.sidebar)||{names:{},pinned:[],hidden:[]};
function sbSave(patch){const cur=sbPrefs();if(cache)cache.sidebar=Object.assign(cur,patch);dskKey="";dskPaint();ROOT.hist.render(cache,true);HM.key="";hmPaint();topPaint();PN.paint&&PN.paint();
  return api("/api/sidebar",patch).then(r=>{if(cache)cache.sidebar=r;dskKey="";dskPaint();ROOT.hist.render(cache,true);HM.key="";hmPaint();topPaint();PN.paint&&PN.paint()}).catch(e=>toast(e.message,true))}
/* Decisions the agent leaves for you (Home): an idle agent that ends its turn with a suggested next step (the ghost text of its
   input box), or a session you marked by hand. state: open (Needs your attention), later (Later) or off (dismissed: a different
   suggestion in the same terminal shows again). The automatic detection is a setting; marks made by hand always show. */
const pendMap=()=>sbPrefs().pending||{};
const pendAuto=()=>sbPrefs().pendingAuto!==false;
const sgSend=()=>sbPrefs().suggestionSend===true;
function pendItems(d){const m=pendMap(),out=[];
  for(const t of d.terminals){if(t.dead||wants(t)||t.working||bgRun(t.bg)>0)continue;
    const e=m[t.name],sg=(t.live&&t.live.suggestion)||"";
    if(e&&e.manual&&e.state!=="off")out.push({t,text:e.text||sg,state:e.state,manual:true});
    else if(pendAuto()&&sg&&!(e&&e.text===sg&&e.state==="off"))out.push({t,text:sg,state:e&&e.text===sg&&e.state==="later"?"later":"open",manual:false})}
  return out}
const pendSet=(it,state)=>{const m=Object.assign({},pendMap());
  if(state===null)delete m[it.t.name];else m[it.t.name]={state,text:it.text||"",manual:it.manual};
  return sbSave({pending:m})};
const pendMark=t=>{const m=pendMap(),on=m[t.name]&&m[t.name].manual&&m[t.name].state!=="off";
  return pendSet({t,text:(t.live&&t.live.suggestion)||"",manual:true},on?null:"open")};
/* Pending (#419): the count shown in the top bar, Home and the tab title is blocked agents plus open decisions (Later is not counted).
   The first time this browser saw each suggestion gives its age; an automatic one left open for a day moves to Later by itself. */
const PN_DAY=864e5,pnKey=it=>it.t.name+"\n"+(it.text||"");
const pnCount=d=>d.terminals.filter(wants).length+pendItems(d).filter(x=>x.state==="open").length;
function pnAges(items){const old=store.get("pendSeen",{})||{},m={},now=Date.now();
  for(const it of items){const k=pnKey(it);m[k]=typeof old[k]==="number"?old[k]:now}
  const a=Object.keys(m),b=Object.keys(old);if(a.length!==b.length||a.some(k=>!(k in old)))store.set("pendSeen",m);
  return m}
let pnExpBusy=false;
function pnExpire(d){if(pnExpBusy||!d.sidebar)return;const its=pendItems(d),seen=pnAges(its),now=Date.now();
  const old=its.filter(it=>!it.manual&&it.state==="open"&&now-seen[pnKey(it)]>PN_DAY);if(!old.length)return;
  const m=Object.assign({},pendMap());for(const it of old)m[it.t.name]={state:"later",text:it.text||"",manual:false};
  pnExpBusy=true;sbSave({pending:m}).finally(()=>{pnExpBusy=false})}
/* Home: one line with the waiting symbol and how many decisions wait; it opens Pending */
const pnNote=n=>el("button",{class:"hm-pnote",type:"button",onclick:()=>pgOpen("pending")},
  el("span",{class:"hm-pni"},K.stateIcon("waiting",{size:28}),el("span",{class:"hm-pnn"},String(n))),el("span",{class:"hm-pnt"},tr("pn.home",{n})),
  el("span",{class:"hm-pnc","aria-hidden":"true",html:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>'}));
const sbToggle=(key,id)=>{const l=sbPrefs()[key];return l.includes(id)?l.filter(x=>x!==id):[id,...l]};
const sbSeen=()=>store.get("seen",null);
function sbRename(s){
  const cur=sbPrefs().names[s.id]||"",inp=el("input",{class:"d-rn",type:"text",maxlength:"120",value:cur,placeholder:srv(s.title),"aria-label":tr("sb.rename")});
  const go=()=>{const v=inp.value.trim(),names=Object.assign({},sbPrefs().names);if(v)names[s.id]=v;else delete names[s.id];sh.close();sbSave({names})};
  inp.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();go()}});
  const sh=K.sheet({title:tr("sb.rename"),detents:[220],content:el("div",{class:"cnf"},inp,el("button",{class:"k-btn k-lg k-press",onclick:go},tr("sb.save")),
    el("button",{class:"k-btn k-lg k-gray k-press",onclick:()=>sh.close()},tr("cancel")))});
  setTimeout(()=>{inp.focus();inp.select()},60)}
const IC_PIN=SVG('<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>',1.8),IC_HIDE=K.icons["eye-off"]||ICON.eye;
const sbMenu=s=>{const p=sbPrefs(),pin=p.pinned.includes(s.id),hid=p.hidden.includes(s.id);
  return[...sessMenu(s),"-",{label:tr("sb.rename"),icon:K.icons.pencil||ICON.eye,onTap:()=>sbRename(s)},
    {label:pin?tr("sb.unpin"):tr("sb.pin"),icon:IC_PIN,onTap:()=>sbSave({pinned:sbToggle("pinned",s.id)})},
    {label:hid?tr("sb.unhide"):tr("sb.hide"),icon:hid?ICON.eye:IC_HIDE,onTap:()=>sbSave({hidden:sbToggle("hidden",s.id)})}]};
/* Iconos de la barra: contorno de 16 px (trazo 1.8), como el resto de la familia */
const IC_WORK=SVG('<rect x="3.5" y="7" width="17" height="12" rx="2"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3.5 13h17"/>',1.8);
const IC_REPOS=K.icons.book;
const IC_BOLT=SVG('<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',1.8);
const IC_PR=SVG('<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="18" r="2.2"/><path d="M6 8.2v7.6M18 15.8V9.5A2.5 2.5 0 0 0 15.5 7H12m0 0 2-2m-2 2 2 2"/>',1.8);
const IC_MERGED=SVG('<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="12" r="2.2"/><path d="M6 8.2v7.6M8.2 6C13.5 6 18 7.5 18 9.8"/>',1.8);
const IC_DASH=SVG('<circle cx="12" cy="12" r="8" stroke-dasharray="3.2 3.2"/>',1.8);
/* cwd -> {branch, repo} para las carpetas conocidas (repositorio principal y sus árboles de trabajo) */
const sbCwd=()=>{const m=new Map();for(const p of SB.proj?.projects||[]){m.set(p.cwd,{branch:p.branch,repo:p.repo||null});for(const w of p.worktrees||[])m.set(w.cwd,{branch:w.branch,repo:p.repo||null})}return m};
const sbPrOf=inf=>inf&&inf.repo&&inf.branch?(SB.pr&&SB.pr.repos&&SB.pr.repos[inf.repo]&&SB.pr.repos[inf.repo][inf.branch])||null:null;
function sbIcon(st,inf){
  if(st==="wait")return el("span",{class:"d-ic"},K.stateIcon("waiting",{size:16}));
  if(st==="work")return el("span",{class:"d-ic"},K.stateIcon("working",{size:16}));
  const pr=sbPrOf(inf);
  if(pr&&pr.state==="OPEN")return el("span",{class:"d-ic d-pr open",html:IC_PR,title:tr("sb.pr.open",{n:pr.number})});
  if(pr&&pr.state==="MERGED")return el("span",{class:"d-ic d-pr merged",html:IC_MERGED,title:tr("sb.pr.merged",{n:pr.number})});
  if(inf&&inf.branch)return el("span",{class:"d-ic",html:ICON.git,title:inf.branch});
  return el("span",{class:"d-ic",html:IC_DASH})}
function sbRow(kind,x,o={}){
  const t=kind==="term",p=sbPrefs(),seen=sbSeen()||{};
  const title=t?trName(x):(p.names[x.id]||srv(x.title));
  const st=t?dskStatus(x):(x.live?"work":"");
  const unread=!t&&!x.live&&seen[x.id]!=null&&x.mtime>seen[x.id]+1;
  const more=el("button",{class:"d-more",type:"button","aria-label":tr("sb.more"),title:tr("sb.more"),html:K.icons.more,
    onclick:e=>{e.stopPropagation();const r=more.getBoundingClientRect();row.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:r.left,clientY:r.bottom+4}))},
    onpointerdown:e=>e.stopPropagation()});
  const row=el("div",{class:"d-row"+(t?" d-term":"")+(st==="wait"?" d-wait":"")+(o.dim?" d-dim":"")+" d-l"+(o.lv||0),role:"button",tabindex:"0","data-d":t?x.name:x.id,"data-kind":kind,
    onclick:()=>t?openTerm(x):openAny(x),
    onkeydown:e=>{if((e.key==="Enter"||e.key===" ")&&e.target===row){e.preventDefault();row.click()}}},
    sbIcon(st,o.inf),el("span",{class:"d-tt"},title),
    t&&st==="idle"?el("span",{class:"d-live",title:tr("f.live")},K.stateIcon("free",{size:14,label:tr("f.live")})):null,
    unread?el("span",{class:"d-un",title:tr("sb.unread")},K.stateIcon("unread",{size:14,label:tr("sb.unread")})):null,
    t&&x.automation?el("span",{class:"d-auto",html:IC_BOLT,title:tr("au.chip"),role:"img","aria-label":tr("au.chip")}):null,
    o.pin?el("span",{class:"d-pn",html:IC_PIN,title:tr("sb.pinned")}):null,
    el("span",{class:"d-tm"},ago(t?x.created:x.mtime)),more);
  row.title=title+" · "+agentLabel(x.agent)+" · "+short(x.cwd);
  K.contextMenu(row,()=>t?termMenu(x):sbMenu(x),{radius:8});
  return row}
const sbRank=(st,inf)=>{if(st==="wait")return 5;if(st==="work")return 4;const pr=sbPrOf(inf);return pr&&pr.state==="OPEN"?3:pr&&pr.state==="MERGED"?2:inf&&inf.branch?1:0};
function sbGroup(mem,gk,lv,title,infOf,open){
  let best=null,bs=-1;
  for(const e of mem){const st=e.k==="term"?dskStatus(e.x):(e.x.live?"work":""),r=sbRank(st,infOf(e));if(r>bs){bs=r;best={st,inf:infOf(e)}}}
  const toggle=()=>{const c=Object.assign({},store.get("sbGrp",{}));if(c[gk])delete c[gk];else c[gk]=1;store.set("sbGrp",c);dskKey="";dskPaint()};
  const row=el("div",{class:"d-row d-grp d-l"+lv,role:"button",tabindex:"0","aria-expanded":String(open),"data-g":gk,title:tr("sb.grp",{n:mem.length}),onclick:toggle,
    onkeydown:e=>{if((e.key==="Enter"||e.key===" ")&&e.target===row){e.preventDefault();toggle()}}},
    sbIcon(best.st,best.inf),el("span",{class:"d-tt"},title),el("span",{class:"d-cnt"},"×"+mem.length),
    el("span",{class:"d-tm"},ago(Math.max(...mem.map(e=>e.when)))));
  return row}
function sbFolder(key,label,icon,o={}){
  const col=store.get("sbCol",{}),closed=!!col[key];
  const b=el("button",{class:"d-fold d-l"+(o.lv||0),type:"button","aria-expanded":String(!closed),title:o.title||label,"data-f":key,
    onclick:()=>{const c=Object.assign({},store.get("sbCol",{}));if(c[key])delete c[key];else c[key]=1;store.set("sbCol",c);dskKey="";dskPaint()}},
    el("span",{class:"d-ic",html:icon}),el("span",{class:"d-tt"},label),
    closed&&o.wait?el("span",{class:"d-fw"},K.stateIcon("waiting",{size:14})):null);
  const nw=o.cwd?el("button",{class:"d-fnew",type:"button","aria-label":tr("hm.newhere"),title:tr("hm.newhere"),html:K.icons.plus,
    onclick:e=>{e.stopPropagation();hmGo();hmFill({cwd:o.cwd,text:null})}}):null;
  return[el("div",{class:"d-frow"},b,nw),closed]}
const sbPresent=()=>SB_AGENTS.filter(a=>(cache?.sessions||[]).some(s=>s.agent===a)||(cache?.terminals||[]).some(t=>t.agent===a));
function sbFilterMenu(anchor){
  const ag=store.get("sbAgent","all"),mode=store.get("sbGroup","project"),ck=on=>on?K.icons.check:"";
  const n=SB.n||{};
  K.popover(anchor,{align:"end",minWidth:230,search:false,label:tr("sb.filter"),
    items:[{header:tr("sb.agents")},...["all",...sbPresent()].map(a=>({id:"a:"+a,label:a==="all"?tr("f.all"):agentLabel(a),icon:ck(ag===a)})),
      {header:tr("sb.group")},{id:"g:project",label:tr("sb.byproj"),icon:ck(mode==="project")},{id:"g:date",label:tr("sb.bydate"),icon:ck(mode==="date")},
      {header:tr("sb.show")},
      {id:"t:auto",label:tr("sb.f.auto"),desc:n.auto?String(n.auto):undefined,icon:ck(store.get("sbAuto",false))},
      {id:"t:tmp",label:tr("sb.tmp"),desc:n.tmp?String(n.tmp):undefined,icon:ck(store.get("sbTmpOn",false))},
      {id:"t:hid",label:tr("sb.f.hid"),desc:n.hid?String(n.hid):undefined,icon:ck(store.get("sbHid",false))}],
    onPick:it=>{const[k,v]=it.id.split(":");
      if(k==="a")store.set("sbAgent",v);else if(k==="g")store.set("sbGroup",v);
      else store.set({auto:"sbAuto",tmp:"sbTmpOn",hid:"sbHid"}[v],!store.get({auto:"sbAuto",tmp:"sbTmpOn",hid:"sbHid"}[v],false));
      dskKey="";dskPaint()}})}
function dskPaint(){
  if(!dsk||!dskEls||!cache)return;
  const ag0=store.get("sbAgent","all");if(ag0!=="all"&&!sbPresent().includes(ag0))store.set("sbAgent","all");
  const ag=store.get("sbAgent","all"),okA=a=>ag==="all"||a===ag,mode=store.get("sbGroup","project");
  const showAuto=store.get("sbAuto",false),showTmp=store.get("sbTmpOn",false),showHid=store.get("sbHid",false);
  const p=sbPrefs(),col=store.get("sbCol",{});
  let seen=sbSeen();
  if(!seen){seen={};for(const s of cache.sessions)seen[s.id]=s.mtime;store.set("seen",seen)}
  const cur=topOf(tab);if(cur&&cur.kind==="sess"){const s=cache.sessions.find(x=>x.id===cur.id);if(s&&(seen[s.id]||0)<s.mtime){seen[s.id]=s.mtime;store.set("seen",seen)}}
  const linked=new Set(cache.terminals.map(t=>t.session).filter(Boolean));
  const base0=cache.sessions.filter(s=>!linked.has(s.id)&&okA(s.agent));
  SB.n={hid:base0.filter(s=>p.hidden.includes(s.id)).length,auto:base0.filter(s=>s.kind==="automated").length,tmp:base0.filter(s=>s.kind==="temporary").length};
  const sess=base0.filter(s=>(showHid||!p.hidden.includes(s.id))&&(showAuto||s.kind!=="automated")&&(showTmp||s.kind!=="temporary"));
  const terms=cache.terminals.filter(t=>okA(t.agent));
  const inf=sbCwd();
  const nm=s=>p.names[s.id]||srv(s.title);
  const key=JSON.stringify([ag,mode,showAuto,showTmp,showHid,p,col,Object.keys(seen).length,[...inf],SB.pr&&SB.pr.repos,store.get("sbGrp",{}),
    terms.map(t=>[t.name,trName(t),dskStatus(t),ago(t.created),t.agent,t.cwd,t.repo_root,t.automation]),
    sess.map(s=>[s.id,nm(s),s.live,s.term,ago(s.mtime),s.kind,s.cwd,s.repo_root,seen[s.id]<s.mtime])]);
  if(key===dskKey||document.querySelector(".k-cmenu,.k-pop"))return;dskKey=key;
  const ents=[...terms.map(x=>({k:"term",x,when:x.created})),...sess.map(x=>({k:"sess",x,when:x.mtime}))];
  const pinned=e=>e.k==="sess"&&p.pinned.includes(e.x.id);
  const byRecent=(a,b)=>(pinned(b)-pinned(a))||b.when-a.when;
  const quickOf=e=>(e.k==="sess"&&e.x.kind==="temporary")||!e.x.cwd||short(e.x.cwd)==="~";
  const out=[];
  const infOf=e=>inf.get(e.x.cwd)||(e.x.repo_root?{branch:null,repo:null}:null);
  const rowOf=(e,lv)=>sbRow(e.k,e.x,{lv,inf:inf.get(e.x.cwd)||(e.x.repo_root?{branch:null,repo:null}:null),pin:pinned(e),dim:e.k==="sess"&&p.hidden.includes(e.x.id)});
  /* sesiones de la misma carpeta con el mismo título: una fila «×N» que se despliega */
  const titleOf=e=>e.k==="term"?trName(e.x):nm(e.x),grpOpen=store.get("sbGrp",{});
  const emit=(list,lv)=>{const done=new Set();
    for(const e of list){if(pinned(e)){out.push(rowOf(e,lv));continue}
      const gk=(e.x.cwd||"")+"\u0000"+titleOf(e);if(done.has(gk))continue;
      const mem=list.filter(o=>!pinned(o)&&(o.x.cwd||"")+"\u0000"+titleOf(o)===gk);
      if(mem.length<2){out.push(rowOf(e,lv));continue}
      done.add(gk);out.push(sbGroup(mem,gk,lv,titleOf(e),infOf,!!grpOpen[gk]));if(grpOpen[gk])mem.forEach(m=>out.push(rowOf(m,lv+1)))}};
  if(mode==="project"){
    const quick=[],g=new Map();
    for(const e of ents){if(quickOf(e)){quick.push(e);continue}
      const root=e.x.repo_root||e.x.cwd;let f=g.get(root);if(!f)g.set(root,f={root,own:[],wt:new Map(),last:0,git:!!e.x.repo_root});
      f.last=Math.max(f.last,e.when);
      if(!e.x.repo_root||e.x.cwd===root||e.x.cwd===root+"/")f.own.push(e);else{const l=f.wt.get(e.x.cwd)||[];l.push(e);f.wt.set(e.x.cwd,l)}}
    if(quick.length){const [fr,closed]=sbFolder("~quick",tr("sb.quick"),ICON.chat,{wait:quick.some(e=>e.k==="term"&&dskStatus(e.x)==="wait")});
      out.push(fr);if(!closed)emit(quick.sort(byRecent),1)}
    for(const f of[...g.values()].sort((a,b)=>b.last-a.last)){
      const all=[...f.own,...[...f.wt.values()].flat()];
      const [fr,closed]=sbFolder(f.root,base(f.root),K.icons.folder,{title:short(f.root),cwd:f.root,wait:all.some(e=>e.k==="term"&&dskStatus(e.x)==="wait")});
      out.push(fr);if(closed)continue;
      emit(f.own.sort(byRecent),1);
      for(const[wc,l]of[...f.wt].sort((a,b)=>Math.max(...b[1].map(e=>e.when))-Math.max(...a[1].map(e=>e.when)))){
        const [wr,wclosed]=sbFolder(wc,base(wc),ICON.git,{lv:1,title:short(wc),cwd:wc,wait:l.some(e=>e.k==="term"&&dskStatus(e.x)==="wait")});
        out.push(wr);if(!wclosed)emit(l.sort(byRecent),2)}}}
  else{
    const pin=ents.filter(pinned).sort(byRecent);
    if(pin.length){out.push(el("div",{class:"d-sub"},tr("sb.pinned")));pin.forEach(e=>out.push(rowOf(e,0)))}
    const g=new Map();for(const e of ents.filter(e=>!pinned(e)).sort(byRecent)){const k=e.k==="term"?tr("tab.agents"):dskGroup(e.when);if(!g.has(k))g.set(k,[]);g.get(k).push(e)}
    for(const[k,arr]of g){out.push(el("div",{class:"d-sub"},k));emit(arr,0)}}
  if(!ents.length)out.push(el("p",{class:"d-none"},ag!=="all"?tr("d.nores"):tr("d.nothing")));
  const sc=dskEls.list.scrollTop;dskEls.list.replaceChildren(...out);dskEls.list.scrollTop=sc;dskMark()}
function dskMark(){if(!dsk||!dskEls)return;ctxSync();const c=topOf(tab);topMark();
  dskEls.list.querySelectorAll(".d-row").forEach(r=>{const on=!!c&&(c.kind==="term"?r.dataset.kind==="term"&&r.dataset.d===c.name:c.kind==="sess"&&r.dataset.kind==="sess"&&r.dataset.d===c.id);
    r.classList.toggle("sel",on);if(on)r.setAttribute("aria-current","true");else r.removeAttribute("aria-current")});
  if(c&&c.kind==="sess"&&cache){const s=cache.sessions.find(x=>x.id===c.id),seen=sbSeen()||{};if(s&&(seen[s.id]||0)<s.mtime){seen[s.id]=s.mtime;store.set("seen",seen);dskKey="";dskPaint()}}}
/* datos de proyectos y de PR por rama para el árbol (solo con la página a la vista) */
const SB={proj:null,pr:null,pt:0,rt:0,n:{}};
async function sbFetch(){if(!visible())return;if(!dsk&&topOf(tab)?.kind!=="page")return;const n=Date.now();   /* phones: only while a page (Repositories, My work…) is open */
  if(n-SB.pt>(SB.proj&&SB.proj.loading?2500:8000)){SB.pt=n;try{SB.proj=await api("/api/projects?all=1");dskPaint()}catch{}}
  if(SB.proj&&SB.proj.github&&n-SB.rt>(SB.pr&&SB.pr.loading?2500:30000)){SB.rt=n;try{SB.pr=await api("/api/prmap");dskPaint()}catch{}}}
setInterval(sbFetch,2500);
/* historial de navegación (atrás/adelante) entre Inicio, páginas, chats y sesiones */
const NAV={h:[],i:-1,quiet:false};
/* cerrar un chat o una página (Esc, atrás, cualquier vía) deja constancia de dónde se vuelve */
function navClosed(id){if(!dsk||id!==tab)return;const c=topOf(id);
  navPush(!c?{k:"home"}:c.kind==="term"?{k:"term",name:c.name,agent:c.key&&c.key.agent}:c.kind==="sess"?{k:"sess",id:c.id}:c.kind==="page"?{k:"page",page:c.page,repo:c.repo}:{k:"home"})}
const navKey=l=>l.k+"|"+(l.name||l.id||l.page||"")+"|"+(l.repo||"");
function navPush(l){if(!dsk)return;
  if(!NAV.h.length||navKey(NAV.h[NAV.i])!==navKey(l)){NAV.h=NAV.h.slice(0,NAV.i+1);NAV.h.push(l);if(NAV.h.length>50)NAV.h.shift();NAV.i=NAV.h.length-1}
  navBtns()}
function navBtns(){if(dskEls){dskEls.bk.disabled=NAV.i<=0;dskEls.fw.disabled=NAV.i>=NAV.h.length-1}}
function navStep(d){const i=NAV.i+d;if(i<0||i>=NAV.h.length)return;NAV.i=i;navBtns();const l=NAV.h[i];
  if(l.k==="home")hmGo();else if(l.k==="term")openTerm({name:l.name,agent:l.agent});else if(l.k==="sess")openSess(l.id);else if(l.k==="page")pgOpen(l.page,l.repo)}

/* ---------- Páginas del área principal (PC): Mi trabajo, Repositorios y la página de un repositorio ---------- */
const PG={work:null,wt:0,wseg:"prs",wrepo:"",wsel:"",wif:store.get("wkIssues","all")};
const pgTitle=(page,repo)=>page==="settings"?tr("set.title"):page==="mywork"?tr("nav.mywork"):page==="pending"?tr("nav.pending"):page==="automations"?tr("nav.auto"):page==="store"?tr("st.title"):page==="repos"?tr("nav.repos"):(((SB.proj&&SB.proj.projects)||[]).find(p=>p.cwd===repo)||{}).name||base(repo||"");
function pgOpen(page,repo){repo=repo||null;const c=topOf(tab);
  if(c&&c.kind==="page"&&c.page===page&&(c.repo||null)===repo)return;
  if(tab!=="home")showTab("home");replacing();
  pushView(tab,e=>PageView(e,page,repo),{title:pgTitle(page,repo)});navPush({k:"page",page,repo})}
function PageView(ent,page,repo){
  const ctl={kind:"page",page,repo,ms:4000,key:{t:"page",page,repo}};
  const body=el("div",{class:"pg-in cx-body"});
  ent.sc.append(el("div",{class:"pg-wrap"},body));
  navTitle(ent,pgTitle(page,repo),"");
  const P=(page==="settings"?window.AdrarSettings.PgSettings:page==="mywork"?PgWork:page==="pending"?PgPend:page==="automations"?PgAuto:page==="store"?window.AdrarStore.PgStore:page==="repos"?PgRepos:PgRepo)(body,ent,repo);
  ctl.tick=guarded(()=>P.tick());ctl.destroy=()=>P.destroy&&P.destroy();
  return ctl}
const pgSkel=()=>el("div",{class:"k-skel",style:"height:56px;border-radius:12px;margin:8px 0"});
const pgHead=(title,sub,right)=>el("div",{class:"pg-h"},el("div",{},el("h1",{},title),sub?el("p",{},sub):null),right||null);
const pgPrs=slug=>Object.values((SB.pr&&SB.pr.repos&&SB.pr.repos[slug])||{}).filter(x=>x.state==="OPEN").length;
/* Mi trabajo: PR propios, revisiones pedidas e incidencias (todas las de tus repositorios y las asignadas), con filtro por repositorio y, en las incidencias, por asignación */
function PgWork(body,ent){
  let key="";
  if(ent&&ent.el)ent.el.classList.add("pg-mywork");
  body.classList.add("pg-work");
  const wide=()=>matchMedia("(min-width:700px)").matches;
  const paint=()=>{const w=PG.work,segs=[["prs","hm.prs","pg.s.prs"],["review","hm.review","pg.s.review"],["issues","hm.issues","pg.s.issues"]];
    const ok=!!w&&!w.loading&&w.available;
    const repos=ok?[...new Set(segs.flatMap(([k])=>w[k]||[]).map(i=>i.repo).filter(Boolean))].sort():[];
    if(PG.wrepo&&!repos.includes(PG.wrepo))PG.wrepo="";
    const k=JSON.stringify([PG.wseg,PG.wrepo,PG.wsel,PG.wif,w,[...(SB.proj?SB.proj.projects.map(p=>[p.cwd,p.repo]):[])]]);if(k===key)return;key=k;
    const inRepo=id=>ok?(w[id]||[]).filter(i=>!PG.wrepo||i.repo===PG.wrepo):[];
    const IF={all:()=>true,mine:i=>!!i.mine,none:i=>!(i.assignees||[]).length};
    if(!IF[PG.wif])PG.wif="all";
    const rows=id=>inRepo(id).filter(id==="issues"?IF[PG.wif]:IF.all);
    const ifBar=()=>{const all=inRepo("issues");
      return el("div",{class:"wk-if",role:"tablist","aria-label":tr("pg.if.label")},...Object.keys(IF).map(f=>el("button",{type:"button",role:"tab",class:"wk-ifc"+(f===PG.wif?" on":""),
        "aria-selected":String(f===PG.wif),onclick:()=>{PG.wif=f;store.set("wkIssues",f);PG.wsel="";key="";paint()}},tr("pg.if."+f)+" · "+all.filter(IF[f]).length)))};
    const seg=el("div",{class:"hm-seg pg-seg wk-seg",role:"tablist","aria-label":tr("nav.mywork")},...segs.map(([id,l,sh])=>{const n=ok?" · "+rows(id).length:"";
      return el("button",{type:"button",role:"tab",class:"wk-sb"+(id===PG.wseg?" on":""),"aria-selected":String(id===PG.wseg),
        onclick:()=>{PG.wseg=id;PG.wsel="";key="";paint();if(wide())body.querySelector('.wk-sec[data-seg="'+id+'"]')?.scrollIntoView({block:"start",behavior:"smooth"})}},
        el("span",{class:"wk-l"},tr(l)+n),el("span",{class:"wk-s"},tr(sh)+n))}));
    const rf=K.menu({className:"pg-repo",label:tr("pg.repo"),value:PG.wrepo,search:repos.length>8,minWidth:220,
      items:[{id:"",label:tr("pg.allrepos")},...repos.map(r=>({id:r,label:r,icon:ICON.git}))],onChange:v=>{PG.wrepo=v;key="";paint()}});
    rf.el.hidden=!repos.length;
    const selKey=i=>i.repo+"#"+i.number,work=(i)=>{const proj=((SB.proj||HM.proj)?.projects||[]).find(p=>p.repo&&p.repo===i.repo);
      hmFill({cwd:proj?proj.cwd:null,text:tr("hm.workon.text",{repo:i.repo,n:i.number,title:i.title})})};
    const ext=i=>{const a=ghLink(i.url,[el("span",{html:K.icons.external})],"btn-icon btn-sm gh-ext");a.title=tr("wb.opengh");a.setAttribute("aria-label",tr("wb.opengh"));return a};
    const wkRow=(i,id)=>{const sel=PG.wsel===id+":"+selKey(i);
      const r=hmRow({cls:"hm-it wk-row"+(sel?" sel":""),lead:"",title:i.title,onclick:()=>{PG.wsel=sel?"":id+":"+selKey(i);key="";paint()},
        meta:[el("span",{class:"wk-rn",title:i.repo},i.repo.split("/").pop()+" #"+i.number),i.updated?el("span",{},tsAgo(i.updated)):null,
          id==="issues"&&(i.assignees||[]).length?el("span",{class:"wk-as"},i.assignees.map(a=>"@"+a).join(", ")):null].filter(Boolean),
        line:null,actions:[i.draft?el("span",{class:"wk-tag"},tr("hm.draft")):null,
          el("button",{class:"mw-btn",type:"button",onclick:()=>work(i)},tr("hm.workon")),ext(i)].filter(Boolean)});
      const lead=r.querySelector(".hm-lead");lead.classList.add("wk-ic");
      const ck=id==="prs"?(w.checks||{})[i.repo+"#"+i.number]:null,cs=!ck||!(ck.passed+ck.failed+ck.pending)?"":ck.failed?"bad":ck.pending?"run":"ok";
      if(id==="issues")lead.append(el("span",{class:"wk-dot","aria-hidden":"true"}));
      else lead.append(K.stateIcon(cs==="ok"?"done.checks":cs==="bad"?"error.checks":cs==="run"?"working.checks":"rest",{size:24}));
      if(cs)r.querySelector(".hm-rm").append(el("span",{class:"wk-ck "+cs},tr("ch.prc."+cs)));
      if(i.draft)r.querySelector(".hm-rt").after(el("span",{class:"wk-tag wk-tm"},tr("hm.draft")));
      r.append(el("span",{class:"wk-chev",html:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',"aria-hidden":"true"}));return r};
    const secs=!w||w.loading?[pgSkel()]:!w.available?[el("p",{class:"hm-mut"},w.reason==="disabled"?tr("gh.off"):tr("hm.unavail"))]:
      segs.map(([id,l])=>{const it=rows(id);
        return el("section",{class:"wk-sec"+(id===PG.wseg?" cur":""),"data-seg":id},el("h2",{class:"wk-sh"},tr(l)),id==="issues"?ifBar():null,
          it.length?el("div",{class:"wk-list"},...it.map(i=>wkRow(i,id))):el("p",{class:"hm-mut"},tr("hm.none")))});
    const cur=ok?rows(PG.wseg).find(i=>PG.wsel===PG.wseg+":"+selKey(i)):null;
    const acts=cur?el("section",{class:"mw-acts"},el("h2",{class:"wk-sh"},tr(PG.wseg==="issues"?"pg.tapi":"pg.tapacts")),
      el("div",{class:"mw-card"},el("b",{},cur.title),el("small",{},cur.repo.split("/").pop()+" #"+cur.number+(cur.updated?" · "+tsAgo(cur.updated):"")),
        el("div",{class:"mw-ab"},el("button",{class:"mw-btn pri",type:"button",onclick:()=>work(cur)},tr("hm.workon")),
          (a=>{a.classList.add("mw-btn");a.append(" GitHub");return a})(ghLink(cur.url,[el("span",{html:K.icons.external})],"")) ))):null;
    body.replaceChildren(el("div",{class:"wk-head"},el("h1",{},tr("nav.mywork")),el("p",{class:"wk-lead"},tr("pg.worklead"))),
      el("div",{class:"pg-bar wk-bar"},seg,rf.el),...secs,...(acts?[acts]:[]))};
  paint();
  return{tick:async()=>{const n=Date.now();
    if(n-PG.wt>(PG.work&&PG.work.loading?2500:60000)){PG.wt=n;try{PG.work=await api("/api/mywork")}catch{}}
    paint()}}}
/* Pendientes (#419): la bandeja de todo lo que espera al usuario, agrupada por causa: bloqueados (esperan respuesta o permiso),
   decisiones (siguiente paso sugerido), marcados a mano y Más tarde. Filas compactas; teclado: j/k mover, Intro o n ahora, l más tarde, d descartar. */
const PN={paint:null};
function PgPend(body,ent){
  let key="",sel=store.get("pnSel","");
  if(ent&&ent.el)ent.el.classList.add("pg-pending");
  body.classList.add("pg-pn");
  const rows=()=>[...body.querySelectorAll(".pn-row")];
  const act=(r,what)=>{if(!r)return;const it=r._it;
    if(what==="now")openTerm(it.t||it);else if(it.t&&what==="later"&&it.state!=="later")pendSet(it,"later");else if(it.t&&what==="dismiss")pendSet(it,it.manual?null:"off")};
  const focus=r=>{if(!r)return;sel=r.dataset.k;store.set("pnSel",sel);rows().forEach(x=>x.classList.toggle("sel",x===r));r.focus({preventScroll:true});r.scrollIntoView({block:"nearest"})};
  const dismissAll=its=>{const m=Object.assign({},pendMap());for(const it of its){if(it.manual)delete m[it.t.name];else m[it.t.name]={state:"off",text:it.text||"",manual:false}}
    sbSave({pending:m});toast(tr("pn.dismissed",{n:its.length}))};
  const paint=()=>{const d=cache;if(!d)return;
    const att=d.terminals.filter(wants),pend=pendItems(d),seen=pnAges(pend);
    const dec=pend.filter(x=>x.state==="open"&&!x.manual),mk=pend.filter(x=>x.state==="open"&&x.manual),lat=pend.filter(x=>x.state==="later");
    const k=JSON.stringify([att.map(t=>[t.name,trName(t),agentSummary(t).text,t.cwd]),pend.map(x=>[x.t.name,trName(x.t),x.text,x.state,x.t.cwd]),Math.floor(Date.now()/6e4)]);
    if(k===key)return;key=k;
    const age=it=>{const s=seen[pnKey(it)];return s?ago(Math.floor(s/1000)):""};
    const btn=(cls,what,r,label)=>el("button",{class:cls,type:"button","data-pend":what,tabindex:"-1",onclick:e=>{e.stopPropagation();act(r(),what)}},label||tr("pd."+what));
    const row=(o)=>{let r;const ref=()=>r;
      r=hmRow({cls:"pn-row",lead:"",title:o.title,onclick:()=>act(r,"now"),
        meta:[K.chip(base(o.t.cwd||"")||"–",{icon:K.icons.folder,title:short(o.t.cwd||"")}),o.age?el("span",{},o.age):null].filter(Boolean),
        line:o.text?el("span",{class:"hm-line"},o.text):null,
        actions:o.blocked?[btn("hm-reply","now",ref,tr("hm.reply"))]:[btn("hm-reply","now",ref),o.it.state==="later"?null:btn("hm-pb","later",ref),btn("hm-pb","dismiss",ref)].filter(Boolean)});
      r._it=o.it;r.dataset.k=o.k;r.dataset.pendOf=o.t.name;r.querySelector(".hm-lead").append(K.stateIcon(o.blocked?"waiting":"rest",{size:24}));
      if(o.blocked)r.classList.add("blk");
      return r};
    const grp=(id,title,list,o={})=>list.length?el("section",{class:"pn-sec pn-"+id},el("div",{class:"pn-sh"},el("h2",{},title),el("span",{class:"hm-n"},String(list.length)),
      o.all?el("button",{class:"pn-all",type:"button",onclick:()=>dismissAll(o.all)},tr("pn.dismissall")):null),el("div",{class:"pn-list"},...list)):null;
    const its=x=>({t:x.t,it:x,k:"p:"+x.t.name,title:trName(x.t),text:x.text,age:age(x)});
    const secs=[grp("blocked",tr("pn.g.blocked"),att.map(t=>row({t,it:t,k:"b:"+t.name,title:trName(t),text:agentSummary(t).text,blocked:true}))),
      grp("decide",tr("pn.g.decide"),dec.map(x=>row(its(x))),{all:dec}),grp("marked",tr("pn.g.marked"),mk.map(x=>row(its(x)))),
      grp("later",tr("pn.g.later"),lat.map(x=>row(its(x))),{all:lat})].filter(Boolean);
    const had=body.contains(document.activeElement)&&document.activeElement.classList.contains("pn-row");
    body.replaceChildren(el("div",{class:"wk-head"},el("h1",{},tr("nav.pending")),el("p",{class:"wk-lead"},tr("pn.lead"))),
      ...(secs.length?[...secs,dsk?el("p",{class:"pn-keys hm-mut"},tr("pn.keys")):null].filter(Boolean):[el("div",{class:"pn-empty"},K.stateIcon("free.empty",{size:56}),el("p",{class:"hm-mut"},tr("pn.none")))]));
    const rs=rows(),cur=rs.find(x=>x.dataset.k===sel);rs.forEach(x=>x.classList.toggle("sel",x===cur));if(had)focus(cur||rs[0])};
  const onKey=e=>{if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||!body.isConnected||!body.offsetParent)return;
    if(e.target.closest&&e.target.closest("input,textarea,select,[contenteditable],.xterm,.k-sheet,.sp"))return;
    const rs=rows();if(!rs.length)return;const i=rs.findIndex(x=>x.dataset.k===sel),cur=rs[i];
    if(e.key==="j"||e.key==="ArrowDown"){e.preventDefault();focus(rs[Math.min(rs.length-1,i+1)])}
    else if(e.key==="k"||e.key==="ArrowUp"){e.preventDefault();focus(rs[Math.max(0,i<0?0:i-1)])}
    else if(cur&&(e.key==="n"||(e.key==="Enter"&&e.target===document.body))){e.preventDefault();act(cur,"now")}
    else if(cur&&e.key==="l"){e.preventDefault();focus(rs[i+1]||rs[i-1]);act(cur,"later")}
    else if(cur&&e.key==="d"){e.preventDefault();focus(rs[i+1]||rs[i-1]);act(cur,"dismiss")}};
  document.addEventListener("keydown",onKey);
  const mine=()=>{key="";paint()};PN.paint=mine;paint();
  return{tick:()=>paint(),destroy:()=>{document.removeEventListener("keydown",onKey);if(PN.paint===mine)PN.paint=null}}}
/* Repositorios: los repositorios locales (con sus árboles de trabajo) y, con GitHub activo, su dirección y PR abiertos; tarjetas en PC y tableta, filas con inicial en el móvil */
const pgSearchBox=(ph,onInput,onEnter)=>{const inp=el("input",{class:"pg-q",type:"search",placeholder:ph,"aria-label":ph,maxlength:"200",autocomplete:"off",spellcheck:"false",oninput:()=>onInput&&onInput(inp.value),
    onkeydown:e=>{if(onEnter&&e.key==="Enter"&&!e.isComposing){e.preventDefault();onEnter(inp.value.trim())}}});
  return{inp,el:el("label",{class:"rp-sb"},el("span",{class:"rp-si","aria-hidden":"true",html:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>'}),inp)}};
const pgChev='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>';
function PgRepos(body,ent){
  let key="",q="";
  if(ent&&ent.el)ent.el.classList.add("pg-repos");
  body.classList.add("pg-rp");
  const sb=pgSearchBox(tr("rp.filter"),v=>{q=v;key="";paint()});
  const list=el("div",{class:"rp-grid"});
  body.append(el("div",{class:"wk-head"},el("h1",{},tr("nav.repos")),el("p",{class:"wk-lead"},tr("pg.rplead"))),el("div",{class:"pg-bar wk-bar"},sb.el),list);
  const paint=()=>{const d=SB.proj;
    const k=JSON.stringify([q,d,SB.pr&&SB.pr.repos]);if(k===key)return;key=k;
    if(!d){list.replaceChildren(pgSkel(),pgSkel());return}
    const ql=q.trim().toLowerCase(),ps=d.projects.filter(p=>!ql||[p.name,p.cwd,p.repo||"",p.branch||""].join(" ").toLowerCase().includes(ql));
    if(!ps.length){list.replaceChildren(el("p",{class:"hm-mut"},d.projects.length?tr("d.nores"):tr("rp.none")));return}
    list.replaceChildren(...ps.map(p=>{const wts=p.worktrees||[],n=p.repo?pgPrs(p.repo):0;
      const st=p.git?el("span",{class:"rp-st"+(p.dirty?" on":" ok")},p.dirty?bgN(p.dirty,"hm.changes"):tr("hm.clean")):el("span",{class:"rp-st"},tr("hm.nogit"));
      return el("button",{type:"button",class:"rp-card pg-repo-row","data-repo":p.cwd,onclick:()=>pgOpen("repo",p.cwd)},
        el("span",{class:"rp-ini","aria-hidden":"true"},(p.name||"?").charAt(0).toLowerCase()),
        el("span",{class:"rp-main"},el("span",{class:"rp-top"},el("span",{class:"hm-rt rp-nm",title:p.cwd},p.name),st),
          p.branch?el("span",{class:"rp-br"},el("span",{class:"rp-gi",html:ICON.git}),p.branch):null,
          el("span",{class:"rp-ex"},...[wts.length?el("span",{class:"rp-w"},bgN(wts.length,"hm.wt")):null,p.repo?el("span",{class:"rp-slug"},p.repo):null,
            n?el("span",{class:"rp-pr"},tr("rp.prs",{n})):null,el("span",{class:"rp-ago"},ago(p.last))].filter(Boolean))),
        el("span",{class:"wk-chev",html:pgChev,"aria-hidden":"true"}))}))};
  paint();
  return{tick:async()=>{paint()}}}
/* Página de un repositorio: lo local (rama, árboles de trabajo, nuevo chat) y, con GitHub, el mismo resumen del panel (ramas, versiones, hitos, actividad) más la búsqueda de PR e incidencias */
function PgRepo(body,ent,root){
  let key="",gh=null,ght=0,busy=false,rtab="prs";
  if(ent&&ent.el)ent.el.classList.add("pg-repopage");
  body.classList.add("pg-rd");
  const f={kind:"pr",state:"open",q:"",res:null,seq:0};
  const proj=()=>((SB.proj&&SB.proj.projects)||[]).find(p=>p.cwd===root);
  const main=el("div",{class:"pg-main rd-main"}),srch=el("div",{class:"pg-srch"});
  body.append(main);
  async function load(slug){if(busy)return;busy=true;ght=Date.now();
    try{gh={data:await ghFetch("/api/gh/repo",{repo:slug})}}catch(e){gh={err:e.message}}busy=false;paint()}
  async function find(slug){const me=++f.seq;f.res={loading:true};paintRes();
    try{const r=await ghFetch("/api/gh/list",{repo:slug,kind:f.kind,state:f.state,q:f.q});if(me!==f.seq)return;f.res={data:r}}catch(e){if(me!==f.seq)return;f.res={err:e.message}}paintRes()}
  let resBox=el("div",{class:"pg-res"}),slugNow="";
  function paintRes(){const r=f.res;resBox.hidden=!f.q;
    resBox.replaceChildren(!r?el("p",{class:"hm-mut"},tr("rp.searchhint")):r.loading?pgSkel():r.err?el("p",{class:"hm-mut"},r.err):
      r.data.items.length?el("div",{class:"hm-rows pg-rows"},...r.data.items.map(i=>hmRow({cls:"hm-it",lead:f.kind==="issue"?K.icons.info:K.icons.merge,leadCls:i.draft?"draft":f.kind==="issue"?"iss":"ok",title:i.title,onclick:()=>pgOpenItem(slugNow,root,f.kind,i.number),
        actions:[ghLink(i.url,[el("span",{html:K.icons.external})],"btn-icon btn-sm gh-ext")].map(a=>{a.title=tr("wb.opengh");a.setAttribute("aria-label",tr("wb.opengh"));return a}),
        meta:[el("span",{},"#"+i.number),i.state&&i.state!=="OPEN"?K.chip(i.state.toLowerCase()):null,i.draft?K.chip(tr("hm.draft")):null,i.author?el("span",{},i.author):null,i.updated?el("span",{},tsAgo(i.updated)):null].filter(Boolean)}))):el("p",{class:"hm-mut"},tr("hm.none")))}
  function buildSearch(slug){slugNow=slug;
    const kinds=[["pr","rp.t.prs"],["issue","rp.t.issues"]];
    const seg=el("div",{class:"hm-seg",role:"tablist"},...kinds.map(([id,l])=>el("button",{type:"button",role:"tab",class:id===f.kind?"on":"","aria-selected":String(id===f.kind),
      onclick:()=>{f.kind=id;seg.querySelectorAll("button").forEach((b,i)=>{const on=kinds[i][0]===id;b.classList.toggle("on",on);b.setAttribute("aria-selected",String(on))});go()}},tr(l))));
    const sbx=pgSearchBox(tr("gh2.search"),null,v=>{f.q=v;go()}),inp=sbx.inp;
    const sm=K.menu({className:"pg-state",label:tr("gh2.state"),value:f.state,search:false,minWidth:140,items:["open","closed","all"].map(s=>({id:s,label:tr("gh2.st."+s)})),onChange:v=>{f.state=v;go()}});
    const go=()=>find(slug);
    srch.replaceChildren(sbx.el,el("div",{class:"pg-bar rd-sf"},seg,sm.el),resBox);
    go()}
  const sessOf=p=>{const roots=[p.cwd,...(p.worktrees||[]).map(w=>w.cwd)],inR=c=>c&&roots.some(r=>c===r||c.startsWith(r+"/"));
    return[...(cache?cache.terminals:[]).filter(t=>inR(t.cwd)).map(t=>({t:trName(t),live:true,at:null,go:()=>openTerm(t)})),
      ...(cache?cache.sessions:[]).filter(x=>!x.term&&inR(x.cwd)).sort((x,y)=>y.mtime-x.mtime).map(x=>({t:srv(x.title),live:!!x.live,at:x.mtime,go:()=>openAny(x)}))]};
  function paint(){const d=SB.proj,p=proj();
    const w=PG.work;
    const k=JSON.stringify([rtab,d&&d.projects.map(x=>[x.cwd,x.branch,x.dirty,x.repo,(x.worktrees||[]).map(w=>[w.cwd,w.branch,w.last])]),gh,SB.pr&&SB.pr.repos,w,cache&&cache.sessions&&cache.sessions.map(x=>[x.id,x.live,x.mtime])]);if(k===key)return;key=k;
    if(!d){main.replaceChildren(pgSkel(),pgSkel());return}
    if(!p){main.replaceChildren(el("p",{class:"hm-mut"},tr("rp.nf")));return}
    const wts=p.worktrees||[],slug=p.repo||null,out=[];
    const mkGl=c=>{const a=ghLink("https://github.com/"+slug,[el("span",{class:"rd-gx",html:K.icons.external}),el("span",{class:"rd-gt"},tr("rp.opengh"))],c);a.setAttribute("aria-label",tr("rp.opengh"));return a},
      gl=slug?mkGl("k-btn k-gray k-sm rd-gh"):null;
    const chg=p.git?el("span",{class:"hm-chg"+(p.dirty?" on":"")},p.dirty?bgN(p.dirty,"hm.changes"):tr("hm.clean")):el("span",{},tr("hm.nogit"));
    out.push(el("div",{class:"rd-bar"},el("button",{class:"rd-back",type:"button",onclick:()=>pgOpen("repos")},el("span",{class:"rd-bi",html:pgChev.replace('m9 6 6 6-6 6','m15 6-6 6 6 6')}),el("span",{},tr("rd.back"))),slug&&el("span",{class:"rd-ghp"},mkGl("rd-gi2"))));
    out.push(el("div",{class:"pg-h rd-h"},el("div",{class:"rd-t"},el("h1",{},p.name),
      el("p",{class:"pg-meta rd-meta",title:short(p.cwd)},p.branch?el("span",{class:"rd-br"},el("span",{html:ICON.git}),p.branch):null,chg,
        slug&&pgPrs(slug)?el("span",{},tr("rp.prs",{n:pgPrs(slug)})):null)),
      el("div",{class:"pg-acts rd-acts"},el("button",{class:"btn-primary btn-sm rd-new",type:"button",onclick:()=>{hmGo();hmFill({cwd:p.cwd,text:null})}},tr("hm.newhere")),gl)));
    const gha=!!(d.github&&slug);
    if(gha){if(slugNow!==slug)buildSearch(slug);out.push(srch)}
    const mine=gha&&w&&w.available&&!w.loading,lc=slug?slug.toLowerCase():"";
    const prs=mine?(w.prs||[]).filter(i=>(i.repo||"").toLowerCase()===lc):[],iss=mine?(w.issues||[]).filter(i=>(i.repo||"").toLowerCase()===lc):[],ses=sessOf(p);
    const item=(kind,i)=>{const ck=kind==="pr"?(w.checks||{})[i.repo+"#"+i.number]:null,cs=!ck||!(ck.passed+ck.failed+ck.pending)?"":ck.failed?"bad":ck.pending?"run":"ok";
      const r=el("button",{type:"button",class:"rd-row",onclick:()=>{if(dsk)pgOpenItem(slug,root,kind,i.number);else{const u=ghUrl(i.url);if(u)window.open(u,"_blank","noopener,noreferrer")}}},
        el("span",{class:"rd-ic"},kind==="pr"?K.stateIcon(cs==="ok"?"done.checks":cs==="bad"?"error.checks":cs==="run"?"working.checks":"rest",{size:24}):el("span",{class:"wk-dot","aria-hidden":"true"})),
        el("span",{class:"rd-m"},el("b",{},i.title),el("small",{},"#"+i.number+(cs?" · "+tr("ch.prc."+cs):"")+(i.updated?" · "+tsAgo(i.updated):""))),
        el("span",{class:"wk-chev",html:pgChev,"aria-hidden":"true"}));return r};
    const sec=(id,h,n,rows,empty)=>el("section",{class:"rd-sec"+(rtab===id?" cur":""),"data-t":id},el("h2",{class:"wk-sh"},h),
      rows.length?el("div",{class:"wk-list rd-list"},...rows):el("p",{class:"hm-mut"},empty));
    const tabs=[["prs","rd.pr",prs.length],["issues","rd.iss",iss.length],["sess","rd.ses",ses.length]];
    if(gha)out.push(el("div",{class:"hm-seg pg-seg rd-tabs",role:"tablist"},...tabs.map(([id,l,n])=>el("button",{type:"button",role:"tab",class:"wk-sb"+(rtab===id?" on":""),"aria-selected":String(rtab===id),
      onclick:()=>{rtab=id;key="";paint()}},tr(l)+" · "+n))));
    const emp=!d.github?tr("gh.off"):!slug?tr("rp.nogh"):!w||w.loading?"…":tr("hm.none");
    const cols=[];
    if(gha)cols.push(sec("prs",tr("rd.hpr"),prs.length,prs.map(i=>item("pr",i)),emp),sec("issues",tr("rd.hiss"),iss.length,iss.map(i=>item("issue",i)),emp));
    const sesRows=ses.map(x=>el("button",{type:"button",class:"rd-row rd-ses",onclick:x.go},el("span",{class:"rd-ic"},K.stateIcon(x.live?"working":"rest",{size:24})),
      el("span",{class:"rd-m"},el("b",{},x.t)),x.at?el("span",{class:"rd-ago"},ago(x.at)):null));
    out.push(el("div",{class:"rd-cols"},...cols));
    out.push(sec("sess",tr("rd.hses"),ses.length,sesRows,tr("hm.none")));
    const rest=[];
    if(wts.length)rest.push(el("section",{class:"hm-sec"},el("div",{class:"hm-sh"},el("h2",{},tr("hm.worktrees")),el("span",{class:"hm-n"},String(wts.length))),
      el("div",{class:"hm-rows pg-rows"},...wts.map(w=>hmRow({tag:"button",cls:"hm-r",lead:ICON.git,title:w.name,onclick:()=>hmOpenSession(w.session),
        meta:[w.branch?K.chip(w.branch,{icon:ICON.git}):null,w.dirty?el("span",{},bgN(w.dirty,"hm.changes")):null,el("span",{},ago(w.last))].filter(Boolean)})))));
    if(!d.github||!slug)rest.push(el("p",{class:"hm-mut"},!d.github?tr("gh.off"):tr("rp.nogh")));
    else if(!gh)rest.push(pgSkel());
    else if(gh.err)rest.push(el("p",{class:"hm-mut"},gh.err));
    else rest.push(...ghRepoCards(gh.data,(n,b)=>{const u=ghUrl(b&&b.pr_url);if(u)window.open(u,"_blank","noopener,noreferrer")}));
    out.push(el("div",{class:"rd-rest rd-sec"+(rtab==="sess"?" cur":""),"data-t":"sess"},...rest));
    out.push(el("div",{class:"rd-fabw"},el("button",{class:"rd-fab",type:"button",onclick:()=>{hmGo();hmFill({cwd:p.cwd,text:null})}},el("span",{"aria-hidden":"true"},"+"),tr("rd.newin",{repo:p.name}))));
    main.replaceChildren(...out)}
  paint();
  return{tick:async()=>{const p=proj(),n=Date.now();
    if(p&&p.repo&&SB.proj.github&&n-PG.wt>(PG.work&&PG.work.loading?2500:60000)){PG.wt=n;try{PG.work=await api("/api/mywork")}catch{}}
    if(p&&p.repo&&SB.proj.github&&n-ght>60000)await load(p.repo);else paint()},destroy(){f.seq++}}}
/* Búsqueda (Ctrl/Cmd K): paleta sobre sesiones, proyectos, páginas y, con GitHub, tu trabajo */
function sbSearch(){
  const inp=el("input",{class:"sp-in",type:"search",placeholder:tr("sp.ph"),"aria-label":tr("sp.ph"),autocomplete:"off",spellcheck:"false"});
  const list=el("div",{class:"sp-list",role:"listbox","aria-label":tr("search")});
  let rows=[],sel=0,sh=null,cq="",cres=[],cT=0;
  if(SB.proj&&SB.proj.github&&Date.now()-PG.wt>60000){PG.wt=Date.now();api("/api/mywork").then(w=>{PG.work=w;build()}).catch(()=>{})}
  const run=fn=>()=>{sh&&sh.close();setTimeout(fn,30)};
  function build(keep){const q=inp.value.trim().toLowerCase(),hit=(...a)=>!q||a.join(" ").toLowerCase().includes(q),p=sbPrefs();
    const groups=[],cap=a=>a.slice(0,q?8:5);
    groups.push([tr("sp.pages"),[[tr("set.title"),"",K.icons.gear,()=>pgOpen("settings")],[tr("kb.title"),"",window.AdrarSettings.keysIcon,()=>window.AdrarSettings.shortcutsToggle(true)],[tr("d.home"),"",K.icons.home,()=>hmGo()],[tr("nav.pending"),"",K.icons.inbox||IC_WORK,()=>pgOpen("pending")],[tr("nav.mywork"),"",IC_WORK,()=>pgOpen("mywork")],[tr("nav.auto"),"",IC_BOLT,()=>pgOpen("automations")],[tr("st.title"),"",ICON.bag,()=>pgOpen("store")],[tr("nav.repos"),"",IC_REPOS,()=>pgOpen("repos")]].filter(x=>hit(x[0]))]);
    const ss=(cache?cache.sessions:[]).filter(s=>!s.term&&(p.hidden.indexOf(s.id)<0)&&hit(p.names[s.id]||srv(s.title),s.cwd,s.project,s.preview));
    groups.push([tr("sb.sessions"),cap([...(cache?cache.terminals:[]).filter(t=>hit(trName(t),t.cwd,agentLabel(t.agent))).map(t=>[trName(t),base(t.cwd),MARK[t.agent]||MARK.claude,()=>openTerm(t)]),
      ...ss.map(s=>[p.names[s.id]||srv(s.title),s.project||base(s.cwd),MARK[s.agent]||MARK.claude,()=>openAny(s)])])]);
    groups.push([tr("hm.proj"),cap(((SB.proj&&SB.proj.projects)||[]).filter(x=>hit(x.name,x.cwd,x.repo||"")).map(x=>[x.name,x.repo||short(x.cwd),K.icons.folder,()=>pgOpen("repo",x.cwd)]))]);
    const w=PG.work;
    if(w&&w.available&&!w.loading)groups.push(["GitHub",cap(["prs","review","issues"].flatMap(k=>(w[k]||[]).map(i=>[i.title,i.repo+" #"+i.number,k==="issues"?K.icons.info:K.icons.merge,()=>{const u=ghUrl(i.url);if(u)window.open(u,"_blank","noopener,noreferrer")}])).filter(x=>hit(x[0],x[1])))]);
    const shown=new Set(cap(ss).map(s=>s.id)),cs=cache?cache.sessions:[];
    if(q.length>=2&&cq===q)groups.push([tr("sp.content"),cres.filter(r=>!shown.has(r.id)&&p.hidden.indexOf(r.id)<0).slice(0,8).map(r=>{const c=cs.find(x=>x.id===r.id);
      return[p.names[r.id]||srv(r.title),[r.project,r.snip].filter(Boolean).join(" · "),MARK[r.agent]||MARK.claude,()=>c?openAny(c):openSess(r.id),1]})]);
    rows=[];const out=[];
    for(const[h,items]of groups){if(!items.length)continue;out.push(el("div",{class:"sp-h"},h));
      for(const[t,d,ic,fn,two]of items){const i=rows.length;
        const r=el("button",{class:"sp-row"+(two?" sp-c":""),type:"button",role:"option","data-i":String(i),onclick:run(fn),onpointermove:()=>mark(i)},el("span",{class:"d-ic",html:ic,"aria-hidden":"true"}),
          two?el("span",{class:"sp-t"},el("span",{class:"sp-tt"},t),el("span",{class:"sp-s"},d)):el("span",{class:"sp-t"},t),!two&&d?el("span",{class:"sp-d"},d):null);
        rows.push(r);out.push(r)}}
    if(!rows.length)out.push(el("p",{class:"d-none"},tr("sp.none")));
    list.replaceChildren(...out);const k=keep?Math.min(sel,rows.length-1):0;sel=0;mark(Math.max(0,k))}
  function ask(){clearTimeout(cT);const q=inp.value.trim().toLowerCase();
    if(q.length<2){if(cq){cq="";cres=[]}return}
    cT=setTimeout(async()=>{try{const r=await api("/api/search?q="+encodeURIComponent(q));if(!inp.isConnected||inp.value.trim().toLowerCase()!==q)return;cq=q;cres=r.results||[];build(true)}catch{}},250)}
  function mark(i){sel=i;rows.forEach((r,j)=>{r.classList.toggle("on",j===i);r.setAttribute("aria-selected",String(j===i))});if(rows[i])rows[i].scrollIntoView({block:"nearest"})}
  inp.addEventListener("input",()=>{build();ask()});
  inp.addEventListener("keydown",e=>{if(e.isComposing)return;
    if(e.key==="ArrowDown"){e.preventDefault();mark(Math.min(rows.length-1,sel+1))}
    else if(e.key==="ArrowUp"){e.preventDefault();mark(Math.max(0,sel-1))}
    else if(e.key==="Enter"){e.preventDefault();rows[sel]&&rows[sel].click()}});
  sh=K.sheet({title:tr("search"),detents:["medium"],content:el("div",{class:"sp"},inp,list)});
  build();inp.focus();setTimeout(()=>{if(inp.isConnected&&document.activeElement!==inp)inp.focus()},60)}   // foco inmediato: no depende de un temporizador que el navegador puede retrasar

/* ancho de la barra: arrastrar el borde (200–480 px), doble clic lo restablece */
const SB_W=[200,480,260];
function sbWidth(w){w=Math.max(SB_W[0],Math.min(SB_W[1],Math.round(w)));document.documentElement.style.setProperty("--sbw",w+"px");return w}
function sbGrip(){const g=el("div",{class:"d-grip",role:"separator","aria-orientation":"vertical","aria-label":tr("sb.resize"),title:tr("sb.resize")});
  g.addEventListener("pointerdown",e=>{e.preventDefault();g.setPointerCapture(e.pointerId);dskFlag("d-drag",true);
    const mv=ev=>sbWidth(ev.clientX),up=()=>{g.removeEventListener("pointermove",mv);g.removeEventListener("pointerup",up);g.removeEventListener("pointercancel",up);dskFlag("d-drag",false);
      store.set("sbW",sbWidth(parseFloat(getComputedStyle(dskEls.side).width)))};
    g.addEventListener("pointermove",mv);g.addEventListener("pointerup",up);g.addEventListener("pointercancel",up)});
  g.addEventListener("dblclick",()=>{store.set("sbW",SB_W[2]);sbWidth(SB_W[2])});
  sbWidth(store.get("sbW",SB_W[2]));return g}
function dskSync(){const w=dskWant();if(w===dsk)return;dsk=w;dskFlag("dsk",w);
  if(w){if(!dskEls)dskBuild();else{const h=$("#d-empty");if(h&&h._els)hmUse(h._els)}dskFlag("side-off",!store.get("side",true));dskFlag("ctx-on",ctxOn());
    dskEls.tgC.setAttribute("aria-pressed",String(ctxOn()));if(tab!=="home")showTab("home");dskPaint();after()}
  else{ctxSync();phoneHome();after()}}
document.addEventListener("keydown",e=>{if(!dsk||e.defaultPrevented||e.isComposing)return;
  const mod=e.ctrlKey||e.metaKey,k=e.code;
  if(e.altKey&&!mod&&!e.shiftKey&&k==="KeyN"){e.preventDefault();document.activeElement?.blur?.();openLaunch()}
  else if(e.altKey&&!mod&&!e.shiftKey&&k==="KeyH"){e.preventDefault();document.activeElement?.blur?.();hmGo()}
  else if(e.altKey&&!mod&&!e.shiftKey&&k==="KeyP"){e.preventDefault();document.activeElement?.blur?.();pgOpen("pending")}
  else if(e.altKey&&!mod&&!e.shiftKey&&k==="KeyM"){e.preventDefault();document.activeElement?.blur?.();pgOpen("mywork")}
  else if(e.altKey&&!mod&&!e.shiftKey&&k==="KeyA"){e.preventDefault();document.activeElement?.blur?.();pgOpen("automations")}
  else if(e.altKey&&!mod&&!e.shiftKey&&k==="KeyR"){e.preventDefault();document.activeElement?.blur?.();pgOpen("repos")}
  else if(mod&&!e.altKey&&!e.shiftKey&&k==="KeyK"){e.preventDefault();if(!document.querySelector(".sp"))sbSearch()}
  else if(mod&&!e.altKey&&!e.shiftKey&&k==="Comma"){e.preventDefault();document.activeElement?.blur?.();pgOpen("settings")}
  else if(mod&&!e.altKey&&!e.shiftKey&&k==="Slash"){e.preventDefault();window.AdrarSettings.shortcutsToggle()}
  else if(!mod&&!e.altKey&&e.key==="?"&&!e.target.closest?.("input,textarea,select,[contenteditable],[contenteditable=''],.xterm,.k-sheet")){e.preventDefault();window.AdrarSettings.shortcutsToggle()}
  else if(mod&&!e.altKey&&!e.shiftKey&&k==="KeyB"){e.preventDefault();dskToggleSide()}
  else if(mod&&!e.altKey&&!e.shiftKey&&k==="Period"){e.preventDefault();dskToggleCtx()}});
DSK_MQ.addEventListener("change",dskSync);K.onDevice&&K.onDevice(dskSync);

/* ---------- Top bar (design boards): the symbol breathes while anything works, wordmark, section tabs, settings, live counters ----------
   Same bar on every screen size. On phones it sits above the root screens (hidden inside a chat) and the tabs scroll sideways. */
const TB={els:null};
const TB_TABS=[["agents","tab.agents"],["pending","nav.pending"],["mywork","nav.mywork"],["repos","nav.repos"],["hist","tab.history"],["automations","nav.auto"]];
function topGo(id){
  if(id==="agents"){if(dsk)hmGo();else{if(tab!=="home")showTab("home");popToRoot("home")}}
  else if(id==="hist"){if(tab!=="hist")showTab("hist");else popToRoot("hist")}
  else pgOpen(id==="automations"?"automations":id)}
function topBuild(){
  const logo=K.stateIcon("rest",{size:26});logo.classList.add("tb-logo");logo.removeAttribute("role");logo.setAttribute("aria-hidden","true");
  const keys={agents:"Alt+H",pending:"Alt+P",mywork:"Alt+M",repos:"Alt+R",automations:"Alt+A"};
  const nav=el("nav",{class:"tb-tabs","aria-label":tr("tb.sections")},...TB_TABS.map(([id,k])=>el("button",{class:"tb-tab",type:"button","data-tb":id,title:keys[id]?tr(k)+" ("+keys[id]+")":null,onclick:()=>topGo(id)},tr(k),id==="pending"?el("span",{class:"tb-n",hidden:true}):null)));
  const gear=el("button",{class:"tb-gear",type:"button","aria-label":tr("set.title"),title:tr("set.title")+" ("+(isMac?"⌘,":"Ctrl+,")+")",html:K.icons.gear,onclick:()=>pgOpen("settings")});
  const cw=el("span",{class:"tb-c",hidden:true},K.stateIcon("working",{size:14}),el("span",{})),ca=el("button",{class:"tb-c tb-ca",type:"button",hidden:true,onclick:()=>pgOpen("pending")},K.stateIcon("waiting",{size:14}),el("span",{}));
  const cs=el("span",{class:"tb-cs",role:"status"},cw,ca);
  const shop=el("button",{class:"tb-gear",type:"button","aria-label":tr("st.title"),title:tr("st.title"),html:ICON.bag,onclick:()=>pgOpen("store")});
  const top=el("header",{id:"top",class:"tb"},el("div",{class:"tb-in"},el("div",{class:"tb-brand"},logo,el("span",{class:"tb-word"},APP)),nav,el("div",{class:"tb-r"},cs,shop,gear)));
  document.body.prepend(top);TB.els={top,logo,nav,gear,shop,cw,ca,cs};
  if(window.ResizeObserver)new ResizeObserver(()=>document.documentElement.style.setProperty("--tb-h",(top.hidden?0:top.offsetHeight)+"px")).observe(top);
  topMark();topPaint()}
function topPaint(){const E=TB.els;if(!E||!cache)return;const ts=cache.terminals;
  const w=ts.filter(t=>!wants(t)&&(t.working||bgRun(t.bg)>0)).length,a=ts.filter(wants).length;
  E.logo.setState(w?"working":"rest");
  E.cw.hidden=!w;E.ca.hidden=!a;E.cs.hidden=!w&&!a;
  if(w)E.cw.lastChild.textContent=tr("c.working",{n:w});
  if(a)E.ca.lastChild.textContent=tr("tb.waiting",{n:a});
  const n=pnCount(cache),b=E.nav.querySelector(".tb-n");
  if(b){b.hidden=!n;b.textContent=n>99?"99+":String(n);b.classList.toggle("urg",!!a);b.parentNode.setAttribute("aria-label",tr("nav.pending")+(n?" · "+tr("pn.count",{n}):""))}}
function topMark(){const E=TB.els;if(!E)return;const c=topOf(tab);
  const id=c&&c.kind==="page"?(c.page==="mywork"||c.page==="pending"||c.page==="automations"?c.page:c.page==="settings"||c.page==="store"?"":"repos"):tab==="hist"?"hist":"agents";
  E.nav.querySelectorAll(".tb-tab").forEach(b=>{const on=b.dataset.tb===id;b.classList.toggle("on",on);if(on)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")});
  const gs=!!c&&c.kind==="page"&&c.page==="settings";E.gear.classList.toggle("on",gs);if(gs)E.gear.setAttribute("aria-current","page");else E.gear.removeAttribute("aria-current");
  const ss=!!c&&c.kind==="page"&&c.page==="store";E.shop.classList.toggle("on",ss);if(ss)E.shop.setAttribute("aria-current","page");else E.shop.removeAttribute("aria-current");
  const R=document.documentElement,show=dsk||((!T[tab].views.length||(!!c&&c.kind==="page"&&["mywork","pending","repos","automations","store","settings"].includes(c.page)&&T[tab].views.length===1))&&!R.classList.contains("kb"));
  R.classList.toggle("in-chat",dsk&&!!c&&(c.kind==="term"||c.kind==="sess"));
  E.top.hidden=!show;R.classList.toggle("tb-on",show&&!dsk);R.style.setProperty("--tb-h",(show?E.top.offsetHeight:0)+"px");
  const on=E.nav.querySelector(".on");if(on&&!dsk)on.scrollIntoView({inline:"nearest",block:"nearest"})}

/* ---------- arranque ---------- */
$("#home-body").append(skelRows(3));$("#hist-body").append(skelRows(4));
let start={tab:"home",v:[]};
const bootSess=sidHash(location.hash);
if(bootSess)start={tab:"home",v:[{t:"sess",id:bootSess}]};
try{if(location.hash&&!bootSess){const s=JSON.parse(decodeURIComponent(location.hash.slice(1)));
  if(s.tab)start=s;else if(s.t==="hist")start={tab:"hist",v:[]};else if(s.t==="term"||s.t==="sess")start={tab:"home",v:[s]}}}catch{}
document.documentElement.classList.add("boot");
topBuild();
dskSync();
if(!dsk)phoneHome();
if(start.tab==="hist"&&!dsk)showTab("hist");
for(const s of (start.v||[]).slice(0,4)){if(s.t==="term"&&s.name)openTerm({name:s.name,agent:s.agent});else if(s.t==="sess"&&s.id)openSess(s.id);else if(s.t==="page"&&dsk&&/^(mywork|pending|automations|store|repos|repo|settings)$/.test(s.page||""))pgOpen(s.page,typeof s.repo==="string"?s.repo:null)}
after();
requestAnimationFrame(()=>requestAnimationFrame(()=>document.documentElement.classList.remove("boot")));
welcomeInit();

/* Hook for the session panel ("Open repository"): the local repository page when the repo is a known project, else GitHub */
window.Adrar.openRepository=slug=>{
  const p=((SB.proj&&SB.proj.projects)||[]).find(x=>x.repo===slug);
  if(p){pgOpen("repo",p.cwd);return true}
  if(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(slug||"")))window.open("https://github.com/"+slug,"_blank","noopener");
  return false};
