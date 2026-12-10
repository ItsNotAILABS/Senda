import {useEffect,useState} from "react";
import {Code2,FolderOpen,GitBranch,Terminal,Play,Save,Download,Braces,ShieldCheck,Cloud,Coins,PanelRight,RefreshCw} from "lucide-react";
import {listStudioProjects,saveStudioProject,draftStudioCode,exportStudioSource,verifyStudioRelease,type StudioProject,type StudioProposal} from "@/lib/senda-studio.functions";
import type {StudioPath,StudioFiles} from "@/lib/senda-studio-policy.mjs";
const paths:StudioPath[]=["index.html","style.css","app.js"];
const blank=():StudioFiles=>({"index.html":"","style.css":"","app.js":""});
const btn="inline-flex items-center justify-center gap-2 rounded-md border border-white/10 px-3 py-2 text-xs font-medium hover:bg-white/10 disabled:opacity-40";
const primary=btn+" bg-[#caff49] text-black hover:bg-[#bde93f]";
const input="w-full rounded-md border border-white/10 bg-[#0b0e12] px-3 py-2 text-sm text-white";
function download(name:string,body:string){const a=document.createElement("a");const url=URL.createObjectURL(new Blob([body],{type:"application/json"}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function previewDocument(files:StudioFiles){
 const encode=(s:string)=>Array.from(new TextEncoder().encode(s),b=>String.fromCharCode(b)).join("");
 const css=btoa(encode(files["style.css"])),js=btoa(encode(files["app.js"]));
 // Explicit opt-in preview: opaque origin, no forms, popups or top-level navigation.
 return '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\' data:; script-src \'unsafe-inline\' data:; img-src data:; connect-src \'none\'; form-action \'none\'; base-uri \'none\'; frame-src \'none\'"><link rel="stylesheet" href="data:text/css;base64,'+css+'">'+files["index.html"]+'<script src="data:text/javascript;base64,'+js+'"></'+'script>';
}
export function SoftwareStudio(){
 const [projects,setProjects]=useState<StudioProject[]>([]),[slot,setSlot]=useState(1),[name,setName]=useState(""),[files,setFiles]=useState<StudioFiles>(blank),[rev,setRev]=useState(0);
 const [path,setPath]=useState<StudioPath>("index.html"),[task,setTask]=useState(""),[proposal,setProposal]=useState<StudioProposal|null>(null);
 const [tab,setTab]=useState<"agent"|"preview"|"release">("agent"),[preview,setPreview]=useState(""),[manifest,setManifest]=useState(""),[log,setLog]=useState<string[]>([]),[busy,setBusy]=useState(false),[dirty,setDirty]=useState(false);
 const note=(s:string)=>setLog(v=>[new Date().toISOString().slice(11,19)+"  "+s,...v].slice(0,20));
 async function run(fn:()=>Promise<void>){setBusy(true);try{await fn()}catch(e){note(e instanceof Error?e.message:"Request failed")}finally{setBusy(false)}}
 function select(s:number,rows=projects){const p=rows.find(x=>x.slot===s);setSlot(s);setName(p?.name??"");setFiles(p?.files??blank());setRev(p?.revision??0);setDirty(false);setProposal(null);setPreview("");setManifest("");}
 useEffect(()=>{let active=true;listStudioProjects().then(rows=>{if(active)setProjects(rows)}).catch(()=>{if(active)note("Sign in and configure durable PostgreSQL to save workspaces.")});return()=>{active=false}},[]);
 const saved=rev>0&&!dirty;
 return <section className="m-3 overflow-hidden rounded-xl border border-white/10 bg-[#090c10] text-white">
  <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#11151a] px-4 py-3">
   <div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl bg-[#caff49] text-black"><Braces size={22}/></div><div><p className="text-[10px] font-semibold tracking-[.22em] text-[#caff49]">SENDA / SOFTWARE</p><h1 className="text-xl font-semibold tracking-tight">Production Studio</h1></div></div>
   <div className="flex flex-wrap items-center gap-2"><span className="rounded-full border border-white/10 px-3 py-1 text-xs text-white/50">{dirty?"Unsaved changes":rev?"Revision "+rev:"New workspace"}</span><button className={btn} disabled={busy||dirty} onClick={()=>void run(async()=>{const rows=await listStudioProjects();setProjects(rows);select(slot,rows);note("Workspace refreshed")})}><RefreshCw size={13}/>Refresh</button><button className={primary} disabled={busy||!name.trim()} onClick={()=>void run(async()=>{const p=await saveStudioProject({data:{slot,name,files,expectedRevision:rev}});setProjects(v=>[...v.filter(x=>x.slot!==slot),p].sort((a,b)=>a.slot-b.slot));setRev(p.revision);setDirty(false);setProposal(null);note("Saved revision "+p.revision)})}><Save size={14}/>Save</button></div>
  </header>
  <div className="grid min-h-[640px] lg:grid-cols-[190px_minmax(0,1fr)_320px]">
   <aside className="space-y-4 border-b border-white/10 bg-[#0d1116] p-3 lg:border-b-0 lg:border-r">
    <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-white/45"><FolderOpen size={14}/>Workspaces</p>
    <select aria-label="Workspace slot" className={input} disabled={busy||dirty} value={slot} onChange={e=>select(Number(e.target.value))}>{Array.from({length:20},(_,i)=>i+1).map(s=><option key={s} value={s}>{projects.find(p=>p.slot===s)?.name??"New project "+s}</option>)}</select>
    <label className="block text-xs text-white/50">Project name<input className={input} value={name} disabled={busy} maxLength={80} onChange={e=>{setName(e.target.value);setDirty(true)}}/></label>
    {dirty&&<button className={btn} disabled={busy} onClick={()=>{if(window.confirm("Discard unsaved editor changes?"))select(slot)}}>Discard edits</button>}
    <p className="pt-3 text-[11px] font-semibold uppercase tracking-widest text-white/45">Source files</p>
    {paths.map(p=><button key={p} onClick={()=>setPath(p)} className={"flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm "+(path===p?"bg-white/10 text-[#caff49]":"text-white/60 hover:bg-white/5")}><Code2 size={14}/>{p}</button>)}
    <div className="border-t border-white/10 pt-3 text-xs leading-relaxed text-white/45">Static HTML/CSS/JS workspace. Server execution and private repository imports are not enabled.</div>
   </aside>
   <main className="flex min-w-0 flex-col">
    <div className="flex items-center justify-between border-b border-white/10 px-3 py-2"><span className="flex items-center gap-2 font-mono text-xs text-white/70"><Code2 size={14}/>{path}</span><button className={btn} disabled={busy} onClick={()=>{setPreview(previewDocument(files));setTab("preview");note("Opened isolated local preview")}}><Play size={13}/>Run preview</button></div>
    <div className="flex min-h-[420px] flex-1 overflow-hidden">
     <pre aria-hidden="true" className="w-10 shrink-0 select-none overflow-hidden border-r border-white/5 bg-[#0b0e12] p-2 text-right font-mono text-xs leading-6 text-white/25">{Array.from({length:Math.min(400,files[path].split("\n").length)},(_,i)=>i+1).join("\n")}</pre>
     <textarea aria-label={"Edit "+path} spellCheck={false} disabled={busy} value={files[path]} maxLength={24000} onChange={e=>{setFiles(v=>({...v,[path]:e.target.value}));setDirty(true);setProposal(null)}} className="min-w-0 flex-1 resize-none bg-[#090c10] p-2 font-mono text-xs leading-6 text-[#d4e5d8] outline-none"/>
    </div>
    <div className="min-h-32 border-t border-white/10 bg-[#0b0e12] p-3"><p className="mb-2 flex items-center gap-2 text-xs text-white/50"><Terminal size={14}/>Activity / receipts</p><div className="max-h-36 overflow-auto font-mono text-[11px] text-white/60">{log.length?log.map((l,i)=><p key={i} className="break-all py-0.5">{l}</p>):"No operations yet."}</div></div>
   </main>
   <aside className="min-w-0 border-t border-white/10 bg-[#0d1116] lg:border-l lg:border-t-0">
    <div className="flex gap-1 border-b border-white/10 p-2">{(["agent","preview","release"] as const).map(t=><button key={t} className={btn+(tab===t?" text-[#caff49] bg-white/5":" text-white/60")} onClick={()=>setTab(t)}>{t==="agent"?<PanelRight size={13}/>:t==="preview"?<Play size={13}/>:<Cloud size={13}/>} {t}</button>)}</div>
    {tab==="agent"&&<div className="space-y-3 p-3"><p className="text-sm font-semibold">Coding agent</p><p className="text-xs leading-relaxed text-white/50">Uses your saved revision to propose a replacement for the selected file. Review and apply before saving. No terminal or wallet authority.</p><textarea aria-label="Agent task" className={input+" min-h-28 resize-y"} value={task} disabled={busy} maxLength={1500} onChange={e=>setTask(e.target.value)} placeholder="Describe the code you want to build…"/><button className={primary+" w-full"} disabled={busy||!saved||task.trim().length<5} onClick={()=>void run(async()=>{setProposal(null);const p=await draftStudioCode({data:{slot,revision:rev,path,task}});setProposal(p);note("Model proposal received: "+p.id)})}>Generate code</button>{proposal&&<div className="space-y-2 rounded-lg border border-white/10 p-3"><p className="text-xs text-[#caff49]">{proposal.model} / {proposal.path}</p><p className="text-sm">{proposal.summary}</p><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all bg-black/30 p-2 text-[11px]">{proposal.replacement}</pre><button className={btn} disabled={busy||dirty||proposal.revision!==rev||proposal.slot!==slot} onClick={()=>{setFiles(v=>({...v,[proposal.path]:proposal.replacement}));setPath(proposal.path);setDirty(true);setProposal(null);note("Proposal applied to editor; save to persist")}}>Apply replacement</button></div>}</div>}
    {tab==="preview"&&<div className="space-y-2 p-3"><p className="text-xs text-white/50">Local isolated preview, not a deployment. Do not enter credentials into generated code.</p>{preview?<iframe title="Isolated source preview" sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={preview} className="h-[480px] w-full rounded-lg border border-white/10 bg-white"/>:<p className="text-xs text-white/50">Run preview to render current files.</p>}</div>}
    {tab==="release"&&<div className="space-y-3 p-3"><p className="flex items-center gap-2 text-sm font-semibold"><GitBranch size={16}/>Release control</p><button className={btn+" w-full"} disabled={busy||!saved} onClick={()=>void run(async()=>{const r=await exportStudioSource({data:{slot,revision:rev}});download("senda-project-"+slot+".json",JSON.stringify(r,null,2));note("Source export SHA-256 "+r.digest)})}><Download size={14}/>Export source bundle</button><label className="block text-xs text-white/50">GitHub release manifest<textarea className={input+" min-h-40 font-mono text-xs"} value={manifest} disabled={busy} maxLength={24000} onChange={e=>setManifest(e.target.value)} placeholder="Paste versioned release manifest JSON"/></label><button className={btn+" w-full"} disabled={busy||!saved||!manifest.trim()} onClick={()=>void run(async()=>{const r=await verifyStudioRelease({data:{slot,revision:rev,manifestJson:manifest}});note("GitHub source verified "+r.manifestHash+"; build and ownership unverified")})}><ShieldCheck size={14}/>Verify source release</button><a href="#venture-token-desk" className={btn+" w-full"}><Coins size={14}/>Open token issuance desk</a><p className="text-xs leading-relaxed text-white/45">Source export is not a deployment. Public deployment and mainnet issuance require separate provider and registry authorization.</p></div>}
   </aside>
  </div>
 </section>
}
