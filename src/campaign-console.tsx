import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api } from "./lib/api";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { Textarea } from "./components/ui/textarea";
import {CampaignSources,type CampaignSource} from "./campaign-sources";

type Definition = {name:string;list_id:string;segment_id?:string;exclude_segment_ids?:string[];template_version_id:string;provider_id:string;timezone:string;scheduled_at?:string;variables?:Record<string,string>;profile_fields?:Record<string,string>;contact_variables?:Record<string,Record<string,string>>;experiment?:Record<string,unknown>;tracking?:boolean;data_source_id?:string;web_version?:boolean};
type Campaign={id:string;status:string;definition:Definition;winner?:string};
type Page={items:Campaign[];next_cursor:string};
type Preview={matched:number;eligible:number;previews:{version_id:string;subject:string;html:string;text:string}[]};
const empty:Definition={name:"",list_id:"",template_version_id:"",provider_id:"",timezone:"UTC"};
export function CampaignConsole({base}:{base:string}){
 const {i18n}=useTranslation();const es=i18n.language.startsWith("es");
 const t=(a:string,b:string)=>es?a:b;
 const [items,setItems]=useState<Campaign[]>([]),[cursor,setCursor]=useState(""),[edit,setEdit]=useState(""),[d,setD]=useState<Definition>(empty);
 const [variables,setVariables]=useState("{}"),[profile,setProfile]=useState("{}"),[contacts,setContacts]=useState("{}"),[experiment,setExperiment]=useState(""),[exclusions,setExclusions]=useState("");
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[detail,setDetail]=useState(""),[recipient,setRecipient]=useState(""),[testKey,setTestKey]=useState(""),[variant,setVariant]=useState("");
 const [revision,setRevision]=useState(0),[loading,setLoading]=useState(true);
 const [previewData,setPreviewData]=useState<Preview|null>(null);
 const [sources,setSources]=useState<CampaignSource[]>([]),[sourceRevision,setSourceRevision]=useState(0);
 useEffect(()=>{let live=true;api<{items:CampaignSource[]}>(base+"/campaign-data-sources")
  .then(x=>{if(live)setSources(x.items)}).catch(()=>{if(live)setError(es?"No se pudieron cargar las fuentes.":"Could not load data sources.")});return()=>{live=false}},[base,sourceRevision,es]);
 const path=base+"/campaigns";
 useEffect(()=>{let live=true;setLoading(true);api<Page>(path).then(p=>{if(live){setItems(p.items);setCursor(p.next_cursor)}}).catch(()=>{if(live)setError(es?"No se pudieron cargar las campañas.":"Could not load campaigns.")}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[path,revision,es]);
 async function run(fn:()=>Promise<void>){setBusy(true);setError("");setNotice("");try{await fn()}catch{setError(t("Operación fallida. Comprueba los datos, el estado y los permisos.","Operation failed. Check data, state and permissions."))}finally{setBusy(false)}}
 function reset(){setEdit("");setD(empty);setVariables("{}");setProfile("{}");setContacts("{}");setExperiment("");setExclusions("");setTestKey("");setRecipient("")}
 function editItem(c:Campaign){const x=c.definition;setEdit(c.id);setD(x);setVariables(JSON.stringify(x.variables||{},null,2));setProfile(JSON.stringify(x.profile_fields||{},null,2));setContacts(JSON.stringify(x.contact_variables||{},null,2));setExperiment(x.experiment?JSON.stringify(x.experiment,null,2):"");setExclusions((x.exclude_segment_ids||[]).join(","));setDetail("");setTestKey("");setRecipient("")}
 function definition():Definition{return {...d,scheduled_at:d.scheduled_at||undefined,variables:JSON.parse(variables),profile_fields:JSON.parse(profile),contact_variables:JSON.parse(contacts),experiment:experiment.trim()?JSON.parse(experiment):undefined,exclude_segment_ids:exclusions.split(",").map(x=>x.trim()).filter(Boolean)}}
 function save(e:FormEvent){e.preventDefault();void run(async()=>{await api(path+(edit?"/"+edit:""),edit?"PUT":"POST",definition());reset();setRevision(v=>v+1);setNotice(t("Guardado.","Saved."))})}
 function preview(){void run(async()=>{const p=await api<Preview>(path+"/preview","POST",definition());setPreviewData(p);setDetail("")})}
 function action(c:Campaign,op:string){if(["schedule","cancel","retry","resume"].includes(op)&&!window.confirm(t("¿Confirmar esta operación?","Confirm this operation?")))return;
  void run(async()=>{if(op==="report"){setDetail(JSON.stringify(await api(path+"/"+c.id+"/report"+(variant?"?variant="+variant:"")),null,2));return}
   const manual=op==="finalize-a"?"a":op==="finalize-b"?"b":"";
   if(manual&&!window.confirm(t("¿Elegir manualmente la variante?","Manually choose this variant?")))return;
   await api(path+"/"+c.id+"/"+(manual?"finalize":op),"POST",op==="finalize"||manual?{winner:manual}:undefined);setRevision(v=>v+1);setNotice(t("Operación completada.","Operation completed."))})}
 function test(){if(!edit||!recipient)return;const key=testKey||crypto.randomUUID();setTestKey(key);void run(async()=>{const p=await api(path+"/"+edit+"/test","POST",{to:recipient},{"Idempotency-Key":key});setDetail(JSON.stringify(p,null,2));setTestKey("")})}
 const field=(label:string,key:keyof Definition,required=false)=><label className="workspace-field">{label}<Input required={required} value={String(d[key]??"")} onChange={e=>setD({...d,[key]:e.target.value})}/></label>;
 const labels:Record<string,string>={report:t("Informe","Report"),schedule:t("Programar","Schedule"),pause:t("Pausar","Pause"),resume:t("Reanudar","Resume"),cancel:t("Cancelar","Cancel"),finalize:t("Evaluar ganador","Evaluate winner"),"finalize-a":t("Elegir A","Choose A"),"finalize-b":t("Elegir B","Choose B"),retry:t("Reintentar fallos","Retry failures")};
 return <div className="workspace-stack"><h1>{t("Campañas","Campaigns")}</h1>
 {error&&<p role="alert" className="error">{error}</p>}{notice&&<p role="status">{notice}</p>}
 <label>{t("Filtrar informes por variante","Filter reports by variant")} <select value={variant} onChange={e=>setVariant(e.target.value)}><option value="">{t("Todas","All")}</option><option value="a">A</option><option value="b">B</option><option value="pending">{t("Reserva","Reserve")}</option></select></label>
 <section className="workspace-section">{loading?<p>{t("Cargando…","Loading…")}</p>:items.length===0?<p>{t("Sin campañas","No campaigns")}</p>:items.map(c=><div key={c.id} className="flex flex-wrap items-center gap-2"><strong>{c.definition.name}</strong><span>{c.status}</span>
 {c.status==="draft"&&<Button variant="outline" onClick={()=>editItem(c)}>{t("Editar","Edit")}</Button>}
 {(["report",...(c.status==="draft"?["schedule"]:[]),...(["running","scheduled"].includes(c.status)?["pause"]:[]),...(c.status==="paused"?["resume"]:[]),...(!["completed","cancelled"].includes(c.status)?["cancel"]:[]),...(c.status==="running"&&c.definition.experiment&&!c.winner?["finalize","finalize-a","finalize-b"]:[]),...(["running","completed","paused"].includes(c.status)?["retry"]:[])]).map(op=><Button key={op} disabled={busy} variant="outline" onClick={()=>action(c,op)}>{labels[op]}</Button>)}</div>)}
 {cursor&&<Button variant="outline" disabled={busy} onClick={()=>void run(async()=>{const p=await api<Page>(path+"?cursor="+encodeURIComponent(cursor));setItems(v=>[...v,...p.items]);setCursor(p.next_cursor)})}>{t("Cargar más","Load more")}</Button>}</section>
 <section className="workspace-section"><h2>{edit?t("Editar borrador","Edit draft"):t("Nueva campaña","New campaign")}</h2>
 <form onSubmit={save} className="grid gap-3">
 {field(t("Nombre","Name"),"name",true)}{field(t("ID de lista de consentimiento","Consent list ID"),"list_id",true)}
 {field(t("ID de segmento (opcional)","Segment ID (optional)"),"segment_id")}
 <label>{t("IDs de segmentos excluidos (separados por coma)","Excluded segment IDs (comma separated)")}<Input value={exclusions} onChange={e=>setExclusions(e.target.value)}/></label>
 {field(t("ID de versión de plantilla","Template version ID"),"template_version_id",true)}{field(t("ID de proveedor","Provider ID"),"provider_id",true)}
 {field(t("Zona horaria IANA","IANA timezone"),"timezone",true)}{field(t("Fecha RFC3339 con offset (opcional)","RFC3339 date with offset (optional)"),"scheduled_at")}
 <label>{t("Fuente de datos externa (opcional)","External data source (optional)")}
  <select value={d.data_source_id||""} onChange={e=>setD({...d,data_source_id:e.target.value||undefined})}>
   <option value="">{t("Sin fuente externa","No external source")}</option>
   {sources.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
  </select></label>
 <label>{t("Variables JSON","Variables JSON")}<Textarea value={variables} onChange={e=>setVariables(e.target.value)}/></label>
 <label>{t("Campos de perfil JSON (variable → first_name, email, custom.clave)","Profile fields JSON (variable → first_name, email, custom.key)")}<Textarea value={profile} onChange={e=>setProfile(e.target.value)}/></label>
 <label>{t("Variables por contacto JSON","Per-contact variables JSON")}<Textarea value={contacts} onChange={e=>setContacts(e.target.value)}/></label>
 <label>{t("Experimento A/B JSON (opcional)","A/B experiment JSON (optional)")}<Textarea value={experiment} onChange={e=>setExperiment(e.target.value)} placeholder={'{"template_version_id":"…","sample_percent":20,"window_minutes":60,"metric":"opens","min_sample":10}'}/></label>
 <label><input type="checkbox" checked={!!d.web_version} onChange={e=>setD({...d,web_version:e.target.checked})}/> {t("Incluir versión web (requiere habilitarla en entregabilidad)","Include web version (must be enabled in delivery settings)")}</label>
 <label><input type="checkbox" checked={!!d.tracking} onChange={e=>setD({...d,tracking:e.target.checked})}/> {t("Solicitar tracking sujeto a consentimiento","Request consent-aware tracking")}</label>
 <div className="flex gap-2"><Button disabled={busy}>{t("Guardar","Save")}</Button><Button type="button" variant="outline" disabled={busy} onClick={preview}>{t("Previsualizar audiencia","Preview audience")}</Button><Button type="button" variant="ghost" onClick={reset}>{t("Nuevo","New")}</Button></div>
 </form>{edit&&<div className="grid gap-2"><label>{t("Destino de prueba","Test recipient")}<Input type="email" value={recipient} onChange={e=>{setRecipient(e.target.value);setTestKey("")}}/></label><Button disabled={busy||!recipient} onClick={test}>{t("Enviar prueba de versión guardada","Send saved version test")}</Button></div>}</section>
 {previewData&&<section className="workspace-section"><h2>{t("Vista previa","Preview")}</h2>
 <p>{t("Coincidentes","Matched")}: {previewData.matched} · {t("Elegibles","Eligible")}: {previewData.eligible}</p>
 {previewData.previews.map((p,i)=><div key={p.version_id+":"+i}><strong>{p.subject}</strong>
 <iframe title={t("Vista previa del mensaje","Message preview")} sandbox="" className="w-full min-h-64 border"
 srcDoc={'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:">'+p.html}/></div>)}</section>}
 <CampaignSources base={base} sources={sources} reload={()=>setSourceRevision(v=>v+1)}/>
 {detail&&<section className="workspace-section"><pre className="overflow-auto whitespace-pre-wrap">{detail}</pre></section>}
 </div>
}
