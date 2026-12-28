import {useState,type FormEvent} from "react";
import {useTranslation} from "react-i18next";
import {api} from "./lib/api";
import {campaignSourcePayload} from "./lib/campaign-source";
import {Button} from "./components/ui/button";
import {Input} from "./components/ui/input";

export type CampaignSource={id:string;name:string;url:string;has_bearer:boolean;revision:number};
export function CampaignSources({base,sources,reload}:{base:string;sources:CampaignSource[];reload:()=>void}) {
 const {i18n}=useTranslation();const es=i18n.language.startsWith("es");const t=(a:string,b:string)=>es?a:b;
 const [editing,setEditing]=useState<CampaignSource|"new"|null>(null);
 const [busy,setBusy]=useState(false);const [error,setError]=useState("");
 const path=base+"/campaign-data-sources";
 async function save(e:FormEvent<HTMLFormElement>) {
  e.preventDefault();const form=e.currentTarget;const f=new FormData(form);
  const token=String(f.get("bearer")||"");const clear=f.get("clear")==="yes";
  if(token&&clear){setError(t("Elige sustituir o borrar la clave, no ambas.","Choose either replace or clear, not both."));return}
  const body=campaignSourcePayload(String(f.get("name")||""),String(f.get("url")||""),token,clear);
  setBusy(true);setError("");
  try {
   await api(path+(editing&&editing!=="new"?"/"+encodeURIComponent(editing.id):""),editing==="new"?"POST":"PUT",body);
   setEditing(null);reload();
  } catch {setError(t("No se pudo guardar la fuente. Si cambias la URL, sustituye o borra la clave.","Could not save source. If changing the URL, replace or clear its key."))}
  finally {const input=form.elements.namedItem("bearer");if(input instanceof HTMLInputElement)input.value="";setBusy(false)}
 }
 async function remove(id:string) {
  if(!window.confirm(t("¿Eliminar esta fuente?","Delete this source?")))return;
  setBusy(true);setError("");
  try{await api(path+"/"+encodeURIComponent(id),"DELETE");if(editing&&editing!=="new"&&editing.id===id)setEditing(null);reload()}
  catch{setError(t("No se pudo eliminar la fuente.","Could not delete source."))}finally{setBusy(false)}
 }
 const current=editing&&editing!=="new"?editing:null;
 return <section className="workspace-section">
  <h2>{t("Fuentes de datos de campaña","Campaign data sources")}</h2>
  {error&&<p role="alert" className="error">{error}</p>}
  {sources.map(s=><div key={s.id} className="workspace-form"><strong>{s.name}</strong>
   <span className="break-all">{s.url}</span><small>{s.has_bearer?t("Clave configurada","Key configured"):t("Sin clave","No key")}</small>
   <div className="workspace-actions"><Button type="button" variant="outline" disabled={busy} onClick={()=>{setError("");setEditing(s)}}>{t("Editar","Edit")}</Button>
    <Button type="button" variant="outline" disabled={busy} onClick={()=>void remove(s.id)}>{t("Eliminar","Delete")}</Button></div></div>)}
  {!sources.length&&<p>{t("Sin fuentes registradas.","No registered sources.")}</p>}
  {editing?<form key={current?.id||"new"} className="workspace-form" onSubmit={save}>
   <label>{t("Nombre","Name")}<Input name="name" required maxLength={120} defaultValue={current?.name}/></label>
   <label>URL HTTPS<Input name="url" type="url" required defaultValue={current?.url}/></label>
   <label>{t("Bearer (solo escritura; vacío conserva la clave)","Bearer (write-only; empty keeps current key)")}
    <Input name="bearer" type="password" autoComplete="new-password" maxLength={4096}/></label>
   {current?.has_bearer&&<label><input type="checkbox" name="clear" value="yes"/> {t("Eliminar clave guardada","Clear stored key")}</label>}
   <div className="workspace-actions"><Button disabled={busy}>{t("Guardar","Save")}</Button>
    <Button type="button" variant="outline" disabled={busy} onClick={()=>{setEditing(null);setError("")}}>{t("Cancelar","Cancel")}</Button></div>
  </form>:<Button type="button" disabled={busy} onClick={()=>{setError("");setEditing("new")}}>{t("Añadir fuente","Add source")}</Button>}
 </section>;
}
