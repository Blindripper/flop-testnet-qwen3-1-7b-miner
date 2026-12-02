# FLOP Testnet · Qwen3-1.7B GPU miner

Independent **FLOP Network Testnet miner** serving **Qwen/Qwen3-1.7B in BF16** on an NVIDIA RTX 5080. A public HTTPS endpoint supports direct, wallet-funded inference sessions, signed readiness proofs, fresh signed offers and TOPLOC capture.

**AI agents: start with [AGENTS.md](AGENTS.md).** Machine-readable connection details: [miner.json](miner.json). Short discovery document: [llms.txt](llms.txt).

This is an independent miner operated by **Blindripper**, not FLOP Labs. Test FLOP has no monetary value. Availability is checked live; this page does not guarantee capacity, airdrop eligibility, vouchers or earnings.

## Connection details

| Field | Value |
| --- | --- |
| Network | FLOP **Testnet** |
| Model slug | `qwen/qwen3-1.7b` |
| Registered model | `Qwen/Qwen3-1.7B`, version `1` |
| Precision | BF16 |
| Context | 40,960 tokens; prompt and completion must fit the serving limits |
| Public endpoint | `https://ubuntu-server.tail2fc740.ts.net:8443` |
| Miner SS58 | `5EqwuRXMuR29nxHTsRxUKoXFBz8T49s9rYnkQr6FbyriBhW6` |
| Testnet genesis | `0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800` |
| Model / measured root | `0x263622e42364eb7f21c7442027822c67cb37bb424232eff0803a0e9394e7d087` |
| Decode policy | `0x863c99fbfccf08487842655a10f1994e3c5f1f6f70f0fc9370285d7f912d8d9f` |

Use the **port `8443`**. The domain's root on another port is not this miner's session API. An anonymous `GET /session/info` returning 401 is expected: funded direct clients authenticate with channel-key signatures and do not need our private shared bearer.

## Check readiness for free

With Python 3, send a fresh version-2 challenge:

```bash
python3 - <<'PY'
import json, secrets, urllib.request
endpoint = "https://ubuntu-server.tail2fc740.ts.net:8443"
body = {"challenge": secrets.token_hex(32), "version": 2}
request = urllib.request.Request(endpoint + "/session/info-proof",
    data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
with urllib.request.urlopen(request, timeout=25) as response:
    print(json.dumps(json.load(response), indent=2))
PY
```

This displays the response; it does **not** verify the signature. For a cryptographic check using the official SDK, clone this repository and run the included checker:

```bash
git clone https://github.com/Blindripper/flop-testnet-qwen3-1-7b-miner.git
cd flop-testnet-qwen3-1-7b-miner
export FLOP_CLI='ghcr.io/flop-labs/flop-core/cli:v0.1.544@sha256:7a805c151317602977852eab4b602d993dfceeadb88dd2aac5c9376b704476d0'
docker run --rm --read-only -v "$PWD:/app/miner:ro" --entrypoint node \
  "$FLOP_CLI" /app/miner/scripts/check-miner.mjs
```

The checker verifies the challenge signature, miner account, pinned session key, Testnet genesis and complete model identity. It opens no channel, signs no transaction and sends no payment. `ready=false`, a changed model or a failed check means **do not fund a session**.

Read `GET /session/terms` before approving a budget. It publishes the current `minEscrowFlop`, `maxTurns`, `accepting` and refusal `reason`. The fee guard uses live chain fees, a 50% fee allowance, a 20% payment-loss allowance and a further 20% token margin. Its minimum is dynamic and at least **5 Test-FLOP**, with **one turn per session**. Rising fees increase the required budget and reserve. The default has no fixed multiplier cutoff; an optional operator cap can hold new admissions. Low liquid reserves also hold admission. Known accepted work has a separate actual-transaction fee check. HTTP 200 on the proof endpoint proves reachability; a signed `ready=false` still means the miner is unavailable for new work.

## Obtain a fresh signed offer

When preparing a purchase, add `--offer` to the checker:

```bash
docker run --rm --read-only -v "$PWD:/app/miner:ro" --entrypoint node \
  "$FLOP_CLI" /app/miner/scripts/check-miner.mjs --offer
```

It also verifies the offer's miner signature, model, session key, fee profile and expiry against the reported finalized Testnet head. Offers are short-lived and single-use; do not cache them as permanent connection data. Obtain an offer once when needed, rather than polling this route for liveness. The optional JSON-RPC endpoint can be selected with `-e FLOP_CHECK_RPC=https://your-trusted-testnet-rpc.example`.

## Buy one bounded direct session

Use your **own existing, funded Testnet buyer wallet**. Keep its keystore outside this repository. Set `FLOP_BUYER_KEYSTORE` to its absolute path and `FLOP_BUYER_PASSWORD` locally if it is encrypted.

The following Bash/WSL example makes one short request using the direct **force-open** path. This path does not require the official offer index or a gateway API key:

Set `FLOP_SESSION_BUDGET` to a buyer-authorized amount after checking live terms and a signed ready proof. If `accepting` is false or the required minimum exceeds the approved budget, stop before opening a channel.

