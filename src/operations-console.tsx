import i18n from "./lib/i18n";
import {formatDateTime} from "./lib/date-time";
import {HealthConsole} from "./health-console";
import {DiagnosticsConsole} from "./diagnostics-console";
import {useEffect,useState,type FormEvent} from "react";
import {useTranslation} from "react-i18next";
import {Button} from "./components/ui/button";
import {Input} from "./components/ui/input";
import {api} from "./lib/api";
import {retentionValue,type RetentionMode} from "./lib/retention";

type Category="message-content"|"tracking";
type Policy={category:Category;days:number|null;inherit:boolean;effective_days:number|null};
type TenantPolicy={category:Category;days:number|null};
type Job={id:string;category:Category;days:number;state:string;preview_count:number;created_at:string;execute_after:string|null;affected:number|null};
type Entry={id:string;actor_id:string;actor_kind:string;action:string;resource:string;resource_id:string|null;created_at:string};
type AuditPage={items:Entry[];next_cursor:string};

export function OperationsConsole({base,tenant}:{base:string;tenant:string}) {
 const {i18n}=useTranslation();
 const es=i18n.language.startsWith("es");
 const t=(a:string,b:string)=>es?a:b;
 const [policies,setPolicies]=useState<Policy[]>([]);
 const [defaults,setDefaults]=useState<TenantPolicy[]|null>(null);
 const [jobs,setJobs]=useState<Job[]>([]);
 const [entries,setEntries]=useState<Entry[]>([]);
 const [cursor,setCursor]=useState("");
 const [action,setAction]=useState("");
 const [actor,setActor]=useState("");
 const [revision,setRevision]=useState(0);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [auditFilter,setAuditFilter]=useState({action:"",actor:""});
 const tenantBase="/v1/tenants/"+encodeURIComponent(tenant)+"/retention";
 const categoryName=(c:Category)=>c==="message-content"?t("Contenido de mensajes","Message content"):t("Tracking caducado","Expired tracking");
 useEffect(()=>{
  let live=true; setLoading(true); setError(""); setDefaults(null);
  const q=new URLSearchParams({limit:"50"});
  if(auditFilter.action)q.set("action",auditFilter.action);
  if(auditFilter.actor)q.set("actor",auditFilter.actor);
  Promise.all([
   api<{items:Policy[]}>(base+"/retention"),
   api<{items:Job[]}>(base+"/retention-jobs"),
   api<AuditPage>(base+"/audit?"+q),
  ]).then(([p,j,a])=>{if(live){setPolicies(p.items);setJobs(j.items);setEntries(a.items);setCursor(a.next_cursor)}})
   .catch(()=>{if(live)setError(t("No se pudo cargar. Comprueba los permisos.","Could not load. Check permissions."))})
   .finally(()=>{if(live)setLoading(false)});
  api<{items:TenantPolicy[]}>(tenantBase).then(x=>{if(live)setDefaults(x.items)}).catch(()=>{});
  return()=>{live=false};
 },[base,tenantBase,revision,auditFilter]);
 async function run(fn:()=>Promise<unknown>) {
  setBusy(true);setError("");setNotice("");
  try {await fn();setNotice(t("Operación completada.","Operation completed."));setRevision(v=>v+1)}
  catch {setError(t("La operación falló. Comprueba los datos y permisos.","Operation failed. Check data and permissions."))}
  finally {setBusy(false)}
 }
 async function more() {
  setBusy(true);setError("");
  const q=new URLSearchParams({limit:"50",cursor});
  if(auditFilter.action)q.set("action",auditFilter.action);
  if(auditFilter.actor)q.set("actor",auditFilter.actor);
  try {const page=await api<AuditPage>(base+"/audit?"+q);setEntries(v=>[...v,...page.items]);setCursor(page.next_cursor)}
  catch {setError(t("No se pudo cargar la página.","Could not load page."))}finally{setBusy(false)}
 }
 function savePolicy(e:FormEvent<HTMLFormElement>,cat:Category,tenantLevel:boolean) {
  e.preventDefault();const f=new FormData(e.currentTarget);
  const mode=(tenantLevel&&!String(f.get("days")||"").trim()?"disabled":String(f.get("mode")||"override")) as RetentionMode;
  let value:{days:number|null;inherit:boolean};
  try { value=retentionValue(mode,String(f.get("days")||"")); }
  catch {setError(t("Días no válidos.","Invalid days."));return}
  void run(()=>api((tenantLevel?tenantBase:base+"/retention")+"/"+cat,"PUT",tenantLevel?{days:value.days}:value));
 }
 function jobAction(job:Job,op:"confirm"|"cancel"|"execute") {
  if(op==="confirm"&&!window.confirm(t("Confirmar inicia una espera de 24 horas. ¿Continuar?","Confirmation starts a 24-hour delay. Continue?")))return;
  if(op==="execute"&&!window.confirm(t("Esta operación redactará o eliminará datos. ¿Continuar?","This will redact or delete data. Continue?")))return;
  void run(()=>api(base+"/retention-jobs/"+encodeURIComponent(job.id)+"/"+op,"POST"));
 }
 return <div className="workspace-stack">
  <h1>{t("Operaciones","Operations")}</h1>
  <HealthConsole/>
  <DiagnosticsConsole base={base}/>
  {error&&<p role="alert" className="error">{error}</p>}
  {notice&&<p role="status" className="notice">{notice}</p>}
  {loading&&<p role="status">{t("Cargando…","Loading…")}</p>}
  <section className="workspace-section">
   <h2>{t("Políticas del workspace","Workspace policies")}</h2>
   <p>{t("La herencia usa la política del tenant. Desactivada no se purga nada.","Inheritance uses the tenant policy. Disabled means no purge.")}</p>
   {policies.map(p=><form className="workspace-form" key={p.category+":"+p.inherit+":"+p.days+":"+revision} onSubmit={e=>savePolicy(e,p.category,false)}>
    <h3>{categoryName(p.category)}</h3>
    <p>{t("Días efectivos","Effective days")}: {p.effective_days??t("Desactivada","Disabled")}</p>
    <label>{t("Modo","Mode")}<select name="mode" defaultValue={p.inherit?"inherit":p.days===null?"disabled":"override"}>
     <option value="inherit">{t("Heredar del tenant","Inherit from tenant")}</option>
     <option value="disabled">{t("Desactivada","Disabled")}</option>
     <option value="override">{t("Días propios","Custom days")}</option>
    </select></label>
    <label>{t("Días (solo modo propio)","Days (custom mode only)")}<Input name="days" type="number" min={1} max={3650} defaultValue={p.days??""}/></label>
    <div className="workspace-actions"><Button disabled={busy}>{t("Guardar política","Save policy")}</Button>
     <Button type="button" variant="outline" disabled={busy||p.effective_days===null} onClick={()=>void run(()=>api(base+"/retention/"+p.category+"/preview","POST"))}>{t("Vista previa","Preview")}</Button></div>
   </form>)}
  </section>
  {defaults&&<section className="workspace-section"><h2>{t("Valores del tenant","Tenant defaults")}</h2>
   {defaults.map(p=><form className="workspace-form" key={p.category+":"+revision} onSubmit={e=>savePolicy(e,p.category,true)}>
    <h3>{categoryName(p.category)}</h3>
    <label>{t("Días (vacío desactiva)","Days (empty disables)")}<Input name="days" type="number" min={1} max={3650} defaultValue={p.days??""}/></label>
    <Button disabled={busy}>{t("Guardar valor del tenant","Save tenant default")}</Button>
   </form>)}
  </section>}
  <section className="workspace-section"><h2>{t("Planes de retención","Retention plans")}</h2>
   <p>{t("La confirmación espera 24 horas. Después se ejecuta manualmente; se puede cancelar antes.","Confirmation waits 24 hours. Execution is manual afterwards; cancel before execution.")}</p>
   {!loading&&!jobs.length&&<p>{t("No hay planes.","No plans.")}</p>}
   {jobs.map(j=><div className="workspace-form" key={j.id}>
    <strong>{categoryName(j.category)} · {j.state}</strong><code>{j.id}</code>
    <span>{t("Registros previstos","Preview records")}: {j.preview_count}</span>
    {j.execute_after&&<span>{t("Disponible desde","Available after")}: {formatDateTime(j.execute_after,i18n.language)}</span>}
    {j.affected!==null&&<span>{t("Afectados","Affected")}: {j.affected}</span>}
    <div className="workspace-actions">
     {j.state==="preview"&&<Button disabled={busy} onClick={()=>jobAction(j,"confirm")}>{t("Confirmar","Confirm")}</Button>}
     {(j.state==="preview"||j.state==="scheduled")&&<Button variant="outline" disabled={busy} onClick={()=>jobAction(j,"cancel")}>{t("Cancelar","Cancel")}</Button>}
     {j.state==="scheduled"&&<Button disabled={busy||!j.execute_after||Date.parse(j.execute_after)>Date.now()} onClick={()=>jobAction(j,"execute")}>{t("Ejecutar","Execute")}</Button>}
    </div>
   </div>)}
  </section>
  <section className="workspace-section"><h2>{t("Registro de auditoría","Audit log")}</h2>
   <form className="workspace-form" onSubmit={e=>{e.preventDefault();setAuditFilter({action,actor})}}>
    <label>{t("Acción exacta","Exact action")}<Input value={action} onChange={e=>setAction(e.target.value)}/></label>
    <label>{t("UUID del actor","Actor UUID")}<Input value={actor} onChange={e=>setActor(e.target.value)}/></label>
    <Button disabled={busy}>{t("Filtrar","Filter")}</Button>
   </form>
   {!loading&&!entries.length&&<p>{t("Sin registros.","No entries.")}</p>}
   <div className="history-table-wrap"><table className="history-table">
    <thead><tr><th>{t("Fecha","Date")}</th><th>{t("Actor","Actor")}</th><th>{t("Acción","Action")}</th><th>{t("Recurso","Resource")}</th></tr></thead>
    <tbody>{entries.map(a=><tr key={a.id}><td>{formatDateTime(a.created_at,i18n.language)}</td>
     <td><small>{a.actor_kind}</small><br/><code>{a.actor_id}</code></td><td>{a.action}</td><td>{a.resource_id||"—"}</td></tr>)}</tbody>
   </table></div>
   {cursor&&<Button variant="outline" disabled={busy||loading} onClick={()=>void more()}>{t("Cargar más","Load more")}</Button>}
  </section>
 </div>;
}
