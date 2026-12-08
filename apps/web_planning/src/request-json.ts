import { fail, Refusal, REQUEST_BYTES } from "./contract";

// RFC 9110 media types allow case-insensitive type/subtype and token/quoted parameters.
// Parameters, including charset, do not change JSON's strict UTF-8 decoding below.
const JSON_CONTENT_TYPE=/^[\t ]*application\/json[\t ]*(?:;[\t ]*(?:[!#$%&'*+.^_`|~0-9A-Za-z-]+=(?:[!#$%&'*+.^_`|~0-9A-Za-z-]+|"(?:[\t \x21\x23-\x5B\x5D-\x7E\x80-\xFF]|\\[\t \x21-\x7E\x80-\xFF])*")[\t ]*)?)*$/i;
export async function requestText(request:Request,limit:number) {
  const reader=request.body?.getReader(); if(!reader) fail("invalid_body");
  const declared=request.headers.get("content-length");
  if(declared!==null && Number(declared)>limit){await reader.cancel();fail("request_too_large",413);}
  const decoder=new TextDecoder("utf-8",{fatal:true}),parts:string[]=[];
  let length=0,pending="";
  try { for(;;) { const {done,value}=await reader.read(); if(done)break; length+=value.byteLength;
    if(length>limit) { await reader.cancel(); fail("request_too_large",413); }
    pending+=decoder.decode(value,{stream:true});
    if(pending.length>=65536){parts.push(pending);pending="";}
    }
    parts.push(pending+decoder.decode());return parts.join("");
  } catch(e) { if(e instanceof Refusal)throw e; fail("invalid_body"); }
}
export async function readJsonBody(request:Request,limit=REQUEST_BYTES) {
  if(!JSON_CONTENT_TYPE.test(request.headers.get("content-type")??"")) fail("json_required",415);
  const text=await requestText(request,limit);
  try {return JSON.parse(text);}catch{fail("invalid_body");}
}
