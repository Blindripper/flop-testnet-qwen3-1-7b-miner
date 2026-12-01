// Read-only buyer preflight. Run inside the pinned official FLOP CLI image.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {cryptoWaitReady, decodeAddress, signatureVerify} from '@polkadot/util-crypto';
const {modelIdentityHash, verifySessionInfoProof} = await import('/app/node_modules/@flop-labs/sdk/dist/miner-admission.js');
const {sessionOfferMessage} = await import('/app/node_modules/@flop-labs/sdk/dist/compute-channel/offers.js');
const config = JSON.parse(fs.readFileSync(new URL('../miner.json', import.meta.url), 'utf8'));
const bytes = value => {
  if (typeof value !== 'string' || !/^(?:0x)?[0-9a-f]+$/.test(value) || value.replace(/^0x/, '').length % 2) throw Error('Invalid hex field');
  return Buffer.from(value.replace(/^0x/, ''), 'hex');
};
const hex = value => Buffer.from(value).toString('hex');
const endpoint = new URL(config.endpoint);
if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) throw Error('Unexpected public endpoint');

async function requestJson(url, body) {
  const response = await fetch(url, {method: 'POST', redirect: 'error', signal: AbortSignal.timeout(25000),
    headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  if (!response.ok) throw Error(`HTTP ${response.status} from ${new URL(url).pathname}; respect rate limits and do not fund`);
  const reader = response.body.getReader(), chunks = []; let size = 0;
  for (;;) {
    const {value, done} = await reader.read(); if (done) break;
    size += value.length;
    if (size > 65536) { await reader.cancel(); throw Error('Response exceeds size limit'); }
    chunks.push(Buffer.from(value));
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

await cryptoWaitReady();
if (hex(decodeAddress(config.miner_address)) !== hex(bytes(config.account_id))) throw Error('Manifest account mismatch');
const model = config.model;
const identity = {requestedSlug: model.slug, registryModel: model.registry_name, registryVersion: model.registry_version,
  modelHash: bytes(model.model_hash), precision: model.precision_discriminant, decodePolicyHash: bytes(model.decode_policy_hash),
  measuredRoot: bytes(model.measured_root), backendModelName: model.backend_model_name};
const challenge = crypto.randomBytes(32);
const proof = await requestJson(new URL('/session/info-proof', endpoint), {challenge: hex(challenge), version: 2});
const verified = verifySessionInfoProof(proof, {genesisHash: bytes(config.genesis_hash), account: decodeAddress(config.miner_address),
  enclaveKey: bytes(config.session_public_key), modelIdentityHash: modelIdentityHash(identity), challenge});
if (!verified || proof.ready !== true) throw Error('Readiness, signature or exact pinned identity check failed; do not fund');
const result = {checked_at: new Date().toISOString(), ready: true, readiness_signature_valid: true,
  miner: config.miner_address, model: model.slug, network: config.network, backend: verified.backend ?? null,
  no_channel_opened: true, no_transaction_signed: true, no_payment_sent: true};

if (process.argv.includes('--offer')) {
  const signed = await requestJson(new URL('/session/offer', endpoint), {});
  const raw = signed.offer;
  if (!raw) throw Error('No signed offer returned');
  if (raw.miner !== config.miner_address || hex(bytes(raw.modelHash)) !== hex(bytes(model.model_hash))
      || hex(bytes(raw.enclaveKey)) !== hex(bytes(config.session_public_key))
      || raw.precision !== model.precision_discriminant || raw.feeProfile !== 1) throw Error('Offer identity/profile mismatch');
  const offer = {...raw, modelHash: bytes(raw.modelHash), enclaveKey: bytes(raw.enclaveKey)};
  for (const key of ['minEscrow', 'maxDuration', 'expiry', 'nonce']) offer[key] = BigInt(offer[key]);
  if (!signatureVerify(sessionOfferMessage(bytes(config.genesis_hash), offer), bytes(signed.minerSignature), config.miner_address).isValid) throw Error('Invalid miner offer signature');
  const rpcUrl = new URL(process.env.FLOP_CHECK_RPC || config.rpc_http);
  if (!['https:', 'http:'].includes(rpcUrl.protocol) || rpcUrl.username || rpcUrl.password) throw Error('Unexpected RPC URL');
  async function rpc(method, params = []) {
    const response = await requestJson(rpcUrl, {jsonrpc: '2.0', id: 1, method, params});
    if (response.error || response.result === undefined) throw Error('RPC failed; do not infer offer validity');
    return response.result;
  }
  const genesis = await rpc('chain_getBlockHash', [0]);
  if (hex(bytes(genesis)) !== hex(bytes(config.genesis_hash))) throw Error('RPC is on another network');
  const finalizedHash = await rpc('chain_getFinalizedHead');
  const header = await rpc('chain_getHeader', [finalizedHash]);
  const finalizedBlock = BigInt(header.number);
  if (offer.expiry <= finalizedBlock) throw Error('Offer expired against the reported finalized head');
  result.offer = {signature_valid: true, fee_profile: raw.feeProfile, min_escrow_raw: raw.minEscrow,
    max_turns: raw.maxTurns, max_duration_blocks: raw.maxDuration, expiry_block: raw.expiry,
    reported_finalized_block: finalizedBlock.toString(), single_use: true};
}
console.log(JSON.stringify(result, null, 2));
