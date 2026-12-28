import {useEffect,useState,type FormEvent} from "react";
import {Button} from "./components/ui/button";
import {Input} from "./components/ui/input";
import {api} from "./lib/api";
import i18n from "./lib/i18n";
import {SenderSettings} from "./provider-settings";
type Settings={track_opens:boolean;track_clicks:boolean;allowed_hosts:string[]};
export function DeliveryConsole({base}:{base:string}){
 const es=i18n.language.startsWith("es");
 const t=(a:string,b:string)=>es?a:b;
 const [webVersion,setWebVersion]=useState<boolean|null>(null);
 const [settings,setSettings]=useState<Settings>({track_opens:false,track_clicks:false,allowed_hosts:[]});
 const [hosts,setHosts]=useState("");
 const [metrics,setMetrics]=useState<Record<string,number>>({});
 const [domain,setDomain]=useState(""),[current,setCurrent]=useState("");
 const [detail,setDetail]=useState("");
 const [sesDetail,setSesDetail]=useState("");
 const [proof,setProof]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 const [revision,refresh]=useState(0);
 useEffect(()=>{let live=true;setWebVersion(null);
  api<{enabled:boolean}>(base+"/delivery/web-version").then(v=>{if(live)setWebVersion(v.enabled)})
   .catch(()=>{if(live)setNotice(t("No se pudo cargar la configuración de versión web.","Could not load web version settings."))});
  return()=>{live=false};
 },[base]);
 useEffect(()=>{let live=true;
  Promise.all([api<Settings>(base+"/delivery/settings"),api<Record<string,number>>(base+"/delivery/metrics"),api<{domain:string;dns_name?:string;dns_value?:string}>(base+"/delivery/domain")])
  .then(([s,m,d])=>{if(live){setSettings(s);setHosts(s.allowed_hosts.join(", "));setMetrics(m);setCurrent(d.domain);if(d.dns_name)setProof(d.dns_name+" TXT "+d.dns_value)}})
  .catch(()=>{if(live)setNotice(t("No se pudo cargar. Comprueba los permisos.","Could not load. Check permissions."))});
  return ()=>{live=false};
 },[base,revision]);
 async function run(fn:()=>Promise<void>){setBusy(true);setNotice("");try{await fn();refresh(x=>x+1)}catch{setNotice(t("Operación fallida. Comprueba los datos y permisos.","Operation failed. Check data and permissions."))}finally{setBusy(false)}}
 function submitSettings(e:FormEvent){e.preventDefault();void run(async()=>{await api(base+"/delivery/settings","PUT",{...settings,allowed_hosts:hosts.split(",").map(x=>x.trim()).filter(Boolean)});setNotice(t("Configuración guardada","Settings saved"))})}
 function submitDomain(e:FormEvent){e.preventDefault();void run(async()=>{const r=await api<{dns_name:string;dns_value:string}>(base+"/delivery/domain","PUT",{domain});setProof(r.dns_name+" TXT "+r.dns_value)})}
 function consent(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);void run(async()=>{await api(base+"/contacts/"+encodeURIComponent(String(f.get("id")))+"/tracking-consent","PUT",{allowed:f.get("allowed")==="yes",source:f.get("source")});setNotice(t("Consentimiento actualizado","Consent updated"))})}
 function messageDetail(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);void run(async()=>{const r=await api(base+"/delivery/messages/"+encodeURIComponent(String(f.get("id"))));setDetail(JSON.stringify(r,null,2))})}
 function messageContent(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);void run(async()=>{const r=await api(base+"/messages/"+encodeURIComponent(String(f.get("id")))+"/content");setDetail(JSON.stringify(r,null,2))})}
 function sesAction(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget),id=encodeURIComponent(String(f.get("id"))),op=String(f.get("op"));
  if(op==="delete"&&!window.confirm(t("¿Eliminar el topic SES?","Delete SES topic?")))return;
  void run(async()=>{const r=await api(base+"/providers/"+id+"/ses-events",op==="delete"?"DELETE":"GET");
   setSesDetail(r?JSON.stringify(r,null,2):t("Eliminado.","Deleted."))});
 }
 function source(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);void run(async()=>{await api(base+"/providers/"+encodeURIComponent(String(f.get("id")))+"/ses-events","PUT",{topic_arn:f.get("topic")});setNotice(location.origin+"/delivery/ses/"+base.split("/")[3]+"/"+base.split("/")[5]+"/"+String(f.get("id")))})}
 const labels:Record<string,string>={delivered:t("Entregados","Delivered"),hard_bounces:t("Rebotes permanentes","Hard bounces"),complaints:t("Quejas","Complaints"),observed_opens:t("Aperturas observadas","Observed opens"),observed_clicks:t("Clics observados","Observed clicks")};
 return <div className="workspace-stack"><h1>{t("Entregabilidad","Delivery")}</h1>
 {notice&&<p role="status">{notice}</p>}
 <section className="workspace-section"><h2>{t("Métricas","Metrics")}</h2><p>{t("Una apertura no confirma lectura humana.","An open does not confirm human reading.")}</p>
 <div className="flex flex-wrap gap-4">{Object.entries(labels).map(([k,v])=><div key={k}><strong>{v}</strong><div>{metrics[k]??"—"}</div></div>)}</div>
 <form className="workspace-form" onSubmit={messageDetail}><Input name="id" required placeholder="Message UUID"/><Button disabled={busy}>{t("Consultar mensaje","Inspect message")}</Button></form>
 <form className="workspace-form" onSubmit={messageContent}><Input name="id" required placeholder="Message UUID"/><Button disabled={busy}>{t("Consultar contenido autorizado","View authorized message content")}</Button></form>
 {detail&&<pre>{detail}</pre>}</section>
 <section className="workspace-section"><h2>{t("Versión web","Web version")}</h2>
  <p>{t("Los enlaces son accesibles a quien los posea durante 30 días. Desactivar invalida el acceso.","Links are accessible to anyone holding them for 30 days. Disabling revokes access.")}</p>
  {webVersion===null?<p role="status">{t("Sin configuración disponible","Settings unavailable")}</p>:
   <form className="workspace-form" onSubmit={e=>{e.preventDefault();void run(async()=>{await api(base+"/delivery/web-version","PUT",{enabled:webVersion});setNotice(t("Configuración guardada","Settings saved"))})}}>
    <label><input type="checkbox" checked={webVersion} onChange={e=>setWebVersion(e.target.checked)}/> {t("Permitir versión web","Allow web version")}</label>
    <Button disabled={busy}>{t("Guardar","Save")}</Button>
   </form>}
 </section>
 <section className="workspace-section"><h2>{t("Privacidad del tracking","Tracking privacy")}</h2>
 <form className="workspace-form" onSubmit={submitSettings}>
 <label><input type="checkbox" checked={settings.track_opens} onChange={e=>setSettings({...settings,track_opens:e.target.checked})}/> {t("Registrar aperturas","Track opens")}</label>
 <label><input type="checkbox" checked={settings.track_clicks} onChange={e=>setSettings({...settings,track_clicks:e.target.checked})}/> {t("Registrar clics","Track clicks")}</label>
 <label>{t("Hosts HTTPS permitidos (separados por comas)","Allowed HTTPS hosts (comma-separated)")}<Input value={hosts} onChange={e=>setHosts(e.target.value)}/></label>
 <Button disabled={busy}>{t("Guardar","Save")}</Button></form>
 <form className="workspace-form" onSubmit={consent}><h3>{t("Consentimiento del contacto","Contact consent")}</h3>
 <Input name="id" required placeholder="Contact UUID"/><Input name="source" required placeholder={t("Origen del consentimiento","Consent source")}/>
 <select name="allowed"><option value="yes">{t("Permitido","Allowed")}</option><option value="no">{t("Denegado","Denied")}</option></select>
 <Button disabled={busy}>{t("Actualizar","Update")}</Button></form></section>
 <section className="workspace-section"><h2>{t("Amazon SES / SNS","Amazon SES / SNS")}</h2>
 <form className="workspace-form" onSubmit={source}><Input name="id" required placeholder="Provider UUID"/><Input name="topic" required placeholder="arn:aws:sns:region:account:topic"/>
 <Button disabled={busy}>{t("Configurar topic","Configure topic")}</Button></form>
 <form className="workspace-form" onSubmit={sesAction}>
  <label>{t("UUID del proveedor","Provider UUID")}<Input name="id" required/></label>
  <label>{t("Operación","Operation")}<select name="op"><option value="get">{t("Consultar topic","Read topic")}</option><option value="delete">{t("Eliminar topic","Delete topic")}</option></select></label>
  <Button disabled={busy}>{t("Ejecutar","Run")}</Button>
 </form>{sesDetail&&<pre role="status">{sesDetail}</pre>}</section>
 <section className="workspace-section"><h2>{t("Dominio de tracking","Tracking domain")}</h2><p>{current||t("Sin dominio personalizado","No custom domain")}</p>
 <form className="workspace-form" onSubmit={submitDomain}><Input required value={domain} onChange={e=>setDomain(e.target.value)} placeholder="track.example.com"/>
 <Button disabled={busy}>{t("Crear desafío DNS","Create DNS challenge")}</Button></form>
 {proof&&<code className="break-all">{proof}</code>}
 <div className="flex gap-2"><Button disabled={busy} onClick={()=>void run(async()=>{await api(base+"/delivery/domain/verify","POST");setNotice(t("Dominio verificado","Domain verified"))})}>{t("Verificar DNS y TLS","Verify DNS and TLS")}</Button>
 <Button variant="outline" disabled={busy} onClick={()=>void run(async()=>{await api(base+"/delivery/domain","DELETE");setProof("")})}>{t("Eliminar","Delete")}</Button></div></section>
 <SenderSettings base={base} />
 </div>;
}
