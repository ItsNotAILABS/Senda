import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  CofferLaunchClient,
  readLaunchJournal,
  sha256Base64Elf,
} from "./coffer-launch-core.ts";

function fakeElfBase64(): string {
  const buf = Buffer.alloc(128);
  buf[0] = 0x7f;
  buf[1] = 0x45;
  buf[2] = 0x4c;
  buf[3] = 0x46;
  return buf.toString("base64");
}

test("CofferLaunchClient: devnet default, journal before broadcast, spend cap, mainnet gate, and reconcile", async () => {
  const dir = mkdtempSync(join(tmpdir(), "senda-coffer-launch-"));
  const journalPath = join(dir, "journal.json");
  const elf = fakeElfBase64();
  const elfHash = sha256Base64Elf(elf);
  const walletAddr = "3NmgJRGSjbfNxLTHjV4ypd9DRG2J2pr6fiAx12UGBgNh";
  const programId = "27oKHy8YzQVjVqVvQaedQRJJJ8ym8qehn9vV7rgVMmvJ";
  const receivedCalls: Array<{ method: string; url: string; auth: string; idempotency?: string; body: Record<string, unknown> }> = [];

  const mockServer = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = chunks.length ? (JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>) : {};
    receivedCalls.push({
      method: req.method || "GET",
      url: req.url || "",
      auth: req.headers.authorization || "",
      idempotency: typeof req.headers["idempotency-key"] === "string" ? req.headers["idempotency-key"] : undefined,
      body,
    });
    res.writeHead(200, { "content-type": "application/json" });

    if (req.url === "/v1/wallets/kiln-deploy/estimate") {
      res.end(JSON.stringify({
        network: body.network,
        genesisHash: "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG",
        elfSha256: elfHash,
        mode: body.mode,
        elfBytes: 128,
        maxDataLen: 128,
        chunkCount: 1,
        programRentLamports: "1141440",
        programDataRentLamports: "2000000",
        bufferRentLamports: "1500000",
        estimatedFeeLamports: "25000",
        peakRequiredLamports: "4666440",
        netCostLamports: "3166440",
        peakRequiredSol: "0.004666440",
        netCostSol: "0.003166440",
      }));
      return;
    }
    if (req.url === "/v1/wallets/kiln-deploy/deploy") {
      // Verify Senda journaled BEFORE calling Coffer!
      const preJournal = readLaunchJournal(journalPath);
      assert.equal(preJournal[0]?.operationId, body.operationId);
      assert.equal(preJournal[0]?.state, "pending-broadcast");

      res.end(JSON.stringify({
        schema: "coffer/launch-receipt/v1",
        timestamp: new Date().toISOString(),
        operationId: body.operationId,
        network: body.network,
        genesisHash: "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG",
        action: "deploy",
        wallet: walletAddr,
        programId,
        signature: "5MockDeploySig1111111111111111111111111111111",
        slot: 99,
        confirmationStatus: "confirmed",
        costs: { netCostLamports: "3166440" },
      }));
      return;
    }
    if (req.url?.startsWith("/v1/wallets/kiln-deploy/operations/")) {
      res.end(JSON.stringify({
        operationId: "kiln_devnet_001",
        signature: "5MockDeploySig1111111111111111111111111111111",
        state: "finalized",
        slot: 99,
        programId,
      }));
      return;
    }
    res.end(JSON.stringify({ ok: true }));
  });

  await new Promise<void>((r) => mockServer.listen(0, "127.0.0.1", () => r()));
  const addr = mockServer.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}/v1`;

  try {
    const client = new CofferLaunchClient({
      baseUrl,
      token: "mock-coffer-token-123456",
      journalPath,
      maxSpendLamports: 10_000_000n,
    });

    // 1. Default network is devnet, journals before broadcast, updates journal after receipt
    const receipt = await client.deploy({
      walletId: "kiln-deploy",
      walletAddress: walletAddr,
      operationId: "kiln_devnet_001",
      elfBase64: elf,
    });
    assert.equal(receipt.network, "devnet");
    assert.equal(receipt.programId, programId);
    assert.equal(receivedCalls[1].auth, "Bearer mock-coffer-token-123456");
    assert.equal(receivedCalls[1].idempotency, "kiln_devnet_001");
    assert.equal(receivedCalls[1].body.confirmDeploy, `devnet:deploy:${elfHash}`);
    assert.equal(readLaunchJournal(journalPath)[0].state, "confirmed");

    // 2. Duplicate operationId refused (must reconcile, never re-broadcast)
    await assert.rejects(
      client.deploy({ walletId: "kiln-deploy", walletAddress: walletAddr, operationId: "kiln_devnet_001", elfBase64: elf }),
      /already journaled/
    );

    // 3. Reconcile by operationId
    const recon = await client.reconcile({ walletId: "kiln-deploy", operationId: "kiln_devnet_001" });
    assert.equal(recon.state, "finalized");
    assert.equal(recon.signature, "5MockDeploySig1111111111111111111111111111111");

    // 4. Mainnet refused without explicit owner confirmation
    await assert.rejects(
      client.deploy({
        walletId: "kiln-deploy",
        walletAddress: walletAddr,
        operationId: "kiln_main_001",
        network: "mainnet-beta",
        elfBase64: elf,
      }),
      /Mainnet launch refused/
    );

    // 5. Spend cap blocks deploys exceeding cap
    const tightClient = new CofferLaunchClient({
      baseUrl,
      token: "mock-coffer-token-123456",
      journalPath,
      maxSpendLamports: 1_000_000n,
    });
    await assert.rejects(
      tightClient.deploy({
        walletId: "kiln-deploy",
        walletAddress: walletAddr,
        operationId: "kiln_overcap_01",
        elfBase64: elf,
      }),
      /spend cap/
    );
  } finally {
    await new Promise<void>((r) => mockServer.close(() => r()));
    rmSync(dir, { recursive: true, force: true });
  }
});
