import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, csrf } from "./lib/api";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { ContactEventTimeline } from "./segment-console";

type Contact = { id: string; email: string; profile: { first_name?: string; last_name?: string; external_id?: string; language?: string; timezone?: string; custom?: Record<string, string | number | boolean> }; created_at: string };
type List = { id: string; name: string; public: boolean };
type Subscription = { list_id: string; status: string };
type Event = { kind: string; source: string; created_at: string; list_id?: string };
type ImportReport = { total: number; valid: number; imported: number; duplicates: number; errors: { row: number; error: string }[] };
const importWords = {
 es: { validate:"Validar CSV", execute:"Confirmar importación", total:"Filas", valid:"Válidas", duplicates:"Duplicadas", imported:"Procesadas", progress:"Progreso", row:"Fila", errors:"Errores", fresh:"Nueva importación intencionada" },
 en: { validate:"Validate CSV", execute:"Confirm import", total:"Rows", valid:"Valid", duplicates:"Duplicates", imported:"Processed", progress:"Progress", row:"Row", errors:"Errors", fresh:"Intentional new import" }
};
const words = {
 es: { edit:"Editar", importCSV:"Importar CSV", exportCSV:"Exportar CSV", contacts:"Contactos", lists:"Listas", email:"Correo", name:"Nombre", surname:"Apellidos", add:"Añadir", save:"Guardar", remove:"Eliminar", confirm:"¿Confirmar eliminación?", public:"Lista pública", select:"Seleccionar", source:"Origen del consentimiento", subscribe:"Suscribir", unsubscribe:"Dar de baja", timeline:"Actividad", more:"Cargar más", empty:"Sin resultados", error:"No se pudo completar la operación. Comprueba los permisos y datos.", preferences:"Preferencias de correo", open:"Abrir preferencias", all:"Baja global", confirmEmail:"Confirmar suscripción", done:"Operación completada", request:"Solicitar enlace", consent:"Confirmo que existe consentimiento válido", loading:"Cargando…" },
 en: { edit:"Edit", importCSV:"Import CSV", exportCSV:"Export CSV", contacts:"Contacts", lists:"Lists", email:"Email", name:"First name", surname:"Last name", add:"Add", save:"Save", remove:"Delete", confirm:"Confirm deletion?", public:"Public list", select:"Select", source:"Consent source", subscribe:"Subscribe", unsubscribe:"Unsubscribe", timeline:"Activity", more:"Load more", empty:"No results", error:"Operation failed. Check permissions and data.", preferences:"Email preferences", open:"Open preferences", all:"Unsubscribe from all", confirmEmail:"Confirm subscription", done:"Operation completed", request:"Request link", consent:"I confirm valid consent exists", loading:"Loading…" }
};
function useWords() { const { i18n } = useTranslation(); return i18n.language.startsWith("es") ? words.es : words.en; }
export function ContactsConsole({ base }: { base: string }) {
 const t=useWords();
 const [items,setItems]=useState<Contact[]>([]), [lists,setLists]=useState<List[]>([]);
 const [cursor,setCursor]=useState(""), [selected,setSelected]=useState<Contact|null>(null);
 const [subs,setSubs]=useState<Subscription[]>([]), [events,setEvents]=useState<Event[]>([]), [timelineCursor,setTimelineCursor]=useState("");
 const [timelineBusy,setTimelineBusy]=useState(false);
 const selectedTimeline=useRef("");
 const [revision,setRevision]=useState(0), [error,setError]=useState(false), [loading,setLoading]=useState(true);
 const [search,setSearch]=useState("");
 const [editingList,setEditingList]=useState<List|null>(null);
 const [csvFile,setCsvFile]=useState<File|null>(null), [report,setReport]=useState<ImportReport|null>(null);
 const [importKey,setImportKey]=useState("");
 const [importBusy,setImportBusy]=useState(false), [progress,setProgress]=useState<[number,number]|null>(null);
 const it=importWords[t===words.es?"es":"en"];
 async function importCSV(validate:boolean) {
  if(!csvFile||csvFile.size>1<<20)return;
  setError(false);setImportBusy(true);setProgress(null);
  try {
   const res=await fetch(base+"/contacts/import?"+(validate?"validate_only=true":"progress=true"),{method:"POST",credentials:"same-origin",
    headers:{"Content-Type":"text/csv","X-CSRF-Token":csrf(),...(!validate&&importKey?{"Idempotency-Key":importKey}:{})},body:csvFile});
   if(!res.ok)throw Error();
   if(validate){setReport(await res.json() as ImportReport);return}
   if(!res.body)throw Error();
   const reader=res.body.getReader(), decoder=new TextDecoder();let pending="", complete=false;
   while(true){
    const chunk=await reader.read();pending+=decoder.decode(chunk.value,{stream:!chunk.done});
    let newline:number;
    while((newline=pending.indexOf("\n"))>=0){
     const line=pending.slice(0,newline);pending=pending.slice(newline+1);
     if(!line)continue;
     const event=JSON.parse(line) as {type:string;processed:number;total:number;report:ImportReport};
     if(event.type==="progress")setProgress([event.processed,event.total]);
     else if(event.type==="result"){setReport(event.report);complete=true}
    }
    if(chunk.done)break;
   }
   if(!complete)throw Error();
   setRevision(x=>x+1);setCsvFile(null);
  }catch{setError(true)}finally{setImportBusy(false)}
 }
 function editContact(e:FormEvent<HTMLFormElement>) {
  e.preventDefault();if(!selected)return;const f=new FormData(e.currentTarget);
  void run(async()=>{let custom:unknown;try{custom=JSON.parse(String(f.get("custom")||"{}"))}catch{throw Error()}
   await api(base+"/contacts","POST",{email:selected.email,profile:{first_name:f.get("first_name"),
    last_name:f.get("last_name"),external_id:f.get("external_id"),language:f.get("language"),timezone:f.get("timezone"),custom}});});
 }
 function editList(e:FormEvent<HTMLFormElement>) {
  e.preventDefault();if(!editingList)return;const f=new FormData(e.currentTarget);const id=editingList.id;
  void run(async()=>{await api(base+"/lists/"+id,"PUT",{name:f.get("name"),public:f.get("public")==="on"});setEditingList(null)});
 }
 useEffect(()=>{ let live=true; selectedTimeline.current="";setLoading(true); setError(false); setSelected(null);
  Promise.all([api<{items:Contact[];next_cursor:string}>(base+"/contacts?search="+encodeURIComponent(search)),api<List[]>(base+"/lists")])
   .then(([c,l])=>{if(live){setItems(c.items);setCursor(c.next_cursor);setLists(l)}})
   .catch(()=>{if(live)setError(true)}).finally(()=>{if(live)setLoading(false)});
  return ()=>{live=false};
 },[base,revision,search]);
 async function run(fn:()=>Promise<unknown>) {setError(false);try {await fn();setRevision(x=>x+1)}catch{setError(true)}}
 async function select(c:Contact) {selectedTimeline.current=c.id;setError(false);try {
  const [s,e]=await Promise.all([api<Subscription[]>(base+"/contacts/"+c.id+"/subscriptions"),timelinePage(c.id)]);
  if(selectedTimeline.current!==c.id)return;
  setSelected(c);setSubs(s);setEvents(e.items);setTimelineCursor(e.cursor);
 }catch{setError(true)}}
 async function timelinePage(id:string,cursor="") {
  const q=new URLSearchParams({limit:"100"});if(cursor)q.set("cursor",cursor);
  const r=await fetch(base+"/contacts/"+id+"/timeline?"+q,{credentials:"same-origin",redirect:"error"});
  if(!r.ok)throw Error();
  return {items:await r.json() as Event[],cursor:r.headers.get("X-Flenoq-Timeline-Next-Cursor")||""};
 }
 async function moreTimeline(){
  if(!selected||!timelineCursor||timelineBusy)return;
  setTimelineBusy(true);setError(false);
  try {const page=await timelinePage(selected.id,timelineCursor);if(selectedTimeline.current===selected.id){setEvents(v=>[...v,...page.items]);setTimelineCursor(page.cursor)}}
  catch{setError(true)}finally{setTimelineBusy(false)}
 }
 async function more(){try {const page=await api<{items:Contact[];next_cursor:string}>(base+"/contacts?cursor="+encodeURIComponent(cursor)+"&search="+encodeURIComponent(search));setItems(v=>[...v,...page.items]);setCursor(page.next_cursor)}catch{setError(true)}}
 function create(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);void run(()=>api(base+"/contacts","POST",{email:f.get("email"),profile:{first_name:f.get("first_name"),last_name:f.get("last_name")}}))}
 function listCreate(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);void run(()=>api(base+"/lists","POST",{name:f.get("name"),public:f.get("public")==="on"}))}
 function subscription(e:FormEvent<HTMLFormElement>,status:string){e.preventDefault();if(!selected)return;const f=new FormData(e.currentTarget);void run(()=>api(base+"/contacts/"+selected.id+"/subscriptions/"+f.get("list"),"PUT",{status,source:f.get("source")}))}
 return <div className="workspace-stack">
  <h1>{t.contacts}</h1>{error&&<p role="alert" className="error">{t.error}</p>}
  <section className="workspace-section"><form className="workspace-form" onSubmit={create}>
   <label>{t.email}<Input name="email" type="email" required /></label><label>{t.name}<Input name="first_name" /></label>
   <label>{t.surname}<Input name="last_name" /></label><Button>{t.add}</Button></form></section>
  <section className="workspace-section"><div className="workspace-form">
   <label>{t.importCSV}<Input type="file" name="csv" accept=".csv,text/csv" disabled={importBusy} onChange={e=>{const f=e.target.files?.[0]??null;setCsvFile(f);setReport(null);setProgress(null);setImportKey("");if(f&&f.size>1<<20)setError(true)}} /></label>
   <label><input type="checkbox" checked={!!importKey} disabled={importBusy} onChange={e=>setImportKey(e.target.checked?crypto.randomUUID():"")} /> {it.fresh}</label>
   <Button type="button" disabled={!csvFile||csvFile.size>1<<20||importBusy} onClick={()=>void importCSV(true)}>{it.validate}</Button>
   {report&&csvFile&&report.valid>0&&<Button type="button" disabled={importBusy} onClick={()=>void importCSV(false)}>{it.execute}</Button>}
   <a href={base+"/contacts/export"}>{t.exportCSV}</a></div>
   {progress&&<p role="status">{it.progress}: {progress[0]}/{progress[1]}</p>}
   {report&&<div aria-live="polite"><p>{it.total}: {report.total} · {it.valid}: {report.valid} · {it.duplicates}: {report.duplicates} · {it.imported}: {report.imported}</p>
    {report.errors.length>0&&<details><summary>{it.errors}: {report.errors.length}</summary><ul>{report.errors.map(issue=><li key={issue.row}>{it.row} {issue.row}: {issue.error}</li>)}</ul></details>}</div>}
  </section>
  <section className="workspace-section"><Input aria-label={t.contacts} placeholder={t.email} value={search} onChange={e=>setSearch(e.target.value)} />
   {loading?<p>{t.loading}</p>:items.length===0?<p>{t.empty}</p>:items.map(c=><div key={c.id} className="flex items-center gap-3"><Button variant="outline" onClick={()=>void select(c)}>{c.email}</Button>
   <Button variant="ghost" onClick={()=>{if(window.confirm(t.confirm))void run(()=>api(base+"/contacts/"+c.id,"DELETE"))}}>{t.remove}</Button></div>)}
   {cursor&&<Button variant="outline" onClick={()=>void more()}>{t.more}</Button>}</section>
  {selected&&<section className="workspace-section"><h2>{selected.email}</h2>
   <form className="workspace-form" onSubmit={editContact}>
    {(["first_name","last_name","external_id","language","timezone"] as const).map(k=><label key={k}>{k}<Input name={k} defaultValue={selected.profile[k]||""}/></label>)}
    <label>JSON<Input name="custom" defaultValue={JSON.stringify(selected.profile.custom||{})}/></label>
    <Button>{t.save}</Button>
   </form>
   <form className="workspace-form" onSubmit={e=>subscription(e,(e.nativeEvent as SubmitEvent).submitter?.getAttribute("value")||"subscribed")}>
    <label>{t.lists}<select name="list" required>{lists.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
    <label>{t.source}<Input name="source" required /></label>
    <Button value="subscribed" name="action" onClick={e=>{if(!window.confirm(t.consent))e.preventDefault()}}>{t.subscribe}</Button>
    <Button value="unsubscribed" name="action" variant="outline">{t.unsubscribe}</Button></form>
   {subs.map(s=><p key={s.list_id}>{lists.find(l=>l.id===s.list_id)?.name} · {s.status}</p>)}
   <ContactEventTimeline activity={events} lists={lists} truncated={false} />
   {timelineCursor&&<Button type="button" variant="outline" disabled={timelineBusy} onClick={()=>void moreTimeline()}>{t.more}</Button>}
  </section>}
  <section className="workspace-section"><h2>{t.lists}</h2>
   {editingList&&<form className="workspace-form" onSubmit={editList} key={editingList.id}>
    <label>{t.name}<Input name="name" defaultValue={editingList.name} required /></label>
    <label><input name="public" type="checkbox" defaultChecked={editingList.public}/> {t.public}</label>
    <Button>{t.save}</Button><Button type="button" variant="outline" onClick={()=>setEditingList(null)}>×</Button></form>}
   <form className="workspace-form" onSubmit={listCreate}>
   <label>{t.name}<Input name="name" required /></label><label><input name="public" type="checkbox" /> {t.public}</label><Button>{t.add}</Button></form>
   {lists.map(l=><div key={l.id} className="flex items-center gap-3"><span>{l.name}{l.public?" · "+t.public:""}</span><Button variant="outline" onClick={()=>setEditingList(l)}>{t.edit}</Button><Button variant="ghost" onClick={()=>{if(window.confirm(t.confirm))void run(()=>api(base+"/lists/"+l.id,"DELETE"))}}>{t.remove}</Button></div>)}
  </section>
 </div>;
}
async function publicCall<T>(ws:string, path:string, body?:unknown):Promise<T> {
 const r=await fetch("/v1/public/workspaces/"+encodeURIComponent(ws)+path,{method:body===undefined?"GET":"POST",
  headers:body===undefined?{}:{"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),credentials:"omit",redirect:"error",cache:"no-store"});
 if(!r.ok)throw Error("request failed");
 if(r.status===204||r.status===202)return undefined as T;
 return r.json() as Promise<T>;
}
export function PublicPreferences() {
 const {i18n}=useTranslation();
 const es=i18n.language.startsWith("es");
 const [tracking,setTracking]=useState(false);
 const t=useWords();
 const [initial]=useState(()=>new URLSearchParams(location.hash.slice(1)));
 const [ws]=useState(()=>initial.get("workspace")||new URLSearchParams(location.search).get("workspace")||"");
 const [token,setToken]=useState(initial.get("token")||"");
 const [lists,setLists]=useState<List[]>([]), [statuses,setStatuses]=useState<Record<string,string>>({});
 const [error,setError]=useState(false),[done,setDone]=useState(false),[busy,setBusy]=useState(false);
 const signup=location.pathname==="/subscribe";
 const [mode,setMode]=useState<"unknown"|"confirm"|"preferences">("unknown");
 useEffect(()=>{history.replaceState(null,"",location.pathname+(signup?"?workspace="+encodeURIComponent(ws):""));
  if(signup&&ws)void publicCall<List[]>(ws,"/lists").then(setLists).catch(()=>setError(true));
 },[signup,ws]);
 async function run(fn:()=>Promise<void>){setError(false);setDone(false);setBusy(true);try{await fn()}catch{setError(true)}finally{setBusy(false)}}
 function request(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);void run(async()=>{
  await publicCall(ws,signup?"/subscribe":"/preferences/request",{email:f.get("email"),...(signup?{list_id:f.get("list_id")}:{})});setDone(true);
 })}
 function confirm(){void run(async()=>{await publicCall(ws,"/confirm",{token});setToken("");setDone(true)})}
 function preferences(action:string,list_id?:string){void run(async()=>{
  const data=await publicCall<{lists:(List&{status:string})[];token:string;tracking_allowed:boolean}>(ws,"/preferences",{token,action,...(list_id?{list_id}:{})});
  setToken(data.token);setTracking(data.tracking_allowed);setLists(data.lists);setStatuses(Object.fromEntries(data.lists.map(l=>[l.id,l.status])));setMode("preferences");setDone(action!=="view");
 })}
 return <main className="auth-layout"><section className="auth-card"><h1>{signup?t.subscribe:t.preferences}</h1>
  {error&&<p role="alert">{t.error}</p>}{done&&<p role="status">{t.done}</p>}
  {!ws&&<p role="alert">{t.error}</p>}
  {ws&&(!token||signup)&&<form className="workspace-form" onSubmit={request}>
   <label>{t.email}<Input name="email" type="email" required /></label>
   {signup&&<label>{t.lists}<select name="list_id" required>{lists.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
   <Button disabled={busy}>{t.request}</Button></form>}
  {ws&&token&&mode==="unknown"&&<div className="flex gap-2"><Button disabled={busy} onClick={confirm}>{t.confirmEmail}</Button>
   <Button disabled={busy} variant="outline" onClick={()=>preferences("view")}>{t.open}</Button></div>}
  {mode==="preferences"&&<div className="workspace-stack">{lists.map(l=><p key={l.id}>{l.name} · {statuses[l.id]}
   {statuses[l.id]==="unsubscribed"&&l.public&&<Button disabled={busy} variant="outline" onClick={()=>preferences("subscribe",l.id)}>{t.subscribe}</Button>}
   {statuses[l.id]==="subscribed"&&<Button disabled={busy} variant="outline" onClick={()=>preferences("unsubscribe",l.id)}>{t.unsubscribe}</Button>}</p>)}
   <Button disabled={busy} onClick={()=>preferences("unsubscribe_all")}>{t.all}</Button>
   <p>{es?"Tracking de aperturas y clics":"Open and click tracking"} · {tracking?(es?"Permitido":"Allowed"):(es?"Denegado":"Denied")}</p>
   <Button disabled={busy} variant="outline" onClick={()=>preferences(tracking?"tracking_off":"tracking_on")}>
   {tracking?(es?"Desactivar tracking":"Disable tracking"):(es?"Permitir tracking":"Allow tracking")}</Button></div>}
 </section></main>;
}
