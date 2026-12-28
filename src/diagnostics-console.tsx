import i18n from "./lib/i18n";
import {formatDateTime} from "./lib/date-time";
import {useEffect,useState,type FormEvent} from "react";
import {useTranslation} from "react-i18next";
import {api} from "./lib/api";
import {Button} from "./components/ui/button";
import {Input} from "./components/ui/input";

type Diagnostic={id:string;type:string;resource_id:string;kind:string;status:string;reason:string;attempts?:number;occurred_at:string};
type Page={items:Diagnostic[];next_cursor:string};
const statuses=["queued","held","processing","accepted","failed","unknown","discarded","suppressed","web_version_disabled","unobserved","delivered","hard_bounce","soft_bounce","complaint","rejected","pending"];
export function DiagnosticsConsole({base}:{base:string}) {
 const {i18n}=useTranslation();const es=i18n.language.startsWith("es");
 const t=(a:string,b:string)=>es?a:b;
 const [query,setQuery]=useState(""),[items,setItems]=useState<Diagnostic[]>([]),[cursor,setCursor]=useState("");
 const [loading,setLoading]=useState(false),[error,setError]=useState(false);
 useEffect(()=>{
  let live=true;setLoading(true);setError(false);
  api<Page>(base+"/diagnostics?"+query).then(p=>{if(live){setItems(p.items);setCursor(p.next_cursor)}})
   .catch(()=>{if(live){setError(true);setItems([]);setCursor("")}}).finally(()=>{if(live)setLoading(false)});
  return()=>{live=false};
 },[base,query]);
 function filter(e:FormEvent<HTMLFormElement>) {
  e.preventDefault();const f=new FormData(e.currentTarget),q=new URLSearchParams({limit:"50"});
  for(const key of ["type","status","resource_id"]) {const v=String(f.get(key)||"");if(v)q.set(key,v)}
  for(const key of ["since","until"]) {const v=String(f.get(key)||"");if(v){const date=new Date(v);if(!Number.isNaN(date.getTime()))q.set(key,date.toISOString())}}
  setQuery(q.toString());
 }
 async function more() {
  setLoading(true);setError(false);
  try {const q=new URLSearchParams(query);q.set("cursor",cursor);
   const p=await api<Page>(base+"/diagnostics?"+q);setItems(v=>[...v,...p.items]);setCursor(p.next_cursor);
  }catch{setError(true)}finally{setLoading(false)}
 }
 return <section className="workspace-section">
  <h2>{t("Diagnóstico unificado","Unified diagnostics")}</h2>
  <form className="workspace-form" onSubmit={filter}>
   <label>{t("Tipo","Type")}<select name="type"><option value="all">{t("Todos los permitidos","All permitted")}</option><option value="messages">{t("Mensajes","Messages")}</option><option value="incoming">{t("Eventos entrantes","Incoming events")}</option><option value="outgoing">{t("Webhooks salientes","Outgoing webhooks")}</option></select></label>
   <label>{t("Estado","Status")}<select name="status"><option value="">{t("Todos","All")}</option>{statuses.map(s=><option key={s}>{s}</option>)}</select></label>
   <label>Resource UUID<Input name="resource_id" placeholder="UUID"/></label>
   <label>{t("Desde","Since")}<Input type="datetime-local" name="since"/></label>
   <label>{t("Hasta","Until")}<Input type="datetime-local" name="until"/></label>
   <Button disabled={loading}>{t("Filtrar","Filter")}</Button>
  </form>
  {loading&&<p role="status">{t("Cargando…","Loading…")}</p>}
  {error&&<p role="alert">{t("No se pudo cargar el diagnóstico. Comprueba los permisos y filtros.","Could not load diagnostics. Check permissions and filters.")}</p>}
  {!loading&&!error&&!items.length&&<p>{t("Sin resultados","No results")}</p>}
  <ul>{items.map(d=><li key={d.type+":"+d.id}><time dateTime={d.occurred_at}>{formatDateTime(d.occurred_at,i18n.language)}</time> · {d.type} · {d.kind} · {d.status} · {d.reason} · {d.resource_id}{d.attempts!==undefined&&" · "+t("Intentos","Attempts")+": "+d.attempts}</li>)}</ul>
  {cursor&&<Button type="button" variant="outline" disabled={loading} onClick={()=>void more()}>{t("Cargar más","Load more")}</Button>}
 </section>;
}
