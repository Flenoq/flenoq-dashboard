import {useEffect,useState,type FormEvent} from "react";
import {useTranslation} from "react-i18next";
import {api} from "./lib/api";
import {formatDateTime} from "./lib/date-time";
import {Button} from "./components/ui/button";
import {Input} from "./components/ui/input";
import {AutomationBuilder} from "./automation-builder";

type Flow={id:string;state:string;version:number;definition:{name:string}};
type Run={id:string;contact_id:string;node:string;state:string;version:number;attempts:number;created_at:string};
export function AutomationsConsole({base}:{base:string}){
 const {i18n}=useTranslation();const es=i18n.language.startsWith("es");
 const t=(a:string,b:string)=>es?a:b;
 const [items,setItems]=useState<Flow[]>([]),[cursor,setCursor]=useState(""),[revision,setRevision]=useState(0);
 const [edit,setEdit]=useState<string|null>(null),[selected,setSelected]=useState("");
 const [runs,setRuns]=useState<Run[]>([]),[detail,setDetail]=useState("");
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(false),[notice,setNotice]=useState("");
 const path=base+"/automations";
 useEffect(()=>{let live=true;setLoading(true);
  api<{items:Flow[];next_cursor:string}>(path).then(p=>{if(live){setItems(p.items||[]);setCursor(p.next_cursor)}})
   .catch(()=>{if(live)setError(true)}).finally(()=>{if(live)setLoading(false)});return()=>{live=false};
 },[path,revision]);
 async function run(fn:()=>Promise<void>){setBusy(true);setError(false);setNotice("");
  try{await fn()}catch{setError(true)}finally{setBusy(false)}
 }
 function state(flow:Flow){const op=flow.state==="active"?"pause":"resume";
  if(op==="resume"&&!window.confirm(t("¿Activar este flujo?","Activate this flow?")))return;
  void run(async()=>{await api(path+"/"+flow.id+"/"+op,"POST");setRevision(v=>v+1)});
 }
 function loadRuns(id:string){void run(async()=>{const r=await api<Run[]>(path+"/"+id+"/runs");setRuns(r||[]);setSelected(id);setDetail("")})}
 function runDetail(id:string,cancel=false){
  if(cancel&&!window.confirm(t("¿Cancelar esta ejecución?","Cancel this run?")))return;
  void run(async()=>{const p=path+"/"+selected+"/runs/"+id;
   if(cancel){await api(p+"/cancel","POST");setRuns(await api<Run[]>(path+"/"+selected+"/runs"));setDetail("")}
   else setDetail(JSON.stringify(await api(p),null,2));
  });
 }
 function reply(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);
  void run(async()=>{await api(path+"/replies","POST",Object.fromEntries(f));setNotice(t("Respuesta registrada.","Reply recorded."))});
 }
 return <div className="workspace-stack">
  <div className="page-heading"><div><h1>{t("Automatizaciones","Automations")}</h1><p>{t("Gestiona versiones y ejecuciones de flujos.","Manage flow versions and runs.")}</p></div>
   <Button onClick={()=>setEdit("")}>{t("Nuevo flujo","New flow")}</Button></div>
  {error&&<p role="alert" className="error">{t("La operación falló. Comprueba los permisos y datos.","Operation failed. Check permissions and data.")}</p>}
  {notice&&<p role="status">{notice}</p>}
  {edit!==null&&<section><Button variant="outline" onClick={()=>{setEdit(null);setRevision(v=>v+1)}}>{t("Cerrar editor","Close editor")}</Button>
   <AutomationBuilder key={edit||"new"} base={base} initialId={edit}/></section>}
  <section className="workspace-section"><h2>{t("Flujos","Flows")}</h2>
   {loading?<p role="status">{t("Cargando…","Loading…")}</p>:!items.length?<p>{t("No hay flujos.","No flows.")}</p>:
    items.map(f=><div className="workspace-row" key={f.id}><div><strong>{f.definition.name}</strong><small>{f.state} · v{f.version}</small></div>
     <div className="workspace-actions"><Button variant="outline" onClick={()=>setEdit(f.id)}>{t("Editar","Edit")}</Button>
      <Button variant="outline" disabled={busy} onClick={()=>state(f)}>{f.state==="active"?t("Pausar","Pause"):t("Activar","Activate")}</Button>
      <Button variant="outline" disabled={busy} onClick={()=>loadRuns(f.id)}>{t("Ejecuciones","Runs")}</Button></div></div>)}
   {cursor&&<Button variant="outline" disabled={busy} onClick={()=>void run(async()=>{const p=await api<{items:Flow[];next_cursor:string}>(path+"?cursor="+encodeURIComponent(cursor));setItems(v=>[...v,...p.items]);setCursor(p.next_cursor)})}>{t("Cargar más","Load more")}</Button>}
  </section>
  {selected&&<section className="workspace-section"><h2>{t("Ejecuciones","Runs")}</h2>
   {!runs.length&&<p>{t("Sin ejecuciones.","No runs.")}</p>}
   {runs.map(r=><div className="workspace-row" key={r.id}><div><code>{r.id}</code><small>{r.state} · {r.node} · {formatDateTime(r.created_at,i18n.language)}</small></div>
    <div className="workspace-actions"><Button variant="outline" onClick={()=>runDetail(r.id)}>{t("Detalle","Details")}</Button>
     {["ready","waiting"].includes(r.state)&&<Button variant="outline" disabled={busy} onClick={()=>runDetail(r.id,true)}>{t("Cancelar","Cancel")}</Button>}</div></div>)}
   {detail&&<pre className="overflow-auto">{detail}</pre>}
  </section>}
  <section className="workspace-section"><h2>{t("Registrar respuesta","Record reply")}</h2>
   <form className="workspace-form" onSubmit={reply}><label>{t("ID de mensaje","Message ID")}<Input name="message_id" required/></label>
    <label>{t("ID externo","External ID")}<Input name="external_id" required/></label>
    <label>{t("Tipo","Kind")}<select name="kind"><option value="human">{t("Humana","Human")}</option><option value="auto">{t("Automática","Automatic")}</option><option value="bounce">Bounce</option></select></label>
    <Button disabled={busy}>{t("Registrar","Record")}</Button></form>
  </section>
 </div>;
}
