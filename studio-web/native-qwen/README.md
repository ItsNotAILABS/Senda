# Ventures Sovereign Qwen execution chain

This is the native engine contribution to Ventures, separate from the existing browser WebLLM, desktop Ollama and receipt-only Solana paths. No ICP, Ollama, llama.cpp, ONNX, or hosted inference is used. The actual Qwen3 transformer executes in our C engine. Model weights are open Qwen checkpoints, not independently trained weights. The Python host binds our C ABI; Hugging Face is only an artifact origin and its tokenizer library is used for exact text encoding/decoding. The chain takes token IDs as its consensus input.

## Build

Linux x86-64, Python 3.12, C11 compiler and make:
```sh
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
make test
python get_model.py 4b checkpoint
python pack.py checkpoint qwen3-4b.vq --bits 4 > model-manifest.json
python runtime.py qwen3-4b.vq --tokens '[17,10,17,28]' --max-new 4
python runtime.py qwen3-4b.vq --tokenizer checkpoint/tokenizer.json --prompt 'What is two plus two?' --max-new 16
```
The 4B-Instruct-2507 source is ~8.05 GB BF16. The packed Q4 checkpoint is approximately 2.51 GB (decimal). Q8 is approximately 4.53 GB. Qwen3-8B is a compatible architecture target requiring ~16 GB BF16 and ~5 GB Q4, plus scratch and runtime memory; not a certified checkpoint. Choose enough storage. Neither weights nor keys are committed to Git. Preserve the upstream license and exact model revision; manifest records source and packed weight SHA-256s.

## Native compute

Packed VQW3-1 layout: little endian header, model dimensions, RMS epsilon and RoPE theta, then group-32 symmetric signed Q4/Q8 matrices, FP32 norm vectors. The packer reads BF16/F16/F32 SafeTensors directly and checks dimensions, offsets, duplicate tensors and finite values. All projections and embedding lookups use native quantized matrix code. Qwen3 computation includes pre-attention RMSNorm, grouped-query attention, per-head Q/K RMSNorm, split-half RoPE, causal softmax, persistent KV caches, SwiGLU MLP, residuals, final RMSNorm and tied or separate LM head. No training claim.

The C ABI has begin, bounded step, cursor, logits, and session lifetime. Each step does at most 256 projection rows or one other phase. A single attention head is still context-length work; an instruction-metered foreign VM would need smaller subdivisions. Prompt-only prefill skips the LM head. Context is capped at 32768 and combined KV allocation at 4 GiB. The C kernel currently uses IEEE float and platform libm; identical binary/platform identity is enforced by genesis, **not a cross-architecture consensus guarantee**. A canonical fixed-point or fully specified software-float implementation is needed before heterogeneous open-network consensus.

## Local native chain

A four-validator, 3-of-4 Ed25519 quorum commits actual model output token transitions. Every voting node runs the native model and checks the proposed token, previous block, height, mission cursor and resulting state digest. The model digest and engine identity are rooted in genesis; each validator has the actual weight file and computes locally. A recurring bounded mission carries prior output tokens as memory between turns. The local protocol uses deterministic greedy decoding. Every block is independently replayable. Genesis config is trusted and provisioned out of band. Start with a private test chain:

```sh
mkdir -p chains
# example token IDs for a short arithmetic prompt; use the official tokenizer for actual missions
printf '%s\n' '{"prompt":[17,10,17,28],"rounds":1,"max_new":2,"context":32,"stop":[151645,151643],"memory_tokens":0}' > mission.json
python chain.py init chains/test qwen3-4b.vq mission.json
python chain.py advance chains/test qwen3-4b.vq
python chain.py verify chains/test qwen3-4b.vq --genesis GENESIS_HASH_PRINTED_BY_INIT
```

For independent network replicas, create a **fresh** chain and move each bootstrap key into its own private node directory before any voting. Do not run both bootstrap and replica voters for the same key. Keep private keys and vote-lock databases durable and never copy or roll back live signing state.

```sh
python chain.py init chains/network qwen3-4b.vq mission.json
for i in 0 1 2 3; do python node.py replica chains/network "$i" "chains/node$i"; done
# In four separate terminals (or supervisor units):
python node.py serve chains/node0 qwen3-4b.vq --port 8600
python node.py serve chains/node1 qwen3-4b.vq --port 8601
python node.py serve chains/node2 qwen3-4b.vq --port 8602
python node.py serve chains/node3 qwen3-4b.vq --port 8603
# Coordinator runs until all bounded mission rounds are committed:
python node.py tick chains/network/genesis.json http://127.0.0.1:8600 http://127.0.0.1:8601 http://127.0.0.1:8602 http://127.0.0.1:8603 --run
```
The network can recover a lagging replica by validating and committing missing signed blocks. Validators persist one-vote locks and separate chain ledgers; incremental native KV cache is reconstructed on restart. The coordinator is replaceable, but there is no adversarial view-change or automatic leader election. Bind is loopback only; operators on separate hosts need authenticated private tunnels and independent key custody. No public network, payment, asset issuance, autonomous external shell or deployment action is enabled. This version has a fixed genesis mission and token memory, not a general multi-tenant agent market or indefinite onchain scheduling. Weights are consensus-pinned replicated files, not transported in blocks; a content-addressed consensus data-availability protocol is a next requirement.

## Evidence and boundaries

`make test` compares Q4 and Q8 native outputs with an independent NumPy full-sequence implementation, varies row budgets, checks invalid models and bounds, runs a four-process signed-quorum chain, and starts four independent loopback HTTP validators with separate ledgers, kills one, continues with three, then restores and catches up the fourth. These tests use synthetic tiny tensors exclusively for deterministic numerical/consensus validation; they are not model capability benchmarks. Real checkpoint evidence, when present, is recorded separately. No ICP or Solana deployment is implied.

Production path: real checkpoint logits vs a full-precision runtime on representative prompts; instruction and coding benchmarks; persist portable inference checkpoints; deterministic arithmetic specification and cross-platform replays; chunked weight availability/verified ingestion; signed mission creation, scheduling and scoped project intents; decentralized peer admission/view-change and fee/storage resource controls; independent multi-host deployment. External Git or cloud software deployment must go through its own scoped authorization and verified execution, not a model token by itself.
