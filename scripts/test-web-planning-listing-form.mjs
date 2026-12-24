import assert from 'node:assert/strict';
import { listingSubmission } from '../apps/web_planning/src/project-listing-form.ts';
import { listingMaterial } from '../apps/web_planning/src/project-overview.ts';

export function checkListingForm(passed) {
  const env={APP_ORIGIN:'https://project.example.test'};
  const request='9ea7a1e0-0694-416b-a52f-4a87f8192b30';
  const controls={csrf:'fixture',revision:'7',action:'save'};
  const basic={name:'River pavilion',purpose:'Design for winter sun.',keywords:'balcony',result_url:'',
    publication_id:env.APP_ORIGIN+'/public-requests/'+request+'.json'};
  const submit=values=>listingSubmission(new URLSearchParams(values),env);
  const old={...basic,result_url:null,publication_id:request};
  assert.deepEqual(submit({...controls,...basic}),{revision:7,listing:old});
  assert.deepEqual(submit({...controls,action:'withdraw'}),{revision:7,listing:null});

  const text={goal:'',background:'',status:'',highlight:'',uncertainty:'',next_question:''};
  const emptyResource={id:'r2',kind:'evidence',label:'',url:'',format:'',version:'',terms:'',directions:''};
  const emptyEntry={title:'',date:'',question:'',work:'',observation:'',decision:'',limits:'',next_question:''};
  const row=(prefix,data)=>Object.fromEntries(Object.entries(data).map(([key,value])=>[prefix+'.'+key,value]));
  const spare={...controls,...basic,...text,...row('resource.1',emptyResource),...row('history.1',emptyEntry)};
  assert.deepEqual(submit(spare),{revision:7,listing:{...old,overview:null}});
  const plan={...emptyResource,id:'r9',label:'Plan',url:'https://public.example.test/p#plan'};
  const light={...emptyResource,id:'r5',label:'Winter study',kind:'data',url:'https://public.example.test/sun.csv',format:'CSV'};
  const entry={...emptyEntry,title:'Shorter overhang',date:'2026-11-01',observation:'More sun.\nTest glare.'};
  const fields={...spare,action:'preview',...row('resource.1',plan),...row('resource.2',light),...row('resource.3',emptyResource),
    ...row('history.1',entry),'history.1.observation':'More sun.\r\nTest glare.','history.1.link.r5':'1','history.1.link.r9':'1',
    ...row('history.2',emptyEntry)};
  const value=submit(fields);
  assert.deepEqual(value.listing,{...old,overview:{...text,resources:[plan,light],history:[{...entry,resources:['r9','r5']}]}});
  assert.deepEqual(submit({...fields,action:'save'}),value);
  assert.deepEqual(listingMaterial(value.listing,{env,unavailable:'refuse'}),value.listing);

  const focus={...fields,request_history:'2',history_request:request,'history.1.remove':'1','history.2.title':'Sun study'};
  const focused=submit(focus).listing;
  assert.equal(listingMaterial(focused).overview.history[0].request_focus,true);
  assert.throws(()=>listingMaterial({...focused,publication_id:null}),{code:'invalid_request_focus'});
  assert.throws(()=>submit({...focus,request_history:'3'}),{code:'invalid_form'});
  for(const edit of [{request_history:''},{publication_id:''},{history_request:'previous'}])
    assert.equal(submit({...focus,...edit}).listing.overview.history[0].request_focus,undefined);
  assert.deepEqual(submit({...focus,'history.2.remove':'1'}).listing.overview.history,[]);
  const described={...fields,'history.1.finding':'owner_checked','history.1.work':'Compared winter shadow lengths.'};
  assert.equal(listingMaterial(submit(described).listing).overview.history[0].finding,'owner_checked');
  assert.throws(()=>listingMaterial(submit({...described,'resource.1.remove':'1','resource.2.remove':'1'}).listing),
    {code:'missing_check_evidence'});
  const remove={...fields,'resource.1.remove':'1'};
  assert.deepEqual(submit(remove).listing.overview,{...text,resources:[light],history:[{...entry,resources:['r5']}]});
  assert.deepEqual(submit({...remove,'history.1.remove':'1'}).listing.overview,{...text,resources:[light],history:[]});
  const missing=submit({...spare,'history.1.title':'Needs a plan','history.1.link.r2':'1'});
  assert.throws(()=>listingMaterial(missing.listing),{code:'invalid_project_resource'});
  for(const extra of [{'resource.2.id':'r9'},{'history.1.link.r8':'1'},{'history.1.work_id':'private'},
    {'history.1.remove':'unknown'}, {action:'withdraw'}]) {
    assert.throws(()=>submit({...fields,...extra}),{code:'invalid_form'});
  }
  const duplicate=new URLSearchParams(fields);
  duplicate.append('action','save');
  assert.throws(()=>listingSubmission(duplicate,env),{code:'invalid_form'});
  passed('listing form: legacy submissions, preview parity, stable references, explicit removal and malformed controls');
}

if(import.meta.main)checkListingForm(console.log);
