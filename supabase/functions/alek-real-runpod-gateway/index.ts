import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.49.8';
const bucket='alek-real-renders';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const providerId=/^[a-zA-Z0-9_-]{5,150}$/;
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const allowed=['https://video.alek.best','https://alek-video-engine.vercel.app','https://alek-video-engine-alek17.vercel.app'];
 const headers={'content-type':'application/json','cache-control':'no-store','vary':'Origin','access-control-allow-origin':allowed.includes(origin)?origin:allowed[0],'access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'authorization,apikey,content-type'};
 const output=(v,s=200)=>new Response(JSON.stringify(v),{status:s,headers});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return output({error:'METHOD_NOT_ALLOWED'},405);
 try{
  const base=Deno.env.get('SUPABASE_URL'),pub=Deno.env.get('SUPABASE_ANON_KEY'),secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!base||!pub||!secret)return output({error:'BACKEND_NOT_CONFIGURED'},503);
  const bearer=req.headers.get('authorization')||'';
  if(!bearer.startsWith('Bearer '))return output({error:'AUTH_REQUIRED'},401);
  const auth=createClient(base,pub,{global:{headers:{Authorization:bearer}}});
  const {data:{user},error:authError}=await auth.auth.getUser();
  if(authError||!user)return output({error:'INVALID_AUTH'},401);
  const db=createClient(base,secret);
  const {data:profile,error:profileError}=await db.from('alek_real_profiles').select('role').eq('user_id',user.id).maybeSingle();
  if(profileError)return output({error:'PROFILE_UNAVAILABLE'},503);
  if(profile?.role!=='owner')return output({error:'OWNER_ONLY_PILOT'},403);
  let body;try{body=await req.json();}catch{return output({error:'INVALID_JSON'},400);}
  if(!body||typeof body!=='object'||Array.isArray(body))return output({error:'INVALID_JSON'},400);
  const action=body.action;
  const key=Deno.env.get('ALEK_RUNPOD_API_KEY')||'',id=Deno.env.get('ALEK_RUNPOD_ENDPOINT_ID')||'';
  const maxCost=Number(Deno.env.get('ALEK_RUNPOD_MAX_JOB_COST_CENTS')||'0');
  const configured=!!key&&providerId.test(id)&&id.length<=100&&Number.isInteger(maxCost)&&maxCost>0&&maxCost<=100000;
  const {data:settings,error:settingsError}=await db.from('alek_real_budget_settings').select('gpu_enabled,owner_enabled,daily_limit_cents,owner_monthly_limit_cents').eq('singleton',true).maybeSingle();
  if(settingsError)return output({error:'BUDGET_UNAVAILABLE'},503);
  const enabled=configured&&settings?.gpu_enabled===true&&settings?.owner_enabled===true&&(settings.daily_limit_cents||0)>=maxCost&&(settings.owner_monthly_limit_cents||0)>=maxCost;
  if(action==='status')return output({provider:'runpod',configured,enabled,pilot:'owner_only',max_job_cost_cents:configured?maxCost:0,clip_seconds:5,reason:!configured?'RUNPOD_SECRETS_MISSING':!enabled?'OWNER_BUDGET_DISABLED':'READY_FOR_OWNER_TEST'});
  if(action==='create'){
   const prompt=typeof body.prompt==='string'?body.prompt.trim():'';
   if(prompt.length<8||prompt.length>3000)return output({error:'INVALID_PROMPT'},422);
   if(body.duration_seconds!==5||!['16:9','9:16','1:1'].includes(body.aspect_ratio))return output({error:'UNSUPPORTED_WORKER_SETTINGS'},422);
   const {data:job,error}=await db.from('alek_real_video_jobs').insert({user_id:user.id,project_id:'owner-pilot',kind:'owner',status:'draft',prompt,duration_seconds:5,aspect_ratio:body.aspect_ratio}).select('id').single();
   if(error||!job)return output({error:'DRAFT_CREATE_FAILED'},503);
   return output({job_id:job.id,status:'draft'},201);
  }
  const jobId=body.job_id;
  if(typeof jobId!=='string'||!uuid.test(jobId))return output({error:'INVALID_JOB_ID'},422);
  const {data:job,error:jobError}=await db.from('alek_real_video_jobs').select('id,user_id,kind,status,prompt,duration_seconds,aspect_ratio,runpod_job_id,video_storage_path').eq('id',jobId).eq('user_id',user.id).maybeSingle();
  if(jobError||!job)return output({error:'JOB_NOT_FOUND'},404);
  if(action==='download'){
   if(job.status!=='completed'||!job.video_storage_path)return output({error:'VIDEO_NOT_READY'},409);
   const {data,error}=await db.storage.from(bucket).createSignedUrl(job.video_storage_path,300,{download:'ALEK-'+job.id+'.mp4'});
   if(error||!data?.signedUrl)return output({error:'DOWNLOAD_UNAVAILABLE'},503);
   return output({download_url:data.signedUrl});
  }
  if(action!=='start'&&action!=='poll')return output({error:'UNKNOWN_ACTION'},400);
  if(action==='start'&&!enabled)return output({error:'RUNPOD_NOT_ENABLED'},503);
  if(action==='poll'&&!configured)return output({error:'RUNPOD_NOT_CONFIGURED'},503);
  const api='https://api.runpod.ai/v2/'+id;
  if(action==='start'){
   if(job.status!=='draft')return output({error:'JOB_ALREADY_SUBMITTED'},409);
   if(job.kind!=='owner'||job.duration_seconds!==5||!['16:9','9:16','1:1'].includes(job.aspect_ratio))return output({error:'UNSUPPORTED_WORKER_SETTINGS'},422);
   const path=user.id+'/'+job.id+'.mp4';
   const {data:upload,error:uploadError}=await db.storage.from(bucket).createSignedUploadUrl(path);
   if(uploadError||!upload?.signedUrl)return output({error:'UPLOAD_URL_FAILED'},503);
   const {data:claimed,error:claimError}=await db.rpc('alek_real_claim_owner_runpod_job',{p_job_id:job.id,p_max_cost_cents:maxCost});
   if(claimError||!claimed){const code=claimError?.message||'CLAIM_FAILED';return output({error:/^[A-Z_]+$/.test(code)?code:'CLAIM_FAILED'},409);}
   let response;
   try{response=await fetch(api+'/run',{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},signal:AbortSignal.timeout(20000),body:JSON.stringify({input:{prompt:job.prompt,duration_seconds:5,aspect_ratio:job.aspect_ratio,upload_url:upload.signedUrl,job_id:job.id},policy:{executionTimeout:1800000,ttl:3600000}})});}
   catch{await db.from('alek_real_generation_events').insert({job_id:job.id,user_id:user.id,event_type:'queued',message:'Provider submission outcome unknown; manual reconciliation required.'});return output({error:'SUBMISSION_UNCONFIRMED'},502);}
   if(!response.ok){
    if(response.status<500)await db.from('alek_real_video_jobs').update({status:'failed'}).eq('id',job.id).eq('status','queued');
    return output({error:response.status>=500?'SUBMISSION_UNCONFIRMED':'RUNPOD_START_REJECTED'},502);
   }
   let data;try{data=await response.json();}catch{return output({error:'SUBMISSION_UNCONFIRMED'},502);}
   if(typeof data?.id!=='string'||!providerId.test(data.id))return output({error:'SUBMISSION_UNCONFIRMED'},502);
   const {data:updated,error:writeError}=await db.from('alek_real_video_jobs').update({runpod_job_id:data.id,runpod_submitted_at:new Date().toISOString(),video_storage_path:path,status:'running'}).eq('id',job.id).eq('user_id',user.id).eq('status','queued').select('id').maybeSingle();
   if(writeError||!updated)return output({error:'SUBMISSION_UNCONFIRMED'},502);
   return output({status:'running',job_id:job.id});
  }
  if(['completed','failed','cancelled'].includes(job.status))return output({status:job.status,job_id:job.id});
  if(!job.runpod_job_id||!providerId.test(job.runpod_job_id))return output({status:job.status,reason:job.status==='queued'?'SUBMISSION_UNCONFIRMED':'NOT_SUBMITTED',job_id:job.id});
  let state;
  try{const r=await fetch(api+'/status/'+job.runpod_job_id,{headers:{authorization:'Bearer '+key},signal:AbortSignal.timeout(12000)});if(!r.ok)return output({error:'RUNPOD_STATUS_UNAVAILABLE'},502);state=await r.json();}
  catch{return output({error:'RUNPOD_STATUS_UNAVAILABLE'},502);}
  if(state.status==='COMPLETED'){
   if(state.output?.ok!==true){await db.from('alek_real_video_jobs').update({status:'failed'}).eq('id',job.id).eq('status','running');return output({status:'failed',reason:'WORKER_OUTPUT_INVALID'});}
   if(!job.video_storage_path||job.video_storage_path!==user.id+'/'+job.id+'.mp4')return output({error:'STORAGE_PATH_INVALID'},503);
   const {data:files,error:storageError}=await db.storage.from(bucket).list(user.id,{search:job.id+'.mp4',limit:10});
   const file=files?.find(x=>x.name===job.id+'.mp4');
   if(storageError||!file||Number(file.metadata?.size)<1024||!file.metadata?.size)return output({status:'running',reason:'UPLOAD_NOT_VISIBLE'});
   const {data:done,error:saveError}=await db.from('alek_real_video_jobs').update({status:'completed',actual_cost_cents:null}).eq('id',job.id).eq('status','running').select('id').maybeSingle();
   if(saveError)return output({error:'SAVE_FAILED'},503);
   if(done)await db.from('alek_real_generation_events').insert({job_id:job.id,user_id:user.id,event_type:'completed',message:'RunPod MP4 uploaded; owner pilot.'});
   return output({status:'completed',job_id:job.id});
  }
  if(['FAILED','CANCELLED','TIMED_OUT'].includes(state.status)){
   await db.from('alek_real_video_jobs').update({status:'failed'}).eq('id',job.id).eq('status','running');
   return output({status:'failed',reason:'RUNPOD_JOB_FAILED'});
  }
  return output({status:'running',runpod_status:state.status||'UNKNOWN',job_id:job.id});
 }catch{return output({error:'SERVICE_UNAVAILABLE'},503);}
});
