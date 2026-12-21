# MatchPool — home, draw or away pools paid from the league's results page

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

A match pool needs someone to hold the pot and someone to say who won. **MatchPool**
needs neither: anyone opens a match on the league's official results page (on a
host the owner approved), bettors back **home, draw or away** until kickoff, and
every stake goes into one pot. GenLayer validators read the page, agree on the
full-time score, pin its SHA-256 and quote the score line naming both teams. The
backers of the result share the whole pot pro rata to their stakes. Postponed or
abandoned, nobody on the result, or no score by the deadline: every stake goes back.

Unlike a yes/no market, there are three outcomes and no price: the odds are the stakes.

```
owner     ── deploy(sources) / set_source(host, name)              approved league hosts
organizer ── open_match(home, away, date, url, kickoff, resolve_by) ─▶ MatchPool
             url on an approved host; validators agree the match on that date is still scheduled
bettor    ── bet(match, home|draw|away) + stake                      until kickoff
             validators read the page first: live / final / void ─▶ stake straight back
anyone    ── check(match)                                            before resolve_by
             final (+ goals, page hash, score line) ─▶ RESOLVED     void ─▶ VOID     scheduled / live ─▶ nothing
anyone    ── claim(bet) ─▶ pot × stake / stake on the result | every stake back if VOID
             after resolve_by still OPEN: one last reading, final or VOID
anyone    ── settle_payout(payout, tx, finalize_tx) / payee ── recover(to)
```

## Live deployment

