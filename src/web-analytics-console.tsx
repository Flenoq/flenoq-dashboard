import {useEffect,useState,type FormEvent} from "react";
import {useTranslation} from "react-i18next";
import {api} from "./lib/api";
import {Button} from "./components/ui/button";
import {Input} from "./components/ui/input";
import {Textarea} from "./components/ui/textarea";

type Goal={name:string;value:number;currency:string};
type Settings={enabled:boolean;identify_enabled:boolean;origins:string[];excluded_paths:string[];attribution:string;window_days:number;goals:Goal[]};
type Annotation={id:string;date:string;label:string};
type Report={sessions:number;attribution:string;window_days:number;items:{key:string;pageviews:number;conversions:number;value:number;currency:string}[]};
export function WebAnalyticsConsole({base}:{base:string}){
 const {i18n}=useTranslation();const es=i18n.language.startsWith("es");
 const t=(a:string,b:string)=>es?a:b;
 const [settings,setSettings]=useState<Settings|null>(null),[annotations,setAnnotations]=useState<Annotation[]>([]);
 const [report,setReport]=useState<Report|null>(null),[query,setQuery]=useState("");
 const [revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const [notice,setNotice]=useState(""),[token,setToken]=useState("");
 const path=base+"/web-analytics";
 useEffect(()=>{let live=true;
  api<Settings>(path+"/settings").then(s=>{if(live)setSettings(s)}).catch(()=>{if(live)setError(true)});
  api<Annotation[]>(path+"/annotations").then(a=>{if(live)setAnnotations(a||[])}).catch(()=>{if(live)setError(true)});
  setReport(null);
  api<Report>(path+"/report"+(query?"?"+query:"")).then(r=>{if(live)setReport(r)}).catch(()=>{if(live)setError(true)});
  return()=>{live=false};
 },[path,query,revision]);
 async function run(fn:()=>Promise<void>){setBusy(true);setError(false);setNotice("");setToken("");
  try{await fn()}catch{setError(true)}finally{setBusy(false)}
 }
 const lines=(v:FormDataEntryValue|null)=>String(v||"").split(/\n/).map(x=>x.trim()).filter(Boolean);
 function save(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);
  void run(async()=>{const goals=JSON.parse(String(f.get("goals")||"[]"));
   if(!Array.isArray(goals))throw Error();
   await api(path+"/settings","PUT",{enabled:f.get("enabled")==="on",identify_enabled:f.get("identify")==="on",
    origins:lines(f.get("origins")),excluded_paths:lines(f.get("excluded")),attribution:f.get("attribution"),
    window_days:Number(f.get("days")),goals});setRevision(v=>v+1);setNotice(t("Guardado.","Saved."))});
 }
 function filter(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget),q=new URLSearchParams();
  for(const k of ["from","to"]){const v=String(f.get(k)||"");if(v){const d=new Date(v);if(Number.isNaN(d.getTime()))return;q.set(k,d.toISOString())}}
  q.set("group",String(f.get("group")));if(f.get("campaign"))q.set("campaign",String(f.get("campaign")));
  setError(false);setQuery(q.toString());setRevision(v=>v+1);
 }
 function annotate(e:FormEvent<HTMLFormElement>){e.preventDefault();const form=e.currentTarget,f=new FormData(form);
  void run(async()=>{await api(path+"/annotations","POST",Object.fromEntries(f));form.reset();setRevision(v=>v+1)});
 }
 function identify(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);
  void run(async()=>{const r=await api<{token:string}>(path+"/identify","POST",{contact_id:f.get("contact_id")});setToken(r.token)});
 }
 function record(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);
  if(!window.confirm(t("¿Registrar este evento de prueba?","Record this test event?")))return;
  void run(async()=>{await api(path+"/events","POST",{...Object.fromEntries(f),consent:f.get("consent")==="on"});setNotice(t("Evento registrado.","Event recorded."))});
 }
 return <div className="workspace-stack">
  <h1>{t("Analítica web","Web analytics")}</h1>
  {error&&<p role="alert" className="error">{t("No se pudo completar la operación. Comprueba los permisos y datos.","Operation failed. Check permissions and data.")}</p>}
  {notice&&<p role="status">{notice}</p>}
  <section className="workspace-section"><h2>{t("Informe","Report")}</h2>
   <form className="workspace-form" onSubmit={filter}>
    <label>{t("Desde","From")}<Input type="datetime-local" name="from"/></label>
    <label>{t("Hasta","To")}<Input type="datetime-local" name="to"/></label>
    <label>{t("Agrupar por","Group by")}<select name="group">{["campaign","source","channel","page","goal","day"].map(k=><option key={k}>{k}</option>)}</select></label>
    <label>{t("Campaña opcional","Campaign (optional)")}<Input name="campaign"/></label>
    <Button>{t("Consultar","Query")}</Button></form>
   {report&&<><p>{t("Sesiones","Sessions")}: {report.sessions} · {report.attribution} · {report.window_days} d</p>
    {!report.items?.length?<p>{t("Sin datos en este periodo.","No data in this period.")}</p>:
    <div className="history-table-wrap"><table className="history-table"><thead><tr>{[t("Grupo","Group"),t("Páginas","Pageviews"),t("Conversiones","Conversions"),t("Valor","Value")].map(s=><th key={s}>{s}</th>)}</tr></thead>
     <tbody>{report.items.map((r,i)=><tr key={i}><td>{r.key}</td><td>{r.pageviews}</td><td>{r.conversions}</td><td>{r.value} {r.currency}</td></tr>)}</tbody></table></div>}</>}
  </section>
  {settings&&<section className="workspace-section"><h2>{t("Configuración","Settings")}</h2>
   <form key={JSON.stringify(settings)} className="workspace-form" onSubmit={save}>
    <label><input type="checkbox" name="enabled" defaultChecked={settings.enabled}/> {t("Activar analítica","Enable analytics")}</label>
    <label><input type="checkbox" name="identify" defaultChecked={settings.identify_enabled}/> {t("Permitir identificación","Allow identification")}</label>
    <label>{t("Orígenes permitidos (uno por línea)","Allowed origins (one per line)")}<Textarea name="origins" defaultValue={settings.origins?.join("\n")}/></label>
    <label>{t("Rutas excluidas (una por línea)","Excluded paths (one per line)")}<Textarea name="excluded" defaultValue={settings.excluded_paths?.join("\n")}/></label>
    <label>{t("Atribución","Attribution")}<select name="attribution" defaultValue={settings.attribution}><option value="first_touch">First touch</option><option value="last_touch">Last touch</option></select></label>
    <label>{t("Ventana en días","Window in days")}<Input type="number" name="days" min={1} max={90} required defaultValue={settings.window_days}/></label>
    <label>{t("Objetivos (JSON: name, value, currency)","Goals (JSON: name, value, currency)")}<Textarea name="goals" defaultValue={JSON.stringify(settings.goals||[],null,2)}/></label>
    <Button disabled={busy}>{t("Guardar","Save")}</Button></form></section>}
  <section className="workspace-section"><h2>{t("Anotaciones","Annotations")}</h2>
   <form className="workspace-form" onSubmit={annotate}><label>{t("Fecha","Date")}<Input name="date" type="date" required/></label>
    <label>{t("Etiqueta","Label")}<Input name="label" required/></label><Button disabled={busy}>{t("Añadir","Add")}</Button></form>
   {!annotations.length&&<p>{t("Sin anotaciones.","No annotations.")}</p>}
   {annotations.map(a=><div className="workspace-row" key={a.id}><span>{a.date} · {a.label}</span>
    <Button variant="outline" disabled={busy} onClick={()=>{if(window.confirm(t("¿Eliminar anotación?","Delete annotation?")))void run(async()=>{await api(path+"/annotations/"+a.id,"DELETE");setRevision(v=>v+1)})}}>{t("Eliminar","Delete")}</Button></div>)}
  </section>
  <section className="workspace-section"><h2>{t("Identificar contacto","Identify contact")}</h2>
   <form className="workspace-form" onSubmit={identify}><label>Contact UUID<Input name="contact_id" required/></label><Button disabled={busy}>{t("Generar token temporal","Generate temporary token")}</Button></form>
   {token&&<><Input readOnly value={token} aria-label="Identity token" onFocus={e=>e.currentTarget.select()}/><Button variant="outline" onClick={()=>setToken("")}>{t("Ocultar","Hide")}</Button></>}
  </section>
  <details className="workspace-section"><summary>{t("Registrar evento de prueba","Record test event")}</summary>
   <form className="workspace-form" onSubmit={record}>
    <label>Session UUID<Input name="session" required/></label><label>Event UUID<Input name="event_id" required/></label>
    <label>{t("Tipo","Kind")}<select name="kind"><option>pageview</option><option>conversion</option></select></label>
    <label>URL<Input name="url" type="url" required/></label><label>Referrer<Input name="referrer" type="url"/></label>
    <label>{t("Objetivo","Goal")}<Input name="goal"/></label>
    <label><input type="checkbox" name="consent" required/> {t("Consentimiento obtenido","Consent obtained")}</label>
    <Button disabled={busy}>{t("Registrar","Record")}</Button></form>
  </details>
 </div>;
}
