import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.49.8';
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const allowed=['https://video.alek.best','https://alek-video-engine.vercel.app','https://alek-video-engine-alek17.vercel.app'];
 const headers={'content-type':'application/json','cache-control':'no-store','vary':'Origin','access-control-allow-origin':allowed.includes(origin)?origin:allowed[0],'access-control-allow-methods':'GET,OPTIONS','access-control-allow-headers':'apikey,authorization,content-type'};
 const output=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='GET')return output({error:'METHOD_NOT_ALLOWED'},405);
 try{
  const base=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!base||!service)return output({ready:false,reason:'BACKEND_NOT_CONFIGURED'},503);
  const db=createClient(base,service);
  const {data:settings,error}=await db.from('alek_real_budget_settings').select('gpu_enabled,owner_enabled,daily_limit_cents,owner_monthly_limit_cents').eq('singleton',true).maybeSingle();
  if(error)throw error;
  const key=Deno.env.get('ALEK_RUNPOD_API_KEY')||'',id=Deno.env.get('ALEK_RUNPOD_ENDPOINT_ID')||'';
  const cap=Number(Deno.env.get('ALEK_RUNPOD_MAX_JOB_COST_CENTS')||'0');
  const credentials_present=!!key,endpoint_configured=/^[a-zA-Z0-9_-]{5,100}$/.test(id);
  const cost_configured=Number.isInteger(cap)&&cap>0&&cap<=100000;
  const budget_enabled=settings?.gpu_enabled===true&&settings?.owner_enabled===true&&cost_configured&&settings.daily_limit_cents>=cap&&settings.owner_monthly_limit_cents>=cap;
  return output({service:'ALEK REAL',provider:'runpod',credentials_present,endpoint_configured,cost_configured,budget_enabled,ready:credentials_present&&endpoint_configured&&budget_enabled,pilot:'owner_only',clip_seconds:5,features:{storyboard:true,text_to_video:true,image_to_video:false,audio:false},checked_at:new Date().toISOString()});
 }catch{return output({ready:false,reason:'STATUS_UNAVAILABLE'},503);}
});
