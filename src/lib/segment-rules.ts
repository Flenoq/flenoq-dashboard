export type Rule = { op: string; field?: string; value?: string | number | boolean; list_id?: string; event?: string; within_days?: number; currency?: string; rules?: Rule[] };
export const fields = ["email","first_name","last_name","language","timezone","created_at","updated_at","last_activity","custom","list","event","email_activity","web_pageview","web_conversion","rfm_recency","rfm_frequency","rfm_monetary"] as const;
export function operators(field: string): string[] {
 if (["created_at","updated_at","last_activity"].includes(field)) return ["gte","lte","exists","not_exists"];
 if (["email_activity","web_pageview","web_conversion"].includes(field)) return ["exists","not_exists"];
 if (field === "list") return ["subscribed","not_exists"];
 if (field === "event") return ["exists","not_exists","gte","lte"];
 if (field.startsWith("rfm_")) return ["gte","lte"];
 if (field === "custom" || field.startsWith("custom.")) return ["eq","ne","contains","gte","lte","exists","not_exists"];
 return ["eq","ne","contains","exists","not_exists"];
}
export function newRule(): Rule { return {field:"email",op:"contains",value:""}; }
export function newGroup(): Rule { return {op:"and",rules:[newRule()]}; }
export function valueFor(op: string, value: string): string | number {
 return op === "gte" || op === "lte" ? Number(value) : value;
}
export function changeField(field: string): Rule {
 const op = operators(field)[0];
 if (["created_at","updated_at","last_activity"].includes(field)) return {field,op,value:new Date().toISOString()};
 if (["email_activity","web_pageview","web_conversion"].includes(field)) return {field,op,event:field==="email_activity"?"open":field==="web_pageview"?"/":"purchase",within_days:30};
 if (field === "list") return {field,op,list_id:""};
 if (field === "event") return {field,op,event:""};
 if (field.startsWith("rfm_")) return {field,op,value:0,event:"purchase",...(field==="rfm_monetary"?{currency:"EUR"}:{})};
 return {field,op,value:""};
}
