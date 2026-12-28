import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api } from "./lib/api";
import { formatDateTime } from "./lib/date-time";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";

type Endpoint = { id:string; url:string; kinds:string[]; enabled:boolean; created_at:string };
type Delivery = { id:string; kind:string; resource_id:string; occurred_at:string; attempts:number; status:string };
const kinds = ["message.queued","message.held","message.accepted","message.failed","message.unknown","message.discarded","delivery.delivered","delivery.hard_bounce","delivery.soft_bounce","delivery.complaint","automation.step"];

export function WebhooksConsole({base}:{base:string}) {
 const {i18n}=useTranslation(); const es=i18n.language.startsWith("es");
 const t=(a:string,b:string)=>es?a:b;
 const [items,setItems]=useState<Endpoint[]>([]),[editing,setEditing]=useState<Endpoint|"new"|null>(null);
 const [selected,setSelected]=useState(""),[deliveries,setDeliveries]=useState<Delivery[]>([]);
 const [secret,setSecret]=useState(""),[error,setError]=useState(false),[busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true),[revision,setRevision]=useState(0);
 useEffect(()=>{let live=true;setLoading(true);
  api<Endpoint[]>(base+"/webhooks").then(v=>{if(live)setItems(v||[])}).catch(()=>{if(live)setError(true)})
   .finally(()=>{if(live)setLoading(false)});return()=>{live=false};
 },[base,revision]);
 async function run(fn:()=>Promise<void>){setBusy(true);setError(false);setSecret("");
  try{await fn()}catch{setError(true)}finally{setBusy(false)}
 }
 function save(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);
  const body={url:f.get("url"),kinds:f.getAll("kind"),enabled:f.get("enabled")==="on"};
  void run(async()=>{const out=await api<{secret?:string}>(base+"/webhooks"+(editing&&editing!=="new"?"/"+editing.id:""),editing==="new"?"POST":"PUT",body);
   setSecret(out?.secret||"");setEditing(null);setRevision(v=>v+1)});
 }
 function action(item:Endpoint,op:"rotate"|"delete"|"deliveries"){
  if(op!=="deliveries"&&!window.confirm(op==="delete"?t("¿Eliminar este webhook?","Delete this webhook?"):t("¿Rotar el secreto? El anterior dejará de funcionar.","Rotate the secret? The old one will stop working.")))return;
  void run(async()=>{const path=base+"/webhooks/"+item.id;
   if(op==="deliveries"){const d=await api<Delivery[]>(path+"/deliveries");setDeliveries(d||[]);setSelected(item.id)}
   else {const out=await api<{secret?:string}>(path+(op==="rotate"?"/rotate":""),op==="rotate"?"POST":"DELETE");
    setSecret(out?.secret||"");setSelected("");setRevision(v=>v+1)}
  });
 }
 const current=editing&&editing!=="new"?editing:undefined;
 return <div className="workspace-stack">
  <div className="page-heading"><div><h1>Webhooks</h1><p>{t("Notificaciones firmadas de eventos del workspace.","Signed workspace event notifications.")}</p></div>
   <Button disabled={busy} onClick={()=>{setEditing("new");setSecret("");setError(false)}}>{t("Crear webhook","Create webhook")}</Button></div>
  {error&&<p role="alert" className="error">{t("No se pudo completar la operación. Comprueba los datos y permisos.","Operation failed. Check data and permissions.")}</p>}
  {secret&&<section className="workspace-section"><p>{t("Copia este secreto ahora; no se volverá a mostrar.","Copy this secret now; it will not be shown again.")}</p>
   <Input aria-label={t("Secreto del webhook","Webhook secret")} readOnly value={secret} onFocus={e=>e.currentTarget.select()}/>
   <Button variant="outline" onClick={()=>setSecret("")}>{t("Ocultar","Hide")}</Button></section>}
  {editing&&<section className="workspace-section"><h2>{current?t("Editar webhook","Edit webhook"):t("Nuevo webhook","New webhook")}</h2>
   <form className="workspace-form" key={current?.id||"new"} onSubmit={save}>
    <label>URL<Input name="url" type="url" required defaultValue={current?.url} placeholder="https://example.com/events"/></label>
    <fieldset><legend>{t("Eventos","Events")}</legend>{kinds.map(k=><label key={k}><input type="checkbox" name="kind" value={k} defaultChecked={current?.kinds.includes(k)}/> {k}</label>)}</fieldset>
    <label><input name="enabled" type="checkbox" defaultChecked={current?.enabled??true}/> {t("Activado","Enabled")}</label>
    <div className="workspace-actions"><Button disabled={busy}>{t("Guardar","Save")}</Button>
     <Button type="button" variant="outline" onClick={()=>setEditing(null)}>{t("Cancelar","Cancel")}</Button></div>
   </form></section>}
  <section className="workspace-section"><h2>{t("Endpoints","Endpoints")}</h2>
   {loading?<p role="status">{t("Cargando…","Loading…")}</p>:!items.length?<p>{t("No hay webhooks.","No webhooks.")}</p>:
    items.map(item=><div className="workspace-row" key={item.id}><div><strong>{item.url}</strong>
     <small>{item.enabled?t("Activo","Enabled"):t("Desactivado","Disabled")} · {item.kinds.join(", ")}</small></div>
     <div className="workspace-actions">
      <Button variant="outline" disabled={busy} onClick={()=>{setEditing(item);setSecret("")}}>{t("Editar","Edit")}</Button>
      <Button variant="outline" disabled={busy} onClick={()=>action(item,"deliveries")}>{t("Entregas","Deliveries")}</Button>
      <Button variant="outline" disabled={busy} onClick={()=>action(item,"rotate")}>{t("Rotar secreto","Rotate secret")}</Button>
      <Button variant="ghost" disabled={busy} onClick={()=>action(item,"delete")}>{t("Eliminar","Delete")}</Button>
     </div></div>)}
  </section>
  {selected&&<section className="workspace-section"><h2>{t("Entregas","Deliveries")}</h2>
   {!deliveries.length?<p>{t("Sin entregas.","No deliveries.")}</p>:deliveries.map(d=><div className="workspace-row" key={d.id}>
    <div>{d.kind} · {d.status}<small>{d.resource_id} · {formatDateTime(d.occurred_at,i18n.language)} · {t("Intentos","Attempts")}: {d.attempts}</small></div>
   </div>)}</section>}
 </div>;
}