App: https://matchpool.cristhedev.com (matches, the three-outcome board, the score with its quote and every action; source in [`app/`](app/))  
Testnet Bradbury Phase 3 (chainId 4221, GenVM v0.4): [0x4b38933422b6d512edA1a787d3546e6db27cd8A8](https://explorer-bradbury.genlayer.com/address/0x4b38933422b6d512edA1a787d3546e6db27cd8A8)

## Bradbury evidence

Run by [`tests/integration/bradbury.mjs`](tests/integration/bradbury.mjs) on Bradbury Phase 3 (all checks passed). Contract `0x4b38933422b6d512edA1a787d3546e6db27cd8A8` (deploy [`0xff546138…`](https://explorer-bradbury.genlayer.com/tx/0xff5461388a0ba86980085385387ec90278f7010b80893a6878251f3213d830c1)), code `build/match_pool.py` (sha256 `d0f8bb1e…`), deployed with one approved official host: `matchpool.cristhedev.com` (the demo Riverside Football League pages in [`evidence/`](evidence/)). Three accounts open matches, bet and claim; stakes are 0.0001 GEN units. Match **#0** (Northbridge FC v Eastfield United, fixture date 2026-12-21) takes 2 + 1 on home and 1 on away; match **#1** (Harbour Town v Millvale Rovers, same date) takes 1 on draw. Both are read on [`season.html`](evidence/season.html), which lists the 21 December fixtures and the same two teams' **earlier meeting, Northbridge FC 3-0 Eastfield United on 24 October 2026**: a reading then leaves match #0 OPEN (scheduled), so the earlier score never decides it. The run then publishes the [results](evidence/season-final.html) at the same url: 2-1 home on 21 December, match 1 postponed. [`round-13.html`](evidence/round-13.html) is a finished matchday.

| Step | Transaction | Outcome |
|---|---|---|
| approve a host as a bettor | [`0x22fa4b49…`](https://explorer-bradbury.genlayer.com/tx/0x22fa4b49ec29aee577a0e86bda25f07054bf4e305323bab612fef511bc4fff75) | rejected: only the owner approves hosts |
| open on an unapproved host | [`0xc03f6e03…`](https://explorer-bradbury.genlayer.com/tx/0xc03f6e031ebe7448d41745dfb2042f4907f76405c32655fd3695ab990d9b362c) | rejected: a fan-controlled page is refused |
| open on matchday 13's result | [`0x8cea32dc…`](https://explorer-bradbury.genlayer.com/tx/0x8cea32dc64d5f7231ee6bca59374515b383f2bd1aa3db81cbce472b3e4fb4b91) | rejected: a match already played is refused |
| open match 0: Northbridge FC v Eastfield United | [`0x7b267df7…`](https://explorer-bradbury.genlayer.com/tx/0x7b267df72cf89b7350ad47ac7fb1f0045602bc46207e489b1966c7df8920072d) | ok |
| open match 1: Harbour Town v Millvale Rovers | [`0x4074ae4e…`](https://explorer-bradbury.genlayer.com/tx/0x4074ae4ef9b52797470f61b09be87c84d2317054534529a125a6cf8332361dc4) | ok: 2 matches OPEN |
| GL_PK1 backs home with 2 | [`0x24a046e2…`](https://explorer-bradbury.genlayer.com/tx/0x24a046e2d4cf5c00d412c2b941c776af413971ea64845b08063cbe0507e287d5) | ok |
| GL_PK2 backs home with 1 | [`0xd16a4d42…`](https://explorer-bradbury.genlayer.com/tx/0xd16a4d42021dc8fa6394c20ee27fe562fa27cdd5b287d565f0b613f97c5ddd99) | ok |
| GL_PK0 backs away with 1 | [`0xb1ecf46c…`](https://explorer-bradbury.genlayer.com/tx/0xb1ecf46ced1827f5e73cf96c3e9c421b5cdddb80194c88bf5e7cdf075abea368) | ok |
| GL_PK1 backs a draw in match 1 | [`0xa018a42b…`](https://explorer-bradbury.genlayer.com/tx/0xa018a42bcdeafca24d1b70b868179729600e2577dd78090bb96a15c833e15fbf) | ok |
| bet on 'over' | [`0x1fded79a…`](https://explorer-bradbury.genlayer.com/tx/0x1fded79a0aae24a783f2980d6e1fafd3f9b2a61e77928ef76a275bf193c20a78) | rejected: an outcome is home, draw or away |
| open with the earlier meeting's date | [`0xa26b8ea9…`](https://explorer-bradbury.genlayer.com/tx/0xa26b8ea9c374832cc1263ad14825de2b30fa12941cfdaa02f02876a75ad6ed80) | rejected: the fixture date must be on the kickoff's day |
| read match 0 before kickoff | [`0x6bf3a330…`](https://explorer-bradbury.genlayer.com/tx/0x6bf3a33080a035d31eb6ced8dc3618ba96392f4c70cdf2f85e97d004ffedec28) | ok: the earlier 3-0 does not decide it, scheduled: The page lists the match as a future fixture with no result or status update. |
| claim early | [`0xdf1dba07…`](https://explorer-bradbury.genlayer.com/tx/0xdf1dba07dbb3eb06a6e86c5b2d7956968fd6f51b428a57dd36329d80c25a46ff) | rejected: no claim before the result or deadline |
| read match 0 after full time | [`0x87661e9d…`](https://explorer-bradbury.genlayer.com/tx/0x87661e9d5975bc594da308cf53c1750b5c1985102f17842ebbe27238c61d5ccb) | ok: final 2-1 (home), page pinned f4f4ec2f9e0d…, quoted: “Monday 21 December 2026 Northbridge FC 2-1 Eastfield United (FT)” |
| claim the away bet | [`0xfa894c7c…`](https://explorer-bradbury.genlayer.com/tx/0xfa894c7c02cfa0646e36e214caff6975d57b38499dedd2d6ecdcbcd50cdbc641) | rejected: a losing bet is not paid |
| pay GL_PK1 (2 of 3 on home) | [`0x95a2244f…`](https://explorer-bradbury.genlayer.com/tx/0x95a2244f4052f547d61f7df2ae013aba0777238d1ae4228705edeeb47b285d72) | ok |
| pay GL_PK2 (last home backer: the remainder) | [`0xea4888a5…`](https://explorer-bradbury.genlayer.com/tx/0xea4888a533905d8c5518a7f9149d1755a75f738c1c4bc854280d0d317a053f52) | ok: the whole 4x pool paid to the home backers |
| pay GL_PK1 again | [`0xeae2d904…`](https://explorer-bradbury.genlayer.com/tx/0xeae2d904b166d850ea4ea78330fb5c32cab10c10ea5d669719271ad86f81454c) | rejected: a bet is paid once |
| a late bet on match 1 reads the page | [`0x09993818…`](https://explorer-bradbury.genlayer.com/tx/0x099938182e8c1f90536f167fafc0e51ec2ff32cd44f9140e4a9605ba37c2492c) | ok: postponed: VOID, “Monday 21 December 2026 Harbour Town v Millvale Rovers: match postponed, waterlogged pitch. A new date will be announced.” |
| refund the draw bet in match 1 | [`0x3fb4967c…`](https://explorer-bradbury.genlayer.com/tx/0x3fb4967c455f87a77de2938d3e21c8512473301b952275e1db0e0eb7042fe6f1) | ok |

Every payout was settled from its own transfer once the paying transaction finalized:

| Payout | Kind | Finalized by | `settle_payout` | Result |
|---|---|---|---|---|
| 0 | prize 0.000266666666666666 GEN | [`0x639f06c6…`](https://explorer-bradbury.genlayer.com/tx/0x639f06c6b5e98005ea4f4d5c699c724b66854ee07e4847f4b74763ab59660522) | [`0xd6c5e22d…`](https://explorer-bradbury.genlayer.com/tx/0xd6c5e22deaedf83600065c8fa359e88d8ad48d5b61736e05369044b145f19830) | DELIVERED |
| 1 | prize 0.000133333333333334 GEN | [`0x9da314f1…`](https://explorer-bradbury.genlayer.com/tx/0x9da314f1414be9a53faa0e5234ab9867091593e5887b835341f2c3544e60396c) | [`0x81967c52…`](https://explorer-bradbury.genlayer.com/tx/0x81967c52479d504a2dfb8a2c153c0273ecc03ccb59b76eeab7205ec7aa4b68f9) | DELIVERED |
| 2 | returned 0.0001 GEN | [`0xc958749b…`](https://explorer-bradbury.genlayer.com/tx/0xc958749b886f4f757698f72963f0d34eb78a10ddc8979f6b5fdd1b07f73ed529) | [`0xc369b344…`](https://explorer-bradbury.genlayer.com/tx/0xc369b34493282e121b851941e3619f8a85045a3e13ffdb0ac4aed163cde6bbda) | DELIVERED |
| 3 | refund 0.0001 GEN | [`0xa530d197…`](https://explorer-bradbury.genlayer.com/tx/0xa530d197dd3a43075145314e0afa1249b1b7ab1f2517e1a977fe6a3677edcc73) | [`0x5d1166ee…`](https://explorer-bradbury.genlayer.com/tx/0x5d1166ee6b0d452e4b0151af95370c4c5ab5ef103e020f150ba015b5f9773e6a) | DELIVERED |


Settling the same payout again is rejected ([`0x54725e6a…`](https://explorer-bradbury.genlayer.com/tx/0x54725e6a31c9340e67310804d815470ed4c11661728278404e4881827950d645)). Afterwards the contract holds exactly what it expects plus 0.0001 GEN sent with the reverted bet on "over": Bradbury still moves such a call's value into the contract, and `get_accounting` reports it as unaccounted.

## How a match resolves

1. **A page no fan writes.** The url must be `https://` on a host the owner
   approved as the competition's own (or its subdomain); anything else is refused before it is read.
2. **Scheduled at opening.** Validators read the page when the match opens; a
   match already live, finished or called off is refused.
3. **No bets on a known result.** Bets close at kickoff, and every bet reads the
   page first: live leaves the match open but returns the stake; final or void
   decides the match in that transaction and returns the stake.
4. **One narrow question.** The LLM sees the two teams, the fixture date and the page, fenced as
   data: scheduled, live, final or void, and for final the home and away goals.
   Text over 20,000 characters is refused, never cut.
5. **Consensus on the answer, the goals and the page hash, quote checked by text.**
   Each validator reads the page itself; the leader's quote must be on its own
   copy and, for a final, carry that score and both team names.
6. **Bound to the fixture date.** The organizer gives the date the page lists the match under
   (within a day of the kickoff's UTC date). A final or void quote must give that date, so an
   earlier or later meeting of the same teams on the same page never decides the match: its line
   carries another date, and the contract and every validator refuse it.

## Where the money goes

- Stakes stay in the contract until the match ends. They leave as:
  - **prize**: pot × the bet's stake ÷ everything staked on the result; the last
    winner to claim takes the rounding remainder, so the whole pot is paid;
  - **refund**: each stake back, when the match is VOID (called off, nobody on
    the result, or no final score by the deadline);
  - **returned**: a bet placed once the match was no longer scheduled, sent straight back.
- Anyone can claim for a bet; the money always goes to the bettor.

## Payments and settlement

Every transfer is a recorded payout (sender and creation time). `settle_payout(payout_id, tx_hash, finalize_tx)`
has validators read the paying transaction (this contract's paying method for that bet or match, by the recorded
sender at the recorded time, finalized with a successful result) and its finalization, and check the
transfer was executed: `DELIVERED`, or `FAILED` and recoverable by the payee with `recover(to)`.
`get_accounting` is informational only.

## Limits

- Validators read what the page says; the owner decides which hosts count as official.
- The organizer sets the kickoff; bets close earlier in effect if the page shows the match has started.
- The page must date its result lines (a date heading next to the line counts); an undated final reads as scheduled until the deadline.
- Full-time score only: extra time counts if played, a penalty shootout does not.
- A page taken down for good keeps the stakes locked until it can be read; after
  the deadline, the first claim that reads it settles the match.

## The app

https://matchpool.cristhedev.com ([`app/`](app/)) reads finalized state and treats a write as done only when it is `FINALIZED` with `FINISHED_WITH_RETURN`
and reading the contract back shows the change. GEN amounts use BigInt only. Bets appear only before kickoff; "read the page" only before the
deadline; a claim button only for bets the contract would pay. `node app/check-actions.mjs app/index.html` (CI) asserts the controls per match state, time and bet. Claimed and delivered are shown apart: a paid bet reads as delivered only once its payout settles `DELIVERED`; a `FAILED` one shows as recoverable by the bettor.

## API

| Method | Who | Notes |
|---|---|---|
| `set_source(host, name)` | owner | approve an official host; empty name withdraws it |
| `open_match(home, away, date, url, kickoff, resolve_by)` | anyone | two different team names; `date` YYYY-MM-DD within a day of the kickoff's UTC date; kickoff within a year; deadline after kickoff, within 30 days of it; the match must be scheduled |
| `bet(match_id, outcome)` payable | anyone | home, draw or away, any stake above 0, before kickoff; returns -1 if the stake went back |
| `check(match_id)` | anyone | before the deadline; returns scheduled, live, final or void |
| `claim(bet_id)` | anyone | pays the bettor what it is owed |
| `settle_payout(payout_id, tx_hash, finalize_tx)` / `recover(to)` | anyone / payee | |
| `get_match`, `get_matches`, `get_bet`, `get_bets`, `get_sources`, `get_payout`, `get_payouts`, `get_accounting`, `get_recoverable` | view | |

## Run

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
genvm-lint check contracts/match_pool.py
pytest tests/direct -v                         # 40 tests
python deploy/shrink.py contracts/match_pool.py build/match_pool.py --pack
SWAP="…" node tests/integration/bradbury.mjs build/match_pool.py
```

Bradbury rejects deploys above ~20 KB; deploy the packed build (33.8 KB → 10.0 KB). CI re-runs the direct tests on it. The E2E pages are in [`evidence/`](evidence/).

## Tests (45 direct)

- **Opening**: the page is read; a match live, final or void is refused; only the owner approves sources; team, time and host validation; a page over the limit is refused, never cut.
- **Bets**: outcome, stake and kickoff checks; a bet on a live page goes back; a bet on a final page resolves the match and goes back.
- **Resolution**: winners share the pot pro rata with the remainder to the last; a draw; nobody on the result is VOID; postponed is VOID; no score by the deadline is VOID; a score read after the deadline still resolves; an earlier meeting of the same teams on the page never decides the match; a void must be for the fixture date; a quote not on the page, without the fixture date, a wrong score line or non-integer goals are LLM errors; validators reject different goals, answer or quote; an unreadable page moves nothing; the balance is needed.
- **Settlement**: delivered and failed payouts, recovery by the bettor, a transaction that is not this payout is rejected.

## License

MIT
