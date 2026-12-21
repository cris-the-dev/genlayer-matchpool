// End-to-end on Testnet Bradbury (Phase 3), on the packed code that is deployed:
//
//   python deploy/shrink.py contracts/match_pool.py build/match_pool.py --pack
//   npm i genlayer-js@2.1.0
//   GL_PK0=0x... GL_PK1=0x... GL_PK2=0x... SWAP="ssh ..." node tests/integration/bradbury.mjs build/match_pool.py [contract]
//
// GL_PK0 deploys with one approved host, the one serving evidence/ (EVIDENCE). Match 0 (Northbridge FC v
// Eastfield United, fixture of 2026-12-21; the page also shows their earlier 3-0 meeting) takes 2 + 1 on home and 1 on away; match 1 (Harbour Town v Millvale Rovers) takes 1
// on draw. A reading before the results says scheduled: the earlier meeting never decides the match. `SWAP` is a shell command that publishes the
// matchday results over season.html: 2-1 home, and match 1 postponed. The score is read with the
// line quoted and the page pinned; the home backers share the whole pool pro rata (the last takes the
// remainder), the away bet is refused. A late bet on match 1 reads the page: postponed, VOID, stake
// straight back; its earlier bet is refunded. A page with a final result, an unapproved host, an
// unknown outcome and a second claim are refused. Every payout settles DELIVERED.
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createAccount, createClient, MessageType, encodeExternalMessageFeeParams } from "genlayer-js";
import { testnetBradbury } from "genlayer-js/chains";

