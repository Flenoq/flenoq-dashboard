import {useEffect,useState,type FormEvent} from "react";
import {useTranslation} from "react-i18next";
import {api,csrf} from "./lib/api";
import {Button} from "./components/ui/button";
import {Input} from "./components/ui/input";

type Asset={id:string;name:string;folder:string;content_type:string;size_bytes:number;state:string};
function TurnstileConsole({base}:{base:string}) {
 const {i18n}=useTranslation();const es=i18n.language.startsWith("es");
 const [status,setStatus]=useState(""),[error,setError]=useState(false),[busy,setBusy]=useState(false);
 const [config,setConfig]=useState<{site_key:string;hostname:string;enabled:boolean}|null>(null);
 async function load(){
  setError(false);setBusy(true);
  try{setConfig(await api(base+"/integrations/turnstile"));setStatus(es?"Consultado":"Loaded")}
  catch{setError(true)}finally{setBusy(false)}
 }
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const form=e.currentTarget;const f=new FormData(form);
  setError(false);setBusy(true);setStatus("");
  try{
   await api(base+"/integrations/turnstile","PUT",{site_key:f.get("site_key"),hostname:f.get("hostname"),secret:f.get("secret"),enabled:f.get("enabled")==="on"});
   form.reset();setStatus(es?"Guardado":"Saved");
  }catch{setError(true)}finally{setBusy(false)}
 }
 return <section className="workspace-section grid gap-2">
  <h3>Cloudflare Turnstile</h3>
  <p>{es?"La clave secreta se guarda cifrada y no se devuelve.":"The secret is encrypted and never returned."}</p>
  <Button type="button" variant="outline" disabled={busy} onClick={()=>void load()}>{es?"Consultar configuración":"Load configuration"}</Button>
  <form className="workspace-form" onSubmit={save} key={JSON.stringify(config)}>
   <label>Site key<Input name="site_key" defaultValue={config?.site_key} required/></label>
   <label>Hostname<Input name="hostname" defaultValue={config?.hostname} required/></label>
   <label>Secret<Input name="secret" type="password" autoComplete="new-password" required/></label>
   <label><input name="enabled" type="checkbox" defaultChecked={config?.enabled}/> {es?"Activado":"Enabled"}</label>
   <Button type="submit" disabled={busy}>{es?"Guardar":"Save"}</Button>
  </form>
  <Button type="button" variant="outline" disabled={busy} onClick={async()=>{
   if(!window.confirm(es?"¿Eliminar configuración?":"Delete configuration?"))return;
   setBusy(true);setError(false);try{await api(base+"/integrations/turnstile","DELETE");setConfig(null);setStatus(es?"Eliminado":"Deleted")}catch{setError(true)}finally{setBusy(false)}
  }}>{es?"Eliminar configuración":"Delete configuration"}</Button>
  {error&&<p role="alert">{es?"No se pudo completar la operación.":"Operation failed."}</p>}
  {status&&<p role="status">{status}</p>}
 </section>;
}
export function ResourcesConsole({base}:{base:string}){
 const {i18n}=useTranslation();const es=i18n.language.startsWith("es");const t=(a:string,b:string)=>es?a:b;
 const [items,setItems]=useState<Asset[]>([]),[editing,setEditing]=useState<Asset|null>(null);
 const [revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const [url,setUrl]=useState(""),[loading,setLoading]=useState(true);
 const path=base+"/assets";
 useEffect(()=>{let live=true;setLoading(true);
  api<Asset[]>(path).then(v=>{if(live)setItems(v||[])}).catch(()=>{if(live)setError(true)})
   .finally(()=>{if(live)setLoading(false)});return()=>{live=false};
 },[path,revision]);
 async function run(fn:()=>Promise<void>){setBusy(true);setError(false);setUrl("");
  try{await fn()}catch{setError(true)}finally{setBusy(false)}
 }
 function upload(e:FormEvent<HTMLFormElement>){e.preventDefault();const form=e.currentTarget,f=new FormData(form),file=f.get("file");
  if(!(file instanceof File)||!file.size)return;
  void run(async()=>{const q=new URLSearchParams({name:String(f.get("name")||file.name),folder:String(f.get("folder")||"")});
   const r=await fetch(path+"?"+q,{method:"POST",credentials:"same-origin",headers:{"X-CSRF-Token":csrf(),"Content-Type":"application/octet-stream"},body:file,redirect:"error"});
   if(!r.ok)throw Error();form.reset();setRevision(v=>v+1)});
 }
 function move(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);if(!editing)return;
  void run(async()=>{await api(path+"/"+editing.id,"PATCH",Object.fromEntries(f));setEditing(null);setRevision(v=>v+1)});
 }
 return <div className="workspace-stack"><h1>{t("Recursos","Resources")}</h1>
  {error&&<p role="alert" className="error">{t("No se pudo completar la operación.","Operation failed.")}</p>}
  <section className="workspace-section"><h2>{t("Archivos","Assets")}</h2>
   <form className="workspace-form" onSubmit={upload}>
    <label>{t("Archivo","File")}<Input name="file" type="file" accept="image/png,image/jpeg,image/gif,image/webp,application/pdf" required/></label>
    <label>{t("Nombre opcional","Optional name")}<Input name="name"/></label>
    <label>{t("Carpeta opcional","Optional folder")}<Input name="folder"/></label>
    <Button disabled={busy}>{t("Subir archivo","Upload file")}</Button></form>
   {loading?<p role="status">{t("Cargando…","Loading…")}</p>:!items.length?<p>{t("Sin archivos.","No assets.")}</p>:
    items.map(a=><div key={a.id} className="workspace-row"><div><strong>{a.name}</strong><small>{a.folder} · {a.content_type} · {a.size_bytes} B</small></div>
     <div className="workspace-actions"><Button variant="outline" disabled={busy} onClick={()=>void run(async()=>{const r=await api<{url:string}>(path+"/"+a.id+"/url");setUrl(r.url)})}>{t("URL temporal","Signed URL")}</Button>
      <Button variant="outline" onClick={()=>setEditing(a)}>{t("Mover","Move")}</Button>
      <Button variant="ghost" disabled={busy} onClick={()=>{if(window.confirm(t("¿Eliminar archivo?","Delete asset?")))void run(async()=>{await api(path+"/"+a.id,"DELETE");setRevision(v=>v+1)})}}>{t("Eliminar","Delete")}</Button></div></div>)}
   {url&&<label>{t("URL temporal","Signed URL")}<Input readOnly value={url} onFocus={e=>e.currentTarget.select()}/></label>}
   {editing&&<form key={editing.id} className="workspace-form" onSubmit={move}>
    <label>{t("Nombre","Name")}<Input name="name" required defaultValue={editing.name}/></label>
    <label>{t("Carpeta","Folder")}<Input name="folder" defaultValue={editing.folder}/></label>
    <Button disabled={busy}>{t("Guardar","Save")}</Button><Button type="button" variant="outline" onClick={()=>setEditing(null)}>{t("Cancelar","Cancel")}</Button>
   </form>}
  </section>
  <TurnstileConsole base={base}/>
 </div>;
}
