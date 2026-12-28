export type RetentionMode="inherit"|"disabled"|"override";

// A custom policy must never silently become disabled due to an empty input.
export function retentionValue(mode:RetentionMode,raw:string):{days:number|null;inherit:boolean} {
 if(mode==="inherit")return {days:null,inherit:true};
 if(mode==="disabled")return {days:null,inherit:false};
 const text=raw.trim();
 if(!text)throw new Error("custom retention days required");
 const days=Number(text);
 if(!Number.isInteger(days)||days<1||days>3650)throw new Error("invalid retention days");
 return {days,inherit:false};
}