const PRICE = 10n ** 14n;
const EVIDENCE = process.env.EVIDENCE ?? "https://matchpool.cristhedev.com/evidence/";
const HOST = new URL(EVIDENCE).host, ARGS = [new Map([[HOST, "Riverside Football League (evidence pages)"]])];
const R14 = EVIDENCE + "season.html", R13 = EVIDENCE + "round-13.html";
// The pages list the fixtures of Monday 21 December 2026 (15:00 UTC) and, on season.html, an earlier
// meeting of the same teams: Northbridge FC 3-0 Eastfield United on Saturday 24 October 2026.
const DATE = "2026-12-21", KICK = Date.UTC(2026, 11, 21, 15) / 1000;
const CONSENSUS_MAIN = testnetBradbury.consensusMainContract.address.toLowerCase();
const T_FINALIZED = "0x24196ec40f90671b7144e716978686b4f3c7d6b00b23da3971ef2b52af27d87f";
const PAYOUT_GAS = 100000n, PAYOUT_GAS_PRICE = 1000000000n;
// Bradbury Phase 3: writes and fee estimates go to the chain RPC (the preset default), which serves no
// gen_* methods; reads, receipts and logs go to the public full node.
const endpoint = "https://rpc.bradbury.genlayer.com";
const a0 = createAccount(process.env.GL_PK0);
const a1 = createAccount(process.env.GL_PK1);
const a2 = createAccount(process.env.GL_PK2);
const c0 = createClient({ chain: testnetBradbury, account: a0 });
const c1 = createClient({ chain: testnetBradbury, account: a1 });
const c2 = createClient({ chain: testnetBradbury, account: a2 });
const rd = createClient({ chain: testnetBradbury, endpoint, account: a0 });
const sha = (t) => createHash("sha256").update(t).digest("hex");
const page = async (url) => sha(Buffer.from(await (await fetch(url)).arrayBuffer()));
const fees = async (c, payee) => {
  const messageAllocations = payee && [{
    messageType: MessageType.External, onAcceptance: false, recipient: payee, budget: PAYOUT_GAS * PAYOUT_GAS_PRICE,
    callKey: "0x" + "00".repeat(32), feeParams: encodeExternalMessageFeeParams({ gasLimit: PAYOUT_GAS, maxGasPrice: PAYOUT_GAS_PRICE }),
  }];
  // A read, so retrying a dropped connection is safe.
  let e;
  for (let i = 0; !e; i++) {
    try { e = await c.estimateTransactionFees(payee ? { messageAllocations } : {}); }
    catch (err) { if (i >= 5 || !/fetch failed|ECONNRESET|timed out|timeout|socket|unknown RPC|base fee/i.test(String(err?.details ?? err?.message) + String(err?.cause?.cause ?? ""))) throw err; await new Promise((r) => setTimeout(r, 10000)); }
  }
  return { distribution: e.distribution, feeValue: e.feeValue, ...(payee && { messageAllocations: e.messageAllocations }) };
};
// The public RPC drops connections now and then; retry the wait, never the write.
async function wait(c, hash, waitUntil = "decided") {
  for (let i = 0; ; i++) {
    try {
      return await rd.waitForTransactionReceipt({ hash, waitUntil, interval: 10000, retries: 360 });
    } catch (e) {
      if (i >= 5 || !/fetch failed|ECONNRESET|timed out|timeout|socket|unknown RPC|Internal error/i.test(String(e?.details ?? e?.message) + String(e?.cause?.cause ?? ""))) throw e;
      await new Promise((r) => setTimeout(r, 10000));
    }
  }
}
const check = (ok, what) => {
  console.log(ok ? "  ok  " : "  FAIL", what);
  if (!ok) process.exit(1);
};
// A finalized leader timeout (NOT_VOTED) or vote without a majority (NO_MAJORITY) applied nothing, so sending the call again is safe. Bradbury still
// moves the value of such a transaction, and of a reverted one, into the contract, where
// get_accounting shows it as unaccounted.
// A dropped connection while sending: send again only if the account's nonce did not move (nothing went out).
async function send(c, req) {
  for (let i = 0; ; i++) {
    const n = await rpc("eth_getTransactionCount", [c.account.address, "pending"]);
    try { return await c.writeContract(req); }
    catch (e) {
      if (i >= 5 || !/fetch failed|ECONNRESET|timed out|timeout|socket|unknown RPC|Internal error/i.test(String(e?.details ?? e?.message) + String(e?.cause?.cause ?? ""))) throw e;
      await new Promise((r) => setTimeout(r, 15000));
      if ((await rpc("eth_getTransactionCount", [c.account.address, "pending"])) !== n) throw e;
    }
  }
}
let stray = 0n;
const NONE = new Set(["NO_MAJORITY", "MAJORITY_DISAGREE"]);
async function tx(c, label, functionName, args, { value = 0n, payee } = {}) {
  for (let i = 0; ; i++) {
    const hash = await send(c, { address, functionName, args, value, fees: await fees(c, payee) });
    let r = await wait(c, hash);
    // NOT_VOTED / NO_MAJORITY can be an intermediate round (one such buy later finalized and ran on
    // Bradbury): wait for finality and retry only if it still applied nothing.
    if (r.txExecutionResultName === "NOT_VOTED" || NONE.has(r.resultName)) r = await wait(c, hash, "finalized");
    // NO_MAJORITY / MAJORITY_DISAGREE (e.g. the leader's LLM quoted text not on the page, which no
    // validator accepts): nothing was applied, whatever the leader returned.
    const res = NONE.has(r.resultName) ? r.resultName : r.txExecutionResultName;
    console.log(`${label}: ${hash} ${res}`);
    if (res !== "FINISHED_WITH_RETURN") stray += value;
    if ((res !== "NOT_VOTED" && !NONE.has(res)) || i >= 5) return { ...r, txExecutionResultName: res, hash };
  }
}
const ok = async (...a) => { const r = await tx(...a); check(r.txExecutionResultName === "FINISHED_WITH_RETURN", `${a[1]} succeeds`); return r; };
// A rejection is a transaction that ran and reverted, never one that was not voted on.
const fails = async (what, ...a) => check((await tx(...a)).txExecutionResultName === "FINISHED_WITH_ERROR", what);
const read = async (functionName, args = []) => {
  let v;
  for (let i = 0; ; i++) {
    try { v = await rd.readContract({ address, functionName, args }); break; }
    catch (e) { if (i >= 5 || !/fetch failed|ECONNRESET|timed out|timeout|socket|unknown RPC|Internal error/i.test(String(e?.details ?? e?.message) + String(e?.cause?.cause ?? ""))) throw e; await new Promise((r) => setTimeout(r, 10000)); }
  }
  const plain = (x) => (x instanceof Map ? Object.fromEntries([...x].map(([k, y]) => [k, plain(y)])) : Array.isArray(x) ? x.map(plain) : x);
  return plain(v);
};
// RPC nodes behind the edge can lag the one that reported the receipt: re-read until `ok` holds (or give up).
async function settled(fn, args, ok) {
  for (let i = 0; ; i++) {
    const v = await read(fn, args);
    if (ok(v) || i >= 12) return v;
    await new Promise((r) => setTimeout(r, 10000));
  }
}
// Reads only, so retrying a dropped connection is safe.
const rpc = async (method, params) => {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json", "user-agent": "matchpool-e2e" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
      return (await r.json()).result;
    } catch (e) { if (i >= 5) throw e; await new Promise((r) => setTimeout(r, 10000)); }
  }
};
// The consensus-layer transaction that finalized `hash`: it emits TransactionFinalized(txId).
async function finalizeTx(hash, fromBlock) {
  for (;;) {
    const to = BigInt(await rpc("eth_blockNumber", []));
    for (let b = fromBlock; b <= to; b += 1000n) {
      const end = b + 999n > to ? to : b + 999n;
      const logs = await rpc("eth_getLogs", [{ address: CONSENSUS_MAIN, topics: [T_FINALIZED, hash], fromBlock: "0x" + b.toString(16), toBlock: "0x" + end.toString(16) }]);
      if (logs?.length) return logs[0].transactionHash;
    }
    await new Promise((r) => setTimeout(r, 30000));
  }
}
async function settle(id, paid, fromBlock, again) {
  await wait(c0, paid.hash, "finalized");
  const fin = await finalizeTx(paid.hash, fromBlock);
  console.log(`finalized by ${fin}`);
  await ok(c2, `settle payout ${id}`, "settle_payout", [id, paid.hash, fin]);
  check((await settled("get_payout", [id], (x) => x.status === "DELIVERED")).status === "DELIVERED", `payout ${id} DELIVERED`);
  if (again) await fails("a payout settles once", c2, "settle again", "settle_payout", [id, paid.hash, fin]);
}

