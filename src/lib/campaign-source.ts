export function campaignSourcePayload(name:string,url:string,token:string,clear:boolean):Record<string,string> {
 if(token&&clear)throw new Error("conflicting credential changes");
 const body:Record<string,string>={name,url};
 if(token||clear)body.bearer_token=clear?"":token;
 return body;
}
