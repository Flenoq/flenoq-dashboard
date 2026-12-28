import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "./lib/api";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { Textarea } from "./components/ui/textarea";

type Node = {type:string; next?:string; yes?:string; no?:string; seconds?:number; percent?:number; rule?:unknown; template_version?:string; list?:string; action?:string; webhook?:string; variables?:Record<string,string>};
type Flow = {name:string; trigger:{kind:string;name:string;mode:string};start:string;nodes:Record<string,Node>;exit_on_reply?:boolean};
const initial=():Flow=>({name:"",trigger:{kind:"contact",name:"profile.updated",mode:"once"},start:"stop",nodes:{stop:{type:"stop"}}});
const uuid=/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
export function AutomationBuilder({base,initialId=""}:{base:string;initialId?:string}){
 const {i18n}=useTranslation();const es=i18n.language.startsWith("es");
 const tr=(en:string,sp:string)=>es?sp:en;
 const [flow,setFlow]=useState<Flow>(initial),[id,setId]=useState(initialId),[selected,setSelected]=useState("stop");
 const [newKey,setNewKey]=useState(""),[newType,setNewType]=useState("wait"),[config,setConfig]=useState("{}");
 const [error,setError]=useState(false),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
 const node=flow.nodes[selected],keys=Object.keys(flow.nodes);
 function changeNode(n:Node){setFlow(f=>({...f,nodes:{...f.nodes,[selected]:n}}))}
 function committed():Flow {
  if(!node||(node.type!=="condition"&&node.type!=="send"))return flow;
  const value=JSON.parse(config);
  return {...flow,nodes:{...flow.nodes,[selected]:{...node,[node.type==="condition"?"rule":"variables"]:value}}};
 }
 function choose(k:string){
  try{const next=committed();setFlow(next);setSelected(k);const n=next.nodes[k];setConfig(JSON.stringify(n.rule||n.variables||{},null,2));setError(false)}
  catch{setError(true)}
 }
 function add(){
  if(!/^[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/.test(newKey)||flow.nodes[newKey]||keys.length>=50){setError(true);return}
  const n:Node={type:newType};
  if(newType==="wait")n.seconds=60;
  if(newType==="split")n.percent=50;
  if(newType==="list")n.action="subscribed";
  try{const next=committed();setFlow({...next,nodes:{...next.nodes,[newKey]:n}});setSelected(newKey);setConfig("{}");setNewKey("");setError(false)}catch{setError(true)}
 }
 function remove(){
  if(keys.length<=1)return;
  const nodes={...flow.nodes};delete nodes[selected];
  for(const [k,n] of Object.entries(nodes)){nodes[k]={...n};for(const edge of ["next","yes","no"] as const)if(n[edge]===selected)delete nodes[k][edge]}
  const first=Object.keys(nodes)[0];setFlow({...flow,nodes,start:flow.start===selected?first:flow.start});setSelected(first);setConfig(JSON.stringify(nodes[first].rule||nodes[first].variables||{},null,2));
 }
 async function load(){
  setError(false);setStatus("");setBusy(true);
  try{
   if(!uuid.test(id))throw Error();
   const out=await api<{definition:Flow}>(base+"/automations/"+id);
   setFlow(out.definition);const first=out.definition.start;setSelected(first);setConfig(JSON.stringify(out.definition.nodes[first].rule||out.definition.nodes[first].variables||{},null,2));
  }catch{setError(true)}finally{setBusy(false)}
 }
 useEffect(()=>{if(initialId)void load()},[initialId]);
 async function save(){
  setError(false);setStatus("");setBusy(true);
  try{
   const next=committed();
   if(id&&!uuid.test(id))throw Error();
   const out=await api<{id:string}>(base+"/automations"+(id?"/"+id:""),id?"PUT":"POST",next);
   setFlow(next);setId(out.id);setStatus(tr("Saved; new flows start paused.","Guardado; los flujos nuevos empiezan pausados."));
  }catch{setError(true)}finally{setBusy(false)}
 }
 const edge=(field:"next"|"yes"|"no")=><label>{field}<select value={node?.[field]||""} onChange={e=>changeNode({...node,[field]:e.target.value})}>
   <option value="">—</option>{keys.map(k=><option key={k}>{k}</option>)}</select></label>;
 return <section className="workspace-section grid gap-3">
  <h3>{tr("Automation graph builder","Constructor de flujos")}</h3>
  <div className="workspace-form"><label>Flow ID<Input value={id} onChange={e=>setId(e.target.value)}/></label>
   <Button type="button" variant="outline" disabled={busy} onClick={()=>void load()}>{tr("Load","Cargar")}</Button>
   <Button type="button" variant="outline" onClick={()=>{setId("");setFlow(initial());setSelected("stop");setConfig("{}");setStatus("");setError(false)}}>{tr("New","Nuevo")}</Button></div>
  <label>{tr("Name","Nombre")}<Input value={flow.name} onChange={e=>setFlow({...flow,name:e.target.value})}/></label>
  <label>{tr("Trigger","Disparador")}<select value={flow.trigger.kind} onChange={e=>setFlow({...flow,trigger:{...flow.trigger,kind:e.target.value}})}>
   {["contact","list","event","segment","email"].map(k=><option key={k}>{k}</option>)}</select></label>
  <label>{tr("Trigger name or ID","Nombre o ID del disparador")}<Input value={flow.trigger.name} onChange={e=>setFlow({...flow,trigger:{...flow.trigger,name:e.target.value}})}/></label>
  <label>{tr("Frequency","Frecuencia")}<select value={flow.trigger.mode} onChange={e=>setFlow({...flow,trigger:{...flow.trigger,mode:e.target.value}})}>
   <option>once</option><option>every</option></select></label>
  <label><input type="checkbox" checked={!!flow.exit_on_reply} onChange={e=>setFlow({...flow,exit_on_reply:e.target.checked})}/> {tr("Exit on reply","Salir al responder")}</label>
  <label>{tr("Start node","Nodo inicial")}<select value={flow.start} onChange={e=>setFlow({...flow,start:e.target.value})}>{keys.map(k=><option key={k}>{k}</option>)}</select></label>
  <div aria-label={tr("Flow graph","Grafo del flujo")} className="grid gap-2">
   {keys.map(k=><Button key={k} type="button" variant={k===selected?"default":"outline"} onClick={()=>choose(k)}>
    {k} · {flow.nodes[k].type} → {[flow.nodes[k].next,flow.nodes[k].yes,flow.nodes[k].no].filter(Boolean).join(" / ")||"—"}
   </Button>)}
  </div>
  <div className="workspace-form">
   <label>ID<Input value={newKey} onChange={e=>setNewKey(e.target.value)}/></label>
   <select value={newType} onChange={e=>setNewType(e.target.value)}>{["wait","condition","split","send","list","webhook","stop"].map(k=><option key={k}>{k}</option>)}</select>
   <Button type="button" onClick={add}>{tr("Add node","Añadir nodo")}</Button>
  </div>
  {node&&<div className="workspace-form">
   {["wait","send","list","webhook"].includes(node.type)&&edge("next")}
   {["condition","split"].includes(node.type)&&<>{edge("yes")}{edge("no")}</>}
   {node.type==="wait"&&<label>{tr("Seconds","Segundos")}<Input type="number" value={node.seconds||""} onChange={e=>changeNode({...node,seconds:Number(e.target.value)})}/></label>}
   {node.type==="split"&&<label>%<Input type="number" value={node.percent||""} onChange={e=>changeNode({...node,percent:Number(e.target.value)})}/></label>}
   {node.type==="send"&&<label>Template version UUID<Input value={node.template_version||""} onChange={e=>changeNode({...node,template_version:e.target.value})}/></label>}
   {["send","list"].includes(node.type)&&<label>List UUID<Input value={node.list||""} onChange={e=>changeNode({...node,list:e.target.value})}/></label>}
   {node.type==="list"&&<label>Action<select value={node.action} onChange={e=>changeNode({...node,action:e.target.value})}><option>subscribed</option><option>unsubscribed</option></select></label>}
   {node.type==="webhook"&&<label>Webhook UUID<Input value={node.webhook||""} onChange={e=>changeNode({...node,webhook:e.target.value})}/></label>}
   {["condition","send"].includes(node.type)&&<label>JSON ({node.type==="condition"?"rule":"variables"})<Textarea value={config} onChange={e=>setConfig(e.target.value)}/></label>}
   <Button type="button" variant="outline" onClick={remove}>{tr("Remove node","Eliminar nodo")}</Button>
  </div>}
  <Button type="button" disabled={busy} onClick={()=>void save()}>{tr("Save version","Guardar versión")}</Button>
  {error&&<p role="alert">{tr("Invalid graph or operation failed.","Grafo inválido u operación fallida.")}</p>}
  {status&&<p role="status">{status}</p>}
 </section>;
}
