import {useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import {Button} from "./components/ui/button";

export function HealthConsole(){
 const {i18n}=useTranslation();const es=i18n.language.startsWith("es");
 const [checks,setChecks]=useState<Record<string,boolean>|null>(null),[revision,setRevision]=useState(0);
 useEffect(()=>{let live=true;setChecks(null);
  Promise.all(["live","ready"].map(async k=>{
   try{const r=await fetch("/health/"+k,{credentials:"same-origin",redirect:"error",cache:"no-store"});return [k,r.ok] as const}
   catch{return [k,false] as const}
  })).then(p=>{if(live)setChecks(Object.fromEntries(p))});
  return()=>{live=false};
 },[revision]);
 return <section className="workspace-section"><h2>{es?"Estado del servicio":"Service status"}</h2>
  {!checks?<p role="status">{es?"Comprobando…":"Checking…"}</p>:<ul>
   {Object.entries(checks).map(([k,ok])=><li key={k}>{k==="live"?(es?"Proceso":"Liveness"):(es?"Disponibilidad":"Readiness")}: {ok?(es?"Correcto":"Healthy"):(es?"No disponible":"Unavailable")}</li>)}
  </ul>}
  <Button variant="outline" onClick={()=>setRevision(v=>v+1)}>{es?"Actualizar":"Refresh"}</Button>
 </section>;
}
