insert into public.alek_real_projects(id,label,owner_monthly_limit_cents) values('owner-pilot','Studio du propriétaire',0) on conflict(id) do nothing;
create or replace function public.alek_real_claim_owner_runpod_job(p_job_id uuid,p_max_cost_cents integer)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare v_user uuid; s public.alek_real_budget_settings%rowtype; daily_reserved bigint; monthly_reserved bigint;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
 if p_max_cost_cents is null or p_max_cost_cents<1 or p_max_cost_cents>100000 then raise exception 'INVALID_MAX_COST'; end if;
 perform pg_advisory_xact_lock(hashtext('alek_real_runpod_pilot'));
 select * into s from public.alek_real_budget_settings where singleton=true;
 if not coalesce(s.gpu_enabled,false) or not coalesce(s.owner_enabled,false) or coalesce(s.daily_limit_cents,0)<p_max_cost_cents or coalesce(s.owner_monthly_limit_cents,0)<p_max_cost_cents then raise exception 'OWNER_GPU_PILOT_DISABLED'; end if;
 select j.user_id into v_user from public.alek_real_video_jobs j where j.id=p_job_id and j.status='draft' and j.kind='owner' and j.project_id='owner-pilot' and j.duration_seconds=5 for update;
 if v_user is null then return false; end if;
 if not exists(select 1 from public.alek_real_profiles p where p.user_id=v_user and p.role='owner') then raise exception 'OWNER_ONLY'; end if;
 if exists(select 1 from public.alek_real_video_jobs where id<>p_job_id and status in('queued','running','reserved') and runpod_estimated_cost_cents>0) then raise exception 'ONE_GPU_JOB_AT_A_TIME'; end if;
 select coalesce(sum(runpod_estimated_cost_cents),0) into daily_reserved from public.alek_real_video_jobs where coalesce(runpod_submitted_at,created_at)>=date_trunc('day',now());
 select coalesce(sum(runpod_estimated_cost_cents),0) into monthly_reserved from public.alek_real_video_jobs where coalesce(runpod_submitted_at,created_at)>=date_trunc('month',now());
 if daily_reserved+p_max_cost_cents>s.daily_limit_cents then raise exception 'DAILY_BUDGET_LIMIT'; end if;
 if monthly_reserved+p_max_cost_cents>s.owner_monthly_limit_cents then raise exception 'MONTHLY_BUDGET_LIMIT'; end if;
 update public.alek_real_video_jobs set status='queued',runpod_estimated_cost_cents=p_max_cost_cents where id=p_job_id and status='draft';
 insert into public.alek_real_generation_events(job_id,user_id,event_type,message) values(p_job_id,v_user,'runpod_queued','Owner pilot; customer credits unchanged.');
 return true;
end $$;
revoke all on function public.alek_real_claim_owner_runpod_job(uuid,integer) from public,anon,authenticated;
grant execute on function public.alek_real_claim_owner_runpod_job(uuid,integer) to service_role;