let address = process.argv[3];
if (!address) {
  const hash = await c0.deployContract({ code: readFileSync(process.argv[2], "utf8"), args: ARGS, fees: await fees(c0) });
  const r = await wait(c0, hash);
  address = r.txDataDecoded?.contractAddress;
  console.log(`deploy: ${hash} ${r.txExecutionResultName} -> ${address}`);
  check(r.txExecutionResultName === "FINISHED_WITH_RETURN", "deployed");
}
const fromBlock = BigInt(await rpc("eth_blockNumber", []));
stray = BigInt((await read("get_accounting")).unaccounted);
const pid = Number((await read("get_accounting")).payout_count), low = (x) => x?.toLowerCase();
const now = () => Math.floor(Date.now() / 1000), a = (x) => x.address, p = PRICE;
const mid = Number((await read("get_matches", [0, 1])).total), bid = Number((await read("get_bets", [-1, 0, 1])).total);
const flat = async (url) => (await (await fetch(url, { cache: "no-store" })).text()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").toLowerCase();
const m = (i, ok) => settled("get_match", [mid + i], ok);
const bet = (c, label, i, outcome, who, value = p) => ok(c, label, "bet", [mid + i, outcome], { value, payee: a(who) });
const kick = KICK, by = KICK + 2 * 86400;
check(kick > now() + 4 * 3600, "kickoff far enough out for the late bet: a run takes hours");

check(JSON.stringify(await read("get_sources")).includes(HOST), `${HOST} is the approved host`);
await fails("only the owner approves hosts", c1, "approve a host as a bettor", "set_source", ["fan.cristhedev.com", "Fan"]);
await fails("a fan-controlled page is refused", c1, "open on an unapproved host", "open_match", ["Northbridge FC", "Eastfield United", DATE, R14.replace(HOST, "fan.cristhedev.com"), kick, by]);
await fails("a match already played is refused", c1, "open on matchday 13's result", "open_match", ["Westport Athletic", "Southvale City", DATE, R13, kick, by]);
await ok(c0, `open match ${mid}: Northbridge FC v Eastfield United`, "open_match", ["Northbridge FC", "Eastfield United", DATE, R14, kick, by]);
await ok(c0, `open match ${mid + 1}: Harbour Town v Millvale Rovers`, "open_match", ["Harbour Town", "Millvale Rovers", DATE, R14, kick, by]);
check((await m(1, (x) => !!x?.home)).status === "OPEN", "2 matches OPEN");

await bet(c1, "GL_PK1 backs home with 2", 0, "home", a1, 2n * p);
await bet(c2, "GL_PK2 backs home with 1", 0, "home", a2);
await bet(c0, "GL_PK0 backs away with 1", 0, "away", a0);
await bet(c1, "GL_PK1 backs a draw in match 1", 1, "draw", a1);
await fails("an outcome is home, draw or away", c2, "bet on 'over'", "bet", [mid, "over"], { value: p, payee: a(a2) });
check((await flat(R14)).includes("northbridge fc 3-0 eastfield united"), "the page shows the earlier 3-0 meeting of the same teams");
await fails("the fixture date must be on the kickoff's day", c1, "open with the earlier meeting's date", "open_match", ["Northbridge FC", "Eastfield United", "2026-10-24", R14, kick, by]);
await ok(c2, "read match 0 before kickoff", "check", [mid]);
let x = await m(0, (y) => y.pool === Number(4n * p));
check(x.status === "OPEN" && x.pools.home === Number(3n * p), `the earlier 3-0 does not decide it, scheduled: ${x.reason}`);
await fails("no claim before the result or deadline", c2, "claim early", "claim", [bid], { payee: a(a1) });

console.log("publishing the matchday results…");
execSync(process.env.SWAP, { stdio: "inherit" });
check((await flat(R14)).includes("northbridge fc 2-1 eastfield united"), "the results are up");
await ok(c2, "read match 0 after full time", "check", [mid]);
x = await m(0, (y) => y.status !== "OPEN");
check(x.status === "RESOLVED" && x.outcome === "home" && x.score === "2-1" && x.page_hash === await page(R14) && (await flat(R14)).includes(x.quote.toLowerCase()),
  `final ${x.score} (${x.outcome}), page pinned ${x.page_hash.slice(0, 12)}…, quoted: “${x.quote}”`);
await fails("a losing bet is not paid", c2, "claim the away bet", "claim", [bid + 2], { payee: a(a0) });
const w1 = await ok(c2, "pay GL_PK1 (2 of 3 on home)", "claim", [bid], { payee: a(a1) });
const w2 = await ok(c0, "pay GL_PK2 (last home backer: the remainder)", "claim", [bid + 1], { payee: a(a2) });
x = await m(0, (y) => y.claimed_n === 2);
check(BigInt(x.paid) === 4n * p, "the whole 4x pool paid to the home backers");
await fails("a bet is paid once", c2, "pay GL_PK1 again", "claim", [bid], { payee: a(a1) });

const late = await bet(c2, "a late bet on match 1 reads the page", 1, "home", a2);
x = await m(1, (y) => y.status !== "OPEN");
check(x.status === "VOID" && (await flat(R14)).includes(x.quote.toLowerCase()), `postponed: VOID, “${x.quote}”`);
const r1 = await ok(c0, "refund the draw bet in match 1", "claim", [bid + 3], { payee: a(a1) });

const share = 4n * p * 2n * p / (3n * p);
const pays = [["prize", share, a(a1)], ["prize", 4n * p - share, a(a2)], ["returned", p, a(a2)], ["refund", p, a(a1)]];
for (const [i, [kind, amount, to]] of pays.entries()) {
  const q = await settled("get_payout", [pid + i], (y) => !!y?.kind);
  check(q.kind === kind && BigInt(q.amount) === amount && low(q.to) === low(to), `payout ${pid + i}: ${kind} ${amount} to ${to.slice(0, 8)}`);
}
for (const [i, t] of [w1, w2, late, r1].entries()) await settle(pid + i, t, fromBlock, i === 0);
check(BigInt((await read("get_accounting")).unaccounted) === stray, `balance matches what the contract expects to hold (+${stray} from unexecuted or reverted txs)`);
console.log("contract", address, "matches", mid, mid + 1);
