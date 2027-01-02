import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const cors={"Access-Control-Allow-Origin":"https://nexbit-technology-preview.pages.dev","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS"};
const ADMIN="shamteally03@gmail.com", API="https://api.dev.runwayml.com", VERSION="2024-11-06";
const RATIOS=new Set(["1920:1080","1080:1920","1024:1024","1280:720","720:1280"]);
function out(body:Record<string,unknown>,status=200){return new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});}
function configured(modern:string,legacy:string){const raw=Deno.env.get(modern)||"";if(raw){try{const p=JSON.parse(raw);if(typeof p?.default==="string")return p.default;}catch{}}return Deno.env.get(legacy)||"";}
async function rest(url:string,key:string,path:string,init:RequestInit={}){return await fetch(url+"/rest/v1/"+path,{...init,headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",...(init.headers||{})},signal:AbortSignal.timeout(15000)});}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return out({success:false,error:"Method not allowed."},405);
 try{
  const url=Deno.env.get("SUPABASE_URL")||"",anon=configured("SUPABASE_PUBLISHABLE_KEYS","SUPABASE_ANON_KEY"),service=configured("SUPABASE_SECRET_KEYS","SUPABASE_SERVICE_ROLE_KEY"),runway=Deno.env.get("RUNWAY_API_SECRET")||"";
  if(!url||!anon||!service)return out({success:false,error:"Server authentication configuration is unavailable."},503);
  const jwt=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
  if(!jwt)return out({success:false,error:"Authentication required."},401);
  const auth=await fetch(url+"/auth/v1/user",{headers:{apikey:anon,Authorization:"Bearer "+jwt},signal:AbortSignal.timeout(10000)});
  if(!auth.ok)return out({success:false,error:"Invalid session."},401);
  const user=await auth.json();if(String(user.email||"").toLowerCase()!==ADMIN)return out({success:false,error:"Admin access only."},403);
  const body=await req.json().catch(()=>({}));
  if(body.action==="generate"){
   if(!runway)return out({success:false,error:"Runway API is not configured. Add RUNWAY_API_SECRET to Supabase Edge Function secrets."},503);
   const projectId=String(body.project_id||""),prompt=typeof body.prompt==="string"?body.prompt.trim():"",ratio=typeof body.ratio==="string"?body.ratio:"1920:1080";
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId))return out({success:false,error:"Select a valid project."},400);
   if(prompt.length<20||prompt.length>10000)return out({success:false,error:"Prompt must contain 20–10,000 characters."},400);
   if(!RATIOS.has(ratio))return out({success:false,error:"Unsupported image ratio."},400);
   const recent=await rest(url,service,"design_generation_jobs?created_by=eq."+encodeURIComponent(user.id)+"&created_at=gte."+encodeURIComponent(new Date(Date.now()-3600000).toISOString())+"&select=id&limit=6");
   if(!recent.ok)return out({success:false,error:"Could not verify generation rate limit."},503);
   if((await recent.json()).length>=5)return out({success:false,error:"Maximum 5 generation requests per admin per hour."},429);
   const project=await rest(url,service,"projects?id=eq."+encodeURIComponent(projectId)+"&select=id&limit=1");
   if(!project.ok||(await project.json()).length!==1)return out({success:false,error:"Project not found."},404);
   const provider=await fetch(API+"/v1/text_to_image",{method:"POST",headers:{"Authorization":"Bearer "+runway,"X-Runway-Version":VERSION,"Content-Type":"application/json"},body:JSON.stringify({model:"gen4_image",ratio,promptText:prompt}),signal:AbortSignal.timeout(30000)});
   const task=await provider.json().catch(()=>({}));if(!provider.ok||typeof task.id!=="string")return out({success:false,error:"Runway rejected the generation request.",provider_status:provider.status},502);
   const save=await rest(url,service,"design_generation_jobs",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({project_id:projectId,created_by:user.id,prompt,model:"gen4_image",ratio,runway_task_id:task.id,status:"submitted"})});
   if(!save.ok)return out({success:false,error:"Runway task started but the job record could not be saved. Contact NexBit admin.",task_id:task.id},500);
   return out({success:true,job:(await save.json())[0]},202);
  }
  if(body.action==="poll"){
   if(!runway)return out({success:false,error:"Runway API is not configured."},503);
   const id=String(body.job_id||"");if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return out({success:false,error:"A valid job_id is required."},400);
   const lookup=await rest(url,service,"design_generation_jobs?id=eq."+encodeURIComponent(id)+"&select=id,runway_task_id&limit=1");
   if(!lookup.ok)return out({success:false,error:"Could not read generation job."},503);
   const jobs=await lookup.json();if(!jobs.length||!jobs[0].runway_task_id)return out({success:false,error:"Generation job not found."},404);
   const provider=await fetch(API+"/v1/tasks/"+encodeURIComponent(jobs[0].runway_task_id),{headers:{"Authorization":"Bearer "+runway,"X-Runway-Version":VERSION},signal:AbortSignal.timeout(15000)});
   const task=await provider.json().catch(()=>({}));if(!provider.ok)return out({success:false,error:"Could not retrieve provider task status."},502);
   const status=task.status==="SUCCEEDED"?"succeeded":task.status==="FAILED"||task.status==="CANCELED"?"failed":"processing";
   const outputUrl=status==="succeeded"&&Array.isArray(task.output)&&typeof task.output[0]==="string"?task.output[0]:null;
   const update=await rest(url,service,"design_generation_jobs?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({status,output_url:outputUrl,error_code:status==="failed"?"provider_task_failed":null,updated_at:new Date().toISOString()})});
   if(!update.ok)return out({success:false,error:"Could not update job status."},503);
   return out({success:true,job:(await update.json())[0],provider_status:task.status});
  }
  return out({success:false,error:"Unsupported action."},400);
 }catch(e){console.error("Design generation error",e instanceof Error?e.message:"unknown");return out({success:false,error:"Design generation request failed."},500);}
});