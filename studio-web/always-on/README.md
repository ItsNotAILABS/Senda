# Ventures Always-On Agent Worker
Single-operator host service, built on the existing desktop Ollama runtime and engineering harness. Local inference; Solana devnet is an optional operator-authorized receipt commitment, NOT on-chain LLM inference or proof of correct inference. No transaction is created or broadcast by the agent. No new Solana program is deployed. No mainnet support.

## Install and run
Node 22.16+ (node:sqlite is experimental in Node 22), local Ollama, and a dedicated persistent host. Clone the Ventures transfer branch; use studio-web/always-on. Set VENTURES_QUEUE_DB to an absolute SQLite path inside a private persistent directory (chmod 700, umask 077), VENTURES_PROJECT_ROOT to the approved source folder. All workers sharing a database MUST use the same approved source folder and configuration. The current queue is for one machine and a local disk, not NFS/multi-host.
Pull a supported model with Ollama (e.g. qwen2.5-coder:3b); inspect /api/tags at 127.0.0.1:11434 and copy the exact installed model digest. Submit a JSON file containing id (unique caller-chosen), objective (5-4000 chars), model (exact tag), modelDigest (64 hex chars or sha256 prefix), deadline (Unix milliseconds within next 24 hours). Commands:
    node worker.cjs submit mission.json
    node worker.cjs run
    node worker.cjs status MISSION_ID
    node worker.cjs cancel MISSION_ID
The worker is sequential, checks model digest before and after each mission, renews its lease every 15 seconds, limits mission execution to five minutes and three attempts, and requires a structured final result. The existing harness permits read/search/proposals only, no auto apply, no shell, no payment. Output and source stay on host. Use a dedicated OS user with read-only repository access; repository content and model output are untrusted. A worker must actually remain running, powered and connected to its local Ollama service. The example systemd service restarts the worker; adapt paths and install only with operator consent. Desktop/mobile browsers are not required.

## Devnet anchoring
Install pinned dependencies in this directory using npm install (lockfile not yet certified). Set VENTURES_DEVNET_KEYPAIR locally to an absolute path of a private funded devnet keypair, never paste it into chat or expose it to the worker. Use the separate operator process:
    node anchor.cjs prepare MISSION_ID
    node anchor.cjs publish MISSION_ID
    node anchor.cjs status MISSION_ID
Prepare stores a signed memo-only transaction before publication, with a 10,000 devnet lamport fee cap. The same signed transaction is reused; expired or ambiguous transactions require operator reconciliation, not automatic re-signing. No result text or prompt is posted, only receipt SHA-256. Finality requires observed finalized status and no error. A receipt proves the signer committed to those bytes, not that inference was correct or the host is online. Public model registration, recurring on-chain scheduling, multi-host compute, independent attestations and remote service API remain future work.
 
## Verification
node --test queue.test.cjs
Local Node 22.16 testing of the equivalent queue/anchor logic passed five tests: SQLite reopen/idempotency, real process death and fencing, cancel/expiry, retry limits, private result commitment. No Ollama weights, Solana SDK install, devnet RPC transaction, or host deployment was available in the test environment. No live model or blockchain certification claimed.
