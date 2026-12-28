import i18n from "./lib/i18n";
import {formatDateTime} from "./lib/date-time";
import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api } from "./lib/api";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { Textarea } from "./components/ui/textarea";
import { changeField, fields, newGroup, newRule, operators, valueFor, type Rule } from "./lib/segment-rules";

type Page<T> = { items: T[]; next_cursor: string };
type Segment = { id: string; name: string; rules: Rule };
type Contact = { id: string; email: string };
type List = { id: string; name: string };
export type CustomEvent = { id: string; contact_id: string; name: string; properties?: Record<string, unknown>; occurred_at: string; external_id?: string; goal?: {type:string;value?:number;currency?:string} };
const words = {
 es:{timelineTruncated:"Cronología o evaluación de segmentos limitada a 200 resultados.",timeline:"Cronología",segments:"Segmentos",events:"Eventos",name:"Nombre",rules:"Reglas",all:"Todas (AND)",any:"Alguna (OR)",add:"Añadir regla",group:"Añadir grupo",remove:"Eliminar",save:"Guardar",edit:"Editar",cancel:"Cancelar",preview:"Vista previa",count:"Contactos",members:"Miembros",more:"Cargar más",empty:"Sin resultados",loading:"Cargando…",error:"No se pudo completar la operación. Comprueba los datos y permisos.",confirm:"¿Eliminar segmento?",contact:"ID del contacto",record:"Registrar evento",external:"ID externo de deduplicación",date:"Fecha del evento",properties:"Propiedades JSON",goal:"Objetivo",value:"Valor",currency:"Moneda",field:"Campo",operator:"Operador",list:"Lista",event:"Evento / objetivo",windowDays:"Últimos días (1–365)",days:"Últimos días (opcional)",saved:"Guardado",type:"Tipo",choose:"Selecciona"},
 en:{timelineTruncated:"Timeline or segment evaluation limited to 200 results.",timeline:"Timeline",segments:"Segments",events:"Events",name:"Name",rules:"Rules",all:"All (AND)",any:"Any (OR)",add:"Add rule",group:"Add group",remove:"Delete",save:"Save",edit:"Edit",cancel:"Cancel",preview:"Preview",count:"Contacts",members:"Members",more:"Load more",empty:"No results",loading:"Loading…",error:"Operation failed. Check data and permissions.",confirm:"Delete segment?",contact:"Contact ID",record:"Record event",external:"External deduplication ID",date:"Event date",properties:"JSON properties",goal:"Goal",value:"Value",currency:"Currency",field:"Field",operator:"Operator",list:"List",event:"Event / goal",windowDays:"Last days (1–365)",days:"Last days (optional)",saved:"Saved",type:"Type",choose:"Select"}
};
function useWords() { const {i18n}=useTranslation(); return i18n.language.startsWith("es")?words.es:words.en; }
type Words = typeof words.es;
function RuleEditor({rule,onChange,onRemove,depth=0,lists,t}:{rule:Rule;onChange:(r:Rule)=>void;onRemove?:()=>void;depth?:number;lists:List[];t:Words}) {
 if(rule.rules) {
  const update=(i:number,r:Rule)=>onChange({...rule,rules:rule.rules!.map((x,n)=>n===i?r:x)});
  return <fieldset className="workspace-section grid gap-3"><legend>{t.rules}</legend>
   <div className="flex flex-wrap gap-2"><select aria-label={t.operator} value={rule.op} onChange={e=>onChange({...rule,op:e.target.value})}><option value="and">{t.all}</option><option value="or">{t.any}</option></select>
    {onRemove&&<Button type="button" variant="outline" onClick={onRemove}>{t.remove}</Button>}</div>
   {rule.rules.map((r,i)=><RuleEditor key={i} rule={r} depth={depth+1} lists={lists} t={t} onChange={x=>update(i,x)} onRemove={()=>onChange({...rule,rules:rule.rules!.filter((_,n)=>n!==i)})}/>)}
   <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={()=>onChange({...rule,rules:[...rule.rules!,newRule()]})}>{t.add}</Button>
    {depth<2&&<Button type="button" variant="outline" onClick={()=>onChange({...rule,rules:[...rule.rules!,newGroup()]})}>{t.group}</Button>}</div>
  </fieldset>;
 }
 const field=rule.field||"email";
 const isCustom=field.startsWith("custom.");
 const isDate=["created_at","updated_at","last_activity"].includes(field);
 const isActivity=["email_activity","web_pageview","web_conversion"].includes(field);
 const displayField=isCustom?"custom":field;
 const hasValue=!["exists","not_exists","subscribed"].includes(rule.op);
 const numeric=["gte","lte"].includes(rule.op)||typeof rule.value==="number";
 const boolean=typeof rule.value==="boolean";
 return <fieldset className="grid gap-2 border rounded-md p-3"><legend>{t.field}</legend>
  <div className="flex flex-wrap gap-3">
   <label>{t.field}<select value={displayField} onChange={e=>onChange(changeField(e.target.value==="custom"?"custom.key":e.target.value))}>{fields.map(f=><option key={f} value={f}>{f}</option>)}</select></label>
   <label>{t.operator}<select value={rule.op} onChange={e=>onChange({...rule,op:e.target.value,within_days:isActivity?rule.within_days:isDate&&e.target.value==="gte"?rule.within_days:undefined,value:["exists","not_exists","subscribed"].includes(e.target.value)||(isDate&&e.target.value==="gte"&&rule.within_days)?undefined:isDate?new Date().toISOString():valueFor(e.target.value,String(rule.value??""))})}>{operators(field).map(op=><option key={op}>{op}</option>)}</select></label>
  </div>
  {isCustom&&<label>Custom key<Input value={field.slice(7)} required onChange={e=>onChange({...rule,field:"custom."+e.target.value})}/></label>}
  {field==="list"&&<label>{t.list}<select required value={rule.list_id||""} onChange={e=>onChange({...rule,list_id:e.target.value})}><option value="">{t.choose}</option>{lists.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
  {field==="email_activity"&&<label>{t.event}<select required value={rule.event||"open"} onChange={e=>onChange({...rule,event:e.target.value})}>{["open","click","delivered","hard_bounce","transient_bounce","complaint","rejected","delayed"].map(v=><option key={v}>{v}</option>)}</select></label>}
  {(field==="web_pageview"||field==="web_conversion")&&<label>{t.event}<Input required value={rule.event||""} onChange={e=>onChange({...rule,event:e.target.value})}/></label>}
  {isActivity&&<label>{t.windowDays}<Input required type="number" min={1} max={365} value={rule.within_days??""} onChange={e=>onChange({...rule,within_days:e.target.value?Number(e.target.value):undefined})}/></label>}
  {(field==="event"||field.startsWith("rfm_"))&&<label>{t.event}<Input required value={rule.event||""} onChange={e=>onChange({...rule,event:e.target.value})}/></label>}
  {(field==="event"||field.startsWith("rfm_"))&&<label>{t.days}<Input type="number" min={1} max={36500} value={rule.within_days??""} onChange={e=>onChange({...rule,within_days:e.target.value?Number(e.target.value):undefined})}/></label>}
  {field==="rfm_monetary"&&<label>{t.currency}<Input required maxLength={3} value={rule.currency||""} onChange={e=>onChange({...rule,currency:e.target.value.toUpperCase()})}/></label>}
  {isCustom&&hasValue&&["eq","ne"].includes(rule.op)&&<label>{t.type}<select value={boolean?"boolean":numeric?"number":"text"} onChange={e=>onChange({...rule,value:e.target.value==="boolean"?false:e.target.value==="number"?0:""})}>
   <option value="text">Text</option><option value="number">Number</option><option value="boolean">Boolean</option></select></label>}
  {isDate&&rule.op==="gte"&&<label>{t.type}<select value={rule.within_days!==undefined?"relative":"absolute"} onChange={e=>onChange({...rule,within_days:e.target.value==="relative"?1:undefined,value:e.target.value==="relative"?undefined:new Date().toISOString()})}>
   <option value="absolute">RFC3339</option><option value="relative">{t.days}</option></select></label>}
  {isDate&&rule.within_days!==undefined&&<label>{t.days}<Input type="number" min={1} max={36500} required value={rule.within_days} onChange={e=>onChange({...rule,within_days:Number(e.target.value)})}/></label>}
  {hasValue&&field!=="list"&&!(isDate&&rule.within_days!==undefined)&&<label>{t.value}{boolean?<select value={String(rule.value)} onChange={e=>onChange({...rule,value:e.target.value==="true"})}><option value="true">true</option><option value="false">false</option></select>:
   <Input required type={numeric&&!isDate?"number":"text"} step="any" value={String(rule.value??"")} onChange={e=>onChange({...rule,value:isDate?e.target.value:numeric?Number(e.target.value):valueFor(rule.op,e.target.value)})}/>}</label>}
  {onRemove&&<Button type="button" variant="ghost" onClick={onRemove}>{t.remove}</Button>}
 </fieldset>;
}
export function SegmentConsole({base}:{base:string}) {
 const t=useWords();
 const [items,setItems]=useState<Segment[]>([]),[lists,setLists]=useState<List[]>([]),[cursor,setCursor]=useState("");
 const [editing,setEditing]=useState<string|null>(null),[name,setName]=useState(""),[rules,setRules]=useState<Rule>(newGroup);
 const [count,setCount]=useState<number|null>(null),[members,setMembers]=useState<Contact[]>([]),[memberCursor,setMemberCursor]=useState(""),[memberId,setMemberId]=useState("");
 const [revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(false),[loading,setLoading]=useState(true);
 useEffect(()=>{let live=true;setLoading(true);setError(false);
  Promise.all([api<Page<Segment>>(base+"/segments"),api<List[]>(base+"/lists").catch(()=>[])])
   .then(([s,l])=>{if(live){setItems(s.items);setCursor(s.next_cursor);setLists(l)}}).catch(()=>{if(live)setError(true)}).finally(()=>{if(live)setLoading(false)});
  return ()=>{live=false};
 },[base,revision]);
 async function run(fn:()=>Promise<void>){setBusy(true);setError(false);try{await fn()}catch{setError(true)}finally{setBusy(false)}}
 function reset(){setEditing(null);setName("");setRules(newGroup());setCount(null)}
 function save(e:FormEvent){e.preventDefault();void run(async()=>{
  await api(base+"/segments"+(editing?"/"+encodeURIComponent(editing):""),editing?"PUT":"POST",{name,rules});
  reset();setRevision(v=>v+1);
 })}
 function edit(s:Segment){setEditing(s.id);setName(s.name);setRules(s.rules);setCount(null)}
 function preview(){void run(async()=>{const p=await api<{count:number}>(base+"/segments/preview","POST",{rules});setCount(p.count)})}
 function showMembers(id:string,next=""){void run(async()=>{
  const p=await api<Page<Contact>>(base+"/segments/"+encodeURIComponent(id)+"/members"+(next?"?cursor="+encodeURIComponent(next):""));
  setMembers(next?[...members,...p.items]:p.items);setMemberId(id);setMemberCursor(p.next_cursor);
 })}
 function more(){void run(async()=>{const p=await api<Page<Segment>>(base+"/segments?cursor="+encodeURIComponent(cursor));setItems(v=>[...v,...p.items]);setCursor(p.next_cursor)})}
 return <div className="workspace-stack"><h1>{t.segments}</h1>{error&&<p role="alert" className="error">{t.error}</p>}
  <section className="workspace-section">{loading?<p>{t.loading}</p>:items.length===0?<p>{t.empty}</p>:items.map(s=><div key={s.id} className="flex flex-wrap items-center gap-2"><strong>{s.name}</strong>
   <Button variant="outline" disabled={busy} onClick={()=>edit(s)}>{t.edit}</Button>
   <Button variant="outline" disabled={busy} onClick={()=>showMembers(s.id)}>{t.members}</Button>
   <Button variant="ghost" disabled={busy} onClick={()=>{if(window.confirm(t.confirm))void run(async()=>{await api(base+"/segments/"+s.id,"DELETE");if(memberId===s.id){setMemberId("");setMembers([])}setRevision(v=>v+1);if(editing===s.id)reset()})}}>{t.remove}</Button></div>)}
   {cursor&&<Button variant="outline" disabled={busy} onClick={more}>{t.more}</Button>}</section>
  {memberId&&<section className="workspace-section"><h2>{t.members}</h2>{members.length?members.map(c=><p key={c.id}>{c.email} · {c.id}</p>):<p>{t.empty}</p>}
   {memberCursor&&<Button variant="outline" disabled={busy} onClick={()=>showMembers(memberId,memberCursor)}>{t.more}</Button>}</section>}
  <section className="workspace-section"><form className="grid gap-3" onSubmit={save}>
   <label>{t.name}<Input value={name} required maxLength={200} onChange={e=>setName(e.target.value)}/></label>
   <RuleEditor rule={rules} onChange={r=>{setRules(r);setCount(null)}} lists={lists} t={t}/>
   <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>{t.save}</Button>
    <Button type="button" variant="outline" disabled={busy} onClick={preview}>{t.preview}</Button>
    {editing&&<Button type="button" variant="ghost" onClick={reset}>{t.cancel}</Button>}</div>
   {count!==null&&<p role="status">{t.count}: {count}</p>}
  </form></section>
 </div>;
}
export function EventConsole({base}:{base:string}) {
 const t=useWords();
 const [contact,setContact]=useState(""),[events,setEvents]=useState<CustomEvent[]>([]),[cursor,setCursor]=useState("");
 const [error,setError]=useState(false),[busy,setBusy]=useState(false),[saved,setSaved]=useState(false),[loaded,setLoaded]=useState(false);
 async function load(next=""){if(!contact)return;setBusy(true);setError(false);try{
  const p=await api<Page<CustomEvent>>(base+"/contacts/"+encodeURIComponent(contact)+"/events"+(next?"?cursor="+encodeURIComponent(next):""));
  setEvents(next?[...events,...p.items]:p.items);setCursor(p.next_cursor);setLoaded(true);
 }catch{setError(true)}finally{setBusy(false)}}
 async function submit(e:FormEvent<HTMLFormElement>) {
  e.preventDefault();const f=new FormData(e.currentTarget);setError(false);setSaved(false);setBusy(true);
  try{
   const properties:unknown=JSON.parse(String(f.get("properties")||"{}"));
   if(!properties||typeof properties!=="object"||Array.isArray(properties))throw Error();
   const goalType=String(f.get("goal")||""),value=String(f.get("value")||""),currency=String(f.get("currency")||"");
   const date=String(f.get("date")||""),external=String(f.get("external")||"");
   if(goalType&&value&& !/^[A-Za-z]{3}$/.test(currency))throw Error();
   await api(base+"/events","POST",{contact_id:contact,name:f.get("name"),properties,...(date?{occurred_at:new Date(date).toISOString()}:{}),
    ...(external?{external_id:external}:{}),...(goalType?{goal:{type:goalType,...(value?{value:Number(value)}:{}),...(currency?{currency:currency.toUpperCase()}:{})}}:{})});
   setSaved(true);setLoaded(false);setEvents([]);setCursor("");
  }catch{setError(true)}finally{setBusy(false)}
 }
 return <div className="workspace-stack"><h1>{t.events}</h1>{error&&<p role="alert" className="error">{t.error}</p>}{saved&&<p role="status">{t.saved}</p>}
  <section className="workspace-section"><form className="workspace-form" onSubmit={submit}>
   <label>{t.contact}<Input required value={contact} onChange={e=>{setContact(e.target.value);setLoaded(false);setEvents([]);setCursor("")}}/></label>
   <label>{t.name}<Input name="name" required maxLength={200}/></label>
   <label>{t.external}<Input name="external"/></label><label>{t.date}<Input name="date" type="datetime-local"/></label>
   <label>{t.properties}<Textarea name="properties" defaultValue="{}"/></label>
   <label>{t.goal}<select name="goal"><option value="">—</option>{["purchase","subscription","lead","signup","booking","trial","other"].map(x=><option key={x}>{x}</option>)}</select></label>
   <label>{t.value}<Input name="value" type="number" step="any"/></label><label>{t.currency}<Input name="currency" maxLength={3}/></label>
   <Button disabled={busy}>{t.record}</Button><Button type="button" variant="outline" disabled={busy||!contact} onClick={()=>void load()}>{t.events}</Button>
  </form></section>
  {loaded&&<section className="workspace-section">{events.length?events.map(e=><p key={e.id}>{e.name} · {e.occurred_at} {e.goal?.type&&"· "+e.goal.type}</p>):<p>{t.empty}</p>}
   {cursor&&<Button variant="outline" disabled={busy} onClick={()=>void load(cursor)}>{t.more}</Button>}</section>}
 </div>;
}

export function ContactEventTimeline({activity,lists,truncated}:{truncated:boolean;activity:{kind:string;source:string;created_at:string;list_id?:string;segment_id?:string}[];lists:List[]}) {
 const t=useWords();
 return <section><h3>{t.timeline}</h3>
  {truncated&&<p role="status">{t.timelineTruncated}</p>}
  {!activity.length&&<p>{t.empty}</p>}
  {activity.map((e,i)=><p key={i}>{e.kind==="segment.membership.snapshot"?e.source+" · snapshot":e.kind} · {lists.find(l=>l.id===e.list_id)?.name||e.source} · <time dateTime={e.created_at}>{formatDateTime(e.created_at,i18n.language)}</time></p>)}
 </section>;
}
