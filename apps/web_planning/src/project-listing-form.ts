import type { Environment } from './access';
import { exact, fail, UUID } from './contract';
import type { ListingMaterial } from './project-directory';

function publicationId(value:string,env:Environment):string|null {
  if(!value || UUID.test(value)) return value || null;
  try {
    const url=new URL(value,env.APP_ORIGIN);
    const match=url.pathname.match(/^\/public-requests\/([a-f0-9-]{36})(?:\.json)?$/);
    if(match && UUID.test(match[1]) && !url.username && !url.password && !url.search && !url.hash &&
      [env.APP_ORIGIN,env.PUBLIC_RECIPIENT_ORIGIN,env.PUBLIC_PROJECT_REQUEST_ORIGIN].includes(url.origin)) return match[1];
  } catch { /* Retain the input so the owner can correct the link. */ }
  return value;
}

export function listingSubmission(form:URLSearchParams,env:Environment):{revision:number;listing:ListingMaterial|null} {
  const fields=Object.fromEntries(form);
  if(Object.keys(fields).length!==form.size || !/^(0|[1-9]\d{0,15})$/.test(fields.revision)) fail('invalid_form');
  if(fields.action==='withdraw') {
    exact(fields,'csrf,revision,action');
    return {revision:Number(fields.revision),listing:null};
  }
  if(fields.action!=='save')fail('invalid_form');
  exact(fields,'csrf,revision,action,name,purpose,keywords,result_url,publication_id');
  return {revision:Number(fields.revision),listing:{
    name:fields.name,purpose:fields.purpose,keywords:fields.keywords,result_url:fields.result_url.trim()||null,
    publication_id:publicationId(fields.publication_id.trim(),env),
  }};
}

export function listingErrorMessage(code:string):string {
  switch(code) {
    case 'listing_changed': return 'The listing changed since you opened it. Review the current version before saving again.';
    case 'invalid_public_result': return 'Choose a public HTTPS result link or a published Augnes research example.';
    case 'invalid_listing_publication': return 'Choose a published request from this project, or leave the request field empty.';
    case 'public_material_not_publishable': return 'Remove private contact details, local paths or credentials before publishing.';
    default: return 'Review the public name, purpose, keywords and links before saving again.';
  }
}
