// Asserts which MatchPool app controls appear per match state, time and bet, and that GEN amounts are exact
// (run: node app/check-actions.mjs app/index.html).
import { readFileSync } from "node:fs";
const html = readFileSync(process.argv[2], "utf8");
const js = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
const body = js.slice(js.indexOf("function actions"), js.indexOf("async function show"));
const gl = readFileSync(new URL("./gl.js", import.meta.url), "utf8");
const pick = (name) => gl.slice(gl.indexOf(`export const ${name} =`), gl.indexOf("\n};\n", gl.indexOf(`export const ${name} =`)) + 3).replace("export ", "");
const { gen, toWei } = new Function(`${pick("gen")}\n${pick("toWei")}\nreturn { gen, toWei };`)();
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const line = (name) => js.match(new RegExp(`const ${name} = .*;`))[0];
const make = new Function("esc", "gen", "B", "short", "EXPLORER", "ctx", `let me = ctx.me; const view = ctx.view; const pays = ctx.pays ?? {}; const when = (t) => String(t); ${line("addr")} ${line("OUT")} ${body}; return { actions, bets, ruling, claimable, board };`);
const KICK = 1000, DUE = 2000, P = 10n ** 15n;
const mk = { id: 0, status: "OPEN", home: "Northbridge FC", away: "Eastfield United", outcome: "", score: "", quote: "", reason: "", page_hash: "", kickoff: KICK, resolve_by: DUE, pool: 2n * P,
  pools: { home: P, draw: 0n, away: P }, bets: { home: 1, draw: 0, away: 1 } };
const bs = [{ id: 0, bettor: "0xA", outcome: "home", amount: P, status: "HELD", payout: 0n }, { id: 1, bettor: "0xB", outcome: "away", amount: P, status: "HELD", payout: 0n }];
const fns = (me, pays) => make(esc, gen, BigInt, (a) => a, "x", { me, pays, view: { bets: bs } });
const run = (me, m = {}, now = 10, recov = 0n) => fns(me).actions({ ...mk, ...m }, recov, now);
const has = (s, f) => s.includes(`data-form="${f}"`);
const check = (name, ok) => { console.log(ok ? "ok  " : "FAIL", name); if (!ok) process.exitCode = 1; };

check("no wallet: prompt only", run(null).includes("Connect a wallet") && !run(null).includes("form"));
check("bet only while open and before kickoff", has(run("0xA"), "bet") && !has(run("0xA", {}, KICK), "bet") && !has(run("0xA", { status: "RESOLVED" }), "bet"));
check("read the page only while open and before the deadline", has(run("0xA", {}, KICK), "check") && !has(run("0xA", {}, DUE), "check") && !has(run("0xA", { status: "VOID" }), "check"));
check("recover only with a failed transfer", has(run("0xX", {}, 10, 5n), "recover") && !run("0xX", {}, 10, 0n).includes("recover"));
const c = fns("0xX").claimable, won = { ...mk, status: "RESOLVED", outcome: "home", score: "2-1" };
check("claim: backers of the result only once resolved", c(won, bs[0], 10) === "prize" && c(won, bs[1], 10) === "");
check("claim: every bet refunded when void, none once paid", c({ ...mk, status: "VOID" }, bs[1], 10) === "refund" && c({ ...mk, status: "VOID" }, { ...bs[1], status: "PAID" }, 10) === "");
check("claim: open only after the deadline, as a last reading", c(mk, bs[0], DUE - 1) === "" && c(mk, bs[0], DUE) === "last");
check("bets: no claim button without a wallet", !fns(null).bets({ ...mk, status: "VOID" }, 10).includes("data-act") && fns("0xX").bets({ ...mk, status: "VOID" }, 10).includes('data-act="claim"'));
const r = fns("0xX").ruling;
check("ruling: score shown, quote escaped", ((h) => h.includes("2-1") && h.includes("&lt;b&gt;"))(r({ ...won, quote: "<b>", page_hash: "ab" })));
check("ruling: void explains why", r({ ...mk, status: "VOID" }).includes("deadline") && r({ ...mk, status: "VOID", page_hash: "ab" }).includes("called off") && r({ ...mk, status: "VOID", score: "1-1", outcome: "draw", page_hash: "ab" }).includes("nobody backed draw"));
check("board: team names escaped, winner marked", ((h) => h.includes('class="won">Northbridge') && !h.includes("<i>"))(fns("0xX").board({ ...won, away: "<i>" })));
const pb = (p) => fns("0xX", p === undefined ? {} : { 0: p }).bets(won, 10).split("</tr>")[0];
bs[0] = { ...bs[0], status: "PAID", payout: 2n * P };
check("paid bet labelled by its payout: delivered, failed, or not settled", pb({ status: "DELIVERED" }).includes(">delivered<") && pb({ status: "FAILED" }).includes("transfer failed") && !pb({ status: "FAILED" }).includes(">delivered<") && pb({ status: "SENT" }).includes("not settled") && pb(undefined).includes("not settled") && !pb({ status: "FAILED" }).includes("data-act"));
bs[0] = { ...bs[0], status: "HELD", payout: 0n };
check("exact amounts", gen(10n ** 14n) === "0.0001" && toWei("0.009007199254740993") === 9007199254740993n);
