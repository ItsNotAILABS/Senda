#!/usr/bin/env python3
"""Local-only open-weight media runner. Explicit command; no server or remote execution."""
import argparse, json, pathlib, hashlib, time
def main():
 p=argparse.ArgumentParser();p.add_argument("job");p.add_argument("output");p.add_argument("--offline",action="store_true");a=p.parse_args()
 job=json.loads(pathlib.Path(a.job).read_text());kind=job.get("kind");prompt=job.get("prompt")
 if job.get("version")!=1 or kind not in ("image","video") or not isinstance(prompt,str) or not 1<=len(prompt)<=2000:raise SystemExit("Invalid job")
 target=pathlib.Path(a.output);ext=".png" if kind=="image" else ".mp4"
 if target.suffix.lower()!=ext or target.exists() or pathlib.Path(str(target)+".json").exists():raise SystemExit("Choose a new output with "+ext)
 import torch
 if not torch.cuda.is_available():raise SystemExit("CUDA GPU required for this media runner; text CPU runtime is separate")
 from diffusers import FluxPipeline, WanPipeline
 from diffusers.utils import export_to_video
 model="black-forest-labs/FLUX.1-schnell" if kind=="image" else "Wan-AI/Wan2.1-T2V-1.3B-Diffusers"
 seed=int(job.get("seed",42));generator=torch.Generator(device="cpu").manual_seed(seed)
 started=time.time()
 if kind=="image":
  pipe=FluxPipeline.from_pretrained(model,torch_dtype=torch.bfloat16,local_files_only=a.offline);pipe.enable_model_cpu_offload()
  result=pipe(prompt=prompt,height=512,width=512,num_inference_steps=4,guidance_scale=0.0,generator=generator).images[0];result.save(target)
 else:
  pipe=WanPipeline.from_pretrained(model,torch_dtype=torch.bfloat16,local_files_only=a.offline);pipe.enable_model_cpu_offload()
  frames=pipe(prompt=prompt,height=480,width=832,num_frames=33,num_inference_steps=25,guidance_scale=5.0,generator=generator).frames[0];export_to_video(frames,str(target),fps=16)
 data=target.read_bytes();receipt={"model":model,"kind":kind,"seed":seed,"elapsedSeconds":time.time()-started,"sha256":hashlib.sha256(data).hexdigest(),"bytes":len(data),"offlineRequested":a.offline}
 pathlib.Path(str(target)+".json").write_text(json.dumps(receipt,indent=2));print(json.dumps(receipt))
if __name__=="__main__":main()
