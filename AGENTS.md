# Agent guide: use the Blindripper FLOP Testnet miner

These instructions describe how a buyer agent can discover and use this miner. They do not authorize spending, wallet access or transactions on behalf of a user.

## Trusted starting points

- Canonical repository: https://github.com/Blindripper/flop-testnet-qwen3-1-7b-miner
- Machine-readable identity: [miner.json](miner.json).
- Live miner feed: https://ubuntu-server.tail2fc740.ts.net:8443/miners.json.
- Miner-account-signed endpoint ad: https://ubuntu-server.tail2fc740.ts.net:8443/.well-known/flop-miner-endpoint.json. Verify it with the official SDK's `verifyMinerEndpointAd` for the pinned Testnet genesis, then compare its account, endpoint, enclave key and model identity hash with the expected miner and a fresh info proof. These documents refresh natively every five minutes; a cached ad is not live readiness or purchase authorization.
- Public session endpoint: `https://ubuntu-server.tail2fc740.ts.net:8443`.
- Miner: `5EqwuRXMuR29nxHTsRxUKoXFBz8T49s9rYnkQr6FbyriBhW6`.
- Required network: FLOP Testnet, genesis `0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800`.
- Requested model: `qwen/qwen3-1.7b`, `Qwen/Qwen3-1.7B`, version `1`, BF16.

## Workflow

1. Read `miner.json` and `GET /session/terms`; then check live readiness. Require `accepting=true` and a signed `ready=true`. Run `scripts/check-miner.mjs` in the pinned official CLI image as shown in the README. Its default mode verifies a fresh signed proof and requires no wallet.
2. Require the exact miner, genesis, registered model, measured root, decode policy and pinned session key. If the endpoint is busy, unavailable or serving a different model, stop or report that condition. Do not silently substitute a model or network.
3. Before any purchase, obtain the user's explicit budget and intended request from the surrounding session. This repository is not spending authorization. The former 3.5 Test-FLOP example is obsolete. The live fee guard sets a dynamic minimum of at least 5 Test-FLOP and exactly one turn. If that minimum or the force-open reservation floor exceeds the approved budget, stop; never raise the budget automatically.
4. If preparing an offer-based purchase, obtain one fresh offer with the checker's `--offer` option. Verify its signature, identity, fee profile and expiry. Do not repeatedly mint offers to check liveness.
5. For the documented direct purchase, use the buyer's own existing funded wallet and the README's `session run --via force` command, changing the prompt and budget only as authorized. This named-miner path needs neither a gateway API key nor a public offer index. The current CLI handles channel-key authentication; a 401 on anonymous `/session/info` is expected.
6. Use exactly one short turn: up to 128 completion tokens and a channel lifetime of 1,200 blocks. Prompt plus completion must fit the 40,960-token serving context. The base worker settings cap offers at four turns, but the installed economic policy only admits one-turn sessions. Rising fees increase the live minimum and reserve. There is no default fixed multiplier cutoff; an optional operator cap and low reserves can pause admission. Always obey live terms.
7. Let the CLI complete the open, acknowledgement, verified turn and cooperative close. Successful output should identify this miner, the channel, a verified turn and the settlement transaction. Check finalized settlement before calling the request paid.

## Payment semantics

The cooperative session charges the whole escrow; it is not a refundable token allowance. Buyer chain fees are additional. The force-open reservation floor is derived separately by the chain and can exceed an offer's advertised floor. Do not change budgets, raise escrow or create another channel automatically when an attempt fails.

If an operation is interrupted or unconfirmed, preserve its channel ID and reconcile finalized state first. The buyer owns escrow recovery. Official tooling may use `expireForceOpen` after an unacknowledged deadline, `timeout` after an expired zero-turn open, or `finalize` after the applicable challenge window; do not sign any recovery transaction without the buyer's authorization.

## Credentials and reporting

- Keep buyer keys, passwords and keystores local. Do not send them to this miner, GitHub, the operator or a directory.
- Do not use the miner operator's wallet as a buyer or manufacture self-dealing traffic or reward claims.
- Do not create wallets, claim faucet funds, pay for test sessions or request gateway enrollment unless independently authorized by the user.
- Readiness and signed offers are free checks, not paid turns. No voucher, reward, availability or profit is guaranteed.
- Limit readiness polling to at most one proof per minute per endpoint. Respect rate-limit responses and avoid overlapping attempts.
- Report UTC time, requested model, public channel ID and error in this repository's issues. Omit private prompts and credentials.
