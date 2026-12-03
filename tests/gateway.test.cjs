const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const userId='22222222-2222-4222-8222-222222222222',jobId='11111111-1111-4111-8111-111111111111';
function setup(opts={}){
 const mutations=[],fetches=[],requests=[];
 const job={id:jobId,user_id:userId,kind:'owner',status:'draft',prompt:'A Georgian shepherd carves wood',duration_seconds:5,aspect_ratio:'16:9',...opts.job};
 const settings={gpu_enabled:!!opts.enabled,owner_enabled:!!opts.enabled,daily_limit_cents:100,owner_monthly_limit_cents:100};
 const env={SUPABASE_URL:'https://test.supabase.co',SUPABASE_ANON_KEY:'test-public',SUPABASE_SERVICE_ROLE_KEY:'test-server',...(opts.configured?{ALEK_RUNPOD_API_KEY:'test-provider',ALEK_RUNPOD_ENDPOINT_ID:'test-endpoint',ALEK_RUNPOD_MAX_JOB_COST_CENTS:'10'}:{})};
 function query(table){let op='read',value;const q={select(){return q},eq(){return q},insert(v){op='insert';value=v;mutations.push({table,op,value:v});return q},update(v){op='update';value=v;mutations.push({table,op,value:v});return q},single:async()=>answer(),maybeSingle:async()=>answer(),then(a,b){return Promise.resolve(answer()).then(a,b)}};function answer(){if(table==='alek_real_profiles')return {data:{role:opts.role||'owner'},error:null};if(table==='alek_real_budget_settings')return {data:settings,error:null};if(table==='alek_real_video_jobs')return {data:op==='insert'?{id:jobId}:job,error:null};return {data:[],error:null}}return q;}
 const admin={from:query,rpc:async()=>({data:true,error:null}),storage:{from:()=>({createSignedUploadUrl:async()=>({data:{signedUrl:'https://test.supabase.co/upload/signed'},error:null}),createSignedUrl:async()=>({data:{signedUrl:'https://test.supabase.co/download/signed'},error:null}),list:async()=>({data:opts.file?[{name:jobId+'.mp4',metadata:{size:4096}}]:[],error:null})})}};
 const auth={auth:{getUser:async()=>({data:{user:opts.invalidAuth?null:{id:userId}},error:opts.invalidAuth?{message:'invalid'}:null})}};
 let handler;const context={Request,Response,URL,AbortSignal,console,Date,JSON,Number,Array,RegExp,Deno:{env:{get:k=>env[k]},serve:fn=>handler=fn},createClient:(_url,key)=>key==='test-public'?auth:admin,fetch:async(url,params)=>{fetches.push(url);if(params?.body)requests.push(JSON.parse(params.body));if(opts.transportError)throw Error('timeout');return new Response(JSON.stringify(url.endsWith('/run')?{id:'provider-job-12345'}:{status:'COMPLETED',output:{ok:true}}),{status:200})}};
 const path=opts.health?'../supabase/functions/alek-real-service-status/index.ts':'../supabase/functions/alek-real-runpod-gateway/index.ts';
 vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,path),'utf8').replace(/^import[^\n]+\n/,''),context);
 return{mutations,fetches,requests,run:async(body,headers={},method='POST')=>{const r=await handler(new Request('https://test/functions',{method,headers:{'content-type':'application/json',...(opts.noAuth?{}:{authorization:'Bearer test-user'}),...headers},...(method==='POST'?{body:JSON.stringify(body)}:{})}));return{status:r.status,data:r.status===204?null:await r.json(),headers:r.headers}}};
}
(async()=>{
 let t=setup({noAuth:true});assert.equal((await t.run({action:'status'})).status,401);assert.equal(t.fetches.length,0);
 t=setup({invalidAuth:true});assert.equal((await t.run({action:'status'})).status,401);
 t=setup({role:'customer'});assert.equal((await t.run({action:'status'})).status,403);
 t=setup();let r=await t.run({action:'status'});assert.equal(r.data.enabled,false);assert.equal(t.fetches.length,0);
 r=await t.run({action:'create',prompt:'bad',duration_seconds:5,aspect_ratio:'16:9'});assert.equal(r.status,422);
 r=await t.run({action:'create',prompt:'A Georgian shepherd carves wood',duration_seconds:10,aspect_ratio:'16:9'});assert.equal(r.status,422);
 r=await t.run({action:'create',prompt:'A Georgian shepherd carves wood',duration_seconds:5,aspect_ratio:'16:9'});assert.equal(r.status,201);const inserted=t.mutations.find(x=>x.table==='alek_real_video_jobs').value;assert.equal(inserted.kind,'owner');assert.equal(inserted.project_id,'owner-pilot');assert.equal(inserted.status,'draft');
 r=await t.run({action:'start',job_id:jobId});assert.equal(r.status,503);assert.equal(t.fetches.length,0);
 t=setup({configured:true,enabled:true});r=await t.run({action:'start',job_id:jobId});assert.equal(r.status,200);assert.equal(r.data.status,'running');assert.equal(t.requests[0].policy.executionTimeout,1800000);assert.equal(t.requests[0].policy.ttl,3600000);assert(t.mutations.some(x=>x.value.status==='running'));assert(!t.mutations.some(x=>x.value.status==='processing'));
 t=setup({configured:true,enabled:true,transportError:true});r=await t.run({action:'start',job_id:jobId});assert.equal(r.data.error,'SUBMISSION_UNCONFIRMED');assert(!t.mutations.some(x=>x.value.status==='failed'));
 t=setup({configured:true,enabled:true,job:{status:'running',runpod_job_id:'provider-job-12345',video_storage_path:userId+'/'+jobId+'.mp4'}});r=await t.run({action:'poll',job_id:jobId});assert.equal(r.data.status,'running');assert(!t.mutations.some(x=>x.value.status==='completed'));
 t=setup({configured:true,enabled:true,file:true,job:{status:'running',runpod_job_id:'provider-job-12345',video_storage_path:userId+'/'+jobId+'.mp4'}});r=await t.run({action:'poll',job_id:jobId});assert.equal(r.data.status,'completed');
 t=setup({health:true});r=await t.run(null,{},'GET');assert.equal(r.status,200);assert.equal(r.data.ready,false);assert.equal(r.data.credentials_present,false);
 t=setup({health:true,configured:true,enabled:true});r=await t.run(null,{origin:'https://video.alek.best'},'GET');assert.equal(r.data.ready,true);assert.equal(r.headers.get('access-control-allow-origin'),'https://video.alek.best');assert(!JSON.stringify(r.data).includes('test-provider'));
 console.log('Gateway and readiness: 14 meaningful cases passed.');
})();