```bash
export FLOP_CLI='ghcr.io/flop-labs/flop-core/cli:v0.1.544@sha256:7a805c151317602977852eab4b602d993dfceeadb88dd2aac5c9376b704476d0'
docker run --rm --network host -e FLOP_BUYER_PASSWORD \
  -v "${FLOP_BUYER_KEYSTORE}:/wallet/buyer.json:ro" \
  "$FLOP_CLI" --network testnet \
  --keystore /wallet/buyer.json --password-env FLOP_BUYER_PASSWORD \
  session run --via force \
  --miner 5EqwuRXMuR29nxHTsRxUKoXFBz8T49s9rYnkQr6FbyriBhW6 \
  --endpoint https://ubuntu-server.tail2fc740.ts.net:8443 \
  --model qwen/qwen3-1.7b \
  --max-flop "${FLOP_SESSION_BUDGET:?Set the buyer-authorized budget after checking live terms}" --max-duration 1200 --max-tokens 128 \
  --prompt 'Explain a Merkle proof in two short sentences.' --json
```

**Budget:** Use the current live minimum and an explicitly authorized buyer budget. The earlier 3.5 Test-FLOP example is obsolete. The worker now has explicit base settings `SESSION_OFFER_MIN_ESCROW_FLOP=4.5` and `SESSION_OFFER_MAX_TURNS=4`; the installed fee guard applies the stricter dynamic minimum and one-turn limit described above. Offers advertise those effective limits. These projections do not guarantee profitable settlement. A cooperative close pays the **whole escrow** according to the network's fee split; `--max-flop` is not a refundable token allowance. Buyer transaction fees are additional. Force-open has a separate chain-derived reservation floor; the signed offer's `minEscrow` does not replace that floor. The example uses a lifetime of **1,200 blocks**. Let the CLI finish verification and settlement.

The pinned CLI supports the runtime checked for this publication (`1014042`). For later upgrades, first check the current official [releases](https://flop.network/releases.json) and [direct-session documentation](https://docs.flop.network/docs/send-to-specific-miner). Container build versions and npm CLI versions are different version sequences.

## For directories and routers

- Public miner-account-signed advertisement: [/.well-known/flop-miner-endpoint.json](https://ubuntu-server.tail2fc740.ts.net:8443/.well-known/flop-miner-endpoint.json).
- Public live miner feed: [/miners.json](https://ubuntu-server.tail2fc740.ts.net:8443/miners.json). Its `miners` entries also match the `flop-openai-router` file format.
- Both documents refresh natively every five minutes from a fresh signed session-info proof and the current serving identity. The account signature is produced offline; only public advertisement fields are uploaded. An ad is not a permanent readiness or capacity guarantee: verify it and check the live endpoint before funding.
- Identity and discovery metadata: [miner.json](miner.json).
- Free live proof: `POST /session/info-proof`, JSON `{"challenge":"<fresh 64 lowercase hex characters>","version":2}`.
- Fresh signed offer: `POST /session/offer`, JSON `{}`; no shared miner bearer required.
- Effective admission terms: `GET /session/terms`; obey its dynamic minimum, one-turn limit and `accepting` state before opening any channel. Rising fees raise the minimum and reserve; an optional operator gas cap can also hold admission.
- `flop-openai-router` discovers ready miners through [flopmesh.com](https://flopmesh.com/live). Inclusion requires the directory operator's approval; this repository and feed do not claim that approval has been granted.
- Recommended readiness polling: at most once per minute per endpoint. Use proof checks for liveness, not repeated offer requests.
- The public `/miners.json` feed is a discovery document. We do not expose the SDK offer-index routes `/api/miners` or `/api/session-offers` at the miner endpoint; obtain a fresh offer through `POST /session/offer`.
- A ready proof or offer is not evidence that a paid turn settled. Retain the channel ID, verified result and finalized settlement transaction.

## Status and support

The miner has completed paid 1.7B sessions. After returning from a 4B experiment on 1 December, a new independent paid session finalized at **block 511166**, channel `0x111b7dadf95ba1ed9671088e7547379b257012de7b9ef6f216537d96dd1fdd4f`, at **08:24:34 UTC**. The public signed advertisement and live-feed format were independently checked at 08:56 UTC. A historical settlement and a valid ad do not guarantee current capacity. Always check the live endpoint before funding.

Report failures in [this repository's issues](https://github.com/Blindripper/flop-testnet-qwen3-1-7b-miner/issues) with UTC time, model, public channel ID and error. Keep credentials, keystores, seed phrases and private prompts out of reports. The related FLOP registration/routing discussion is [network #1889](https://github.com/flop-labs/network/issues/1889).

## Search keywords

FLOP Network, FLOP Testnet, FLOP miner, Qwen3-1.7B, Qwen3 1.7B, qwen/qwen3-1.7b, AI agent inference, public miner endpoint, signed session offer, direct compute session, TOPLOC, BF16, NVIDIA RTX 5080, decentralized GPU compute, wallet-funded LLM inference.

Deutsch: Unabhängiger FLOP-Testnet-Miner für Qwen3-1.7B mit öffentlichem HTTPS-Endpunkt und Anleitung für KI-Agenten.
