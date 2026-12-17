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
organizer ── open_match(home, away, url, kickoff, resolve_by) ─▶ MatchPool
             url on an approved host; validators agree the match is still scheduled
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
Testnet Bradbury Phase 3 (chainId 4221, GenVM v0.4): [0x0EE28dDEd47358271EdD54c1F459c70c4e3e176E](https://explorer-bradbury.genlayer.com/address/0x0EE28dDEd47358271EdD54c1F459c70c4e3e176E)

## Bradbury evidence

Run by [`tests/integration/bradbury.mjs`](tests/integration/bradbury.mjs) on Bradbury Phase 3 (all checks passed). Contract `0x0EE28dDEd47358271EdD54c1F459c70c4e3e176E` (deploy [`0x003304af…`](https://explorer-bradbury.genlayer.com/tx/0x003304af159544cc9d4f2cb7ab4c9197b04bfeac439e1038a091c3a258280e17)), code `build/match_pool.py` (sha256 `9bb0ded4…`), deployed with one approved official host: `matchpool.cristhedev.com` (the demo Riverside Football League pages in [`evidence/`](evidence/)). Three accounts open matches, bet and claim; stakes are 0.0001 GEN units. Match **#0** (Northbridge FC v Eastfield United) takes 2 + 1 on home and 1 on away; match **#1** (Harbour Town v Millvale Rovers) takes 1 on draw. Both are read on [`round-14.html`](evidence/round-14.html) while it lists the fixtures, then the run publishes the [matchday results](evidence/round-14-final.html) at the same url: 2-1 home, match 1 postponed. [`round-13.html`](evidence/round-13.html) is an earlier, finished matchday.

Earlier runs of the same build stopped before the end and are not counted: one set kickoff two hours out and the run outlasted it (the late bet was rightly refused after kickoff; the script now sets it twelve hours out), one hit a public RPC error while waiting for a receipt, and one lost the SSH connection that publishes the results page.

| Step | Transaction | Outcome |
|---|---|---|
| approve a host as a bettor | [`0xd4433fbc…`](https://explorer-bradbury.genlayer.com/tx/0xd4433fbce4d780518f07a39bbb274790e6608b767c85f1e341ad683cee807808) | rejected: only the owner approves hosts |
| open on an unapproved host | [`0x1569615e…`](https://explorer-bradbury.genlayer.com/tx/0x1569615ee7306a32a3e223c8ae5ebaf0a1b2950b67d5b649f398d5a450b36b06) | rejected: a fan-controlled page is refused |
| open on matchday 13's result | [`0x6614e27f…`](https://explorer-bradbury.genlayer.com/tx/0x6614e27f675c1b12421c9d4a9a63f66ba58b32306ba4bb513ebade7539da9466) | rejected: a match already played is refused |
| open match 0: Northbridge FC v Eastfield United | [`0x0ca5aea3…`](https://explorer-bradbury.genlayer.com/tx/0x0ca5aea3706fb7710fbb9baf9cdd15923a775f8d1a88b922c435af03a8f072f7) | ok |
| open match 1: Harbour Town v Millvale Rovers | [`0xf8a83404…`](https://explorer-bradbury.genlayer.com/tx/0xf8a8340405f9ad940f05b3dad190935c2b316e2dc508cf48b6970c813edcc420) | ok: 2 matches OPEN |
| GL_PK1 backs home with 2 | [`0x0debb57e…`](https://explorer-bradbury.genlayer.com/tx/0x0debb57ee5b8b9bd4930d6ef56d0999997683e690c42224d87a9c7dbc50eac84) | ok |
| GL_PK2 backs home with 1 | [`0xf3e62d32…`](https://explorer-bradbury.genlayer.com/tx/0xf3e62d32aa693309fa74ed0afb0bfa6da81d8cc112a6584fc7a123be9707e91d) | ok |
| GL_PK0 backs away with 1 | [`0x752cc4ae…`](https://explorer-bradbury.genlayer.com/tx/0x752cc4aecf3d605ed79343f933edea52fa1eb2f2222366e557869407b817ba5d) | ok |
| GL_PK1 backs a draw in match 1 | [`0x849a9dd9…`](https://explorer-bradbury.genlayer.com/tx/0x849a9dd99bc77704001237a62d47bd63debd19e50ccb53dda9eaea7575e0270f) | ok |
| bet on 'over' | [`0x7bcf31bd…`](https://explorer-bradbury.genlayer.com/tx/0x7bcf31bd0a22bd5ffc5d61b17b8c87aa42ddc9602e1bc33035b3f909bf46c8e8) | rejected: an outcome is home, draw or away |
| read match 0 before kickoff | [`0x58822b93…`](https://explorer-bradbury.genlayer.com/tx/0x58822b93940de8b5743c81b11491e70040cad34ce5f0e8b3c751187bc0554953) | ok: scheduled: The page only lists the fixture and kick-off time, no result or status. |
| claim early | [`0x84946bbb…`](https://explorer-bradbury.genlayer.com/tx/0x84946bbb2553bd15f6d91f7f348bbd5e32b238116bd6bd64826bdd3b0f0beb9f) | rejected: no claim before the result or deadline |
| read match 0 after full time | [`0x54508923…`](https://explorer-bradbury.genlayer.com/tx/0x545089236e3e1f1bfe5da4b03357ea90547f56287366c8896c0f0916cb6b6bf5) | ok: final 2-1 (home), page pinned b828498a97f2…, quoted: “Result Northbridge FC 2-1 Eastfield United (FT)” |
| claim the away bet | [`0x961f5256…`](https://explorer-bradbury.genlayer.com/tx/0x961f5256466a2f463e63cd2edd7827949d710fbf05d0bf151fa15495bd762cf6) | rejected: a losing bet is not paid |
| pay GL_PK1 (2 of 3 on home) | [`0xacc267fa…`](https://explorer-bradbury.genlayer.com/tx/0xacc267fa13f7ac7bac6c623fb709f3e5bb78fa7098d2d53cf0c13ec4b71c27b1) | ok: 0.000266666666666666 GEN |
| pay GL_PK2 (last home backer: the remainder) | [`0xf18a0ac8…`](https://explorer-bradbury.genlayer.com/tx/0xf18a0ac8a4db8dd92f9435bd706ce838feea6f7e01ec551b720bc86712428f70) | ok: 0.000133333333333334 GEN, the whole 4x pot paid |
| pay GL_PK1 again | [`0xe893d4d1…`](https://explorer-bradbury.genlayer.com/tx/0xe893d4d1890223f897670382464394c42c2a682e17683e57a9df71c2fbccfab8) | rejected: a bet is paid once |
| a late bet on match 1 reads the page | [`0x2cb3fa0d…`](https://explorer-bradbury.genlayer.com/tx/0x2cb3fa0da85d6653b321fbea3ca1748d64267b0088f549c18cad64f15a6d3d09) | ok: postponed, match 1 VOID, the stake straight back; quoted: “Harbour Town v Millvale Rovers: match postponed, waterlogged pitch.” |
| refund the draw bet in match 1 | [`0x4b3d0551…`](https://explorer-bradbury.genlayer.com/tx/0x4b3d0551df85cead7c564b4501758376af48f51e6a98c4bf2f118101991394b3) | ok |

Every payout was settled from its own transfer once the paying transaction finalized:

| Payout | Kind | Finalized by | `settle_payout` | Result |
|---|---|---|---|---|
| 0 | prize 0.000266666666666666 GEN | [`0xf9ed1f25…`](https://explorer-bradbury.genlayer.com/tx/0xf9ed1f2564f4af9677bb1f4579704112744f36a5fa643616cdbea86653b19c63) | [`0x13d2898c…`](https://explorer-bradbury.genlayer.com/tx/0x13d2898cfa8dcfd89a81824e994665b146d99e2faf4e782ae30154e87d9603ff) | DELIVERED |
| 1 | prize 0.000133333333333334 GEN | [`0x07499169…`](https://explorer-bradbury.genlayer.com/tx/0x0749916980f9aa1941d22df4f52a8e6bd7b924a95fd600ceea4a5e758cb867bc) | [`0x8a821b1f…`](https://explorer-bradbury.genlayer.com/tx/0x8a821b1fde0b3d733cf16d344282e59b24c0b1b614967dc9812c0fb46fdeef5a) | DELIVERED |
| 2 | returned 0.0001 GEN | [`0x4538a96a…`](https://explorer-bradbury.genlayer.com/tx/0x4538a96a9ecd1bb7ced6546bb0da17c958c6fc34ed3735c528f9cfaf8ae194bc) | [`0x86d5c4fb…`](https://explorer-bradbury.genlayer.com/tx/0x86d5c4fb922d78f0fca976baf6c3eac03d5fe674fca931a77e6a368794286573) | DELIVERED |
| 3 | refund 0.0001 GEN | [`0xd0f2cc03…`](https://explorer-bradbury.genlayer.com/tx/0xd0f2cc03f9f65fdc0d0757ef896524db23600e02b489334e6abaca326bce20a6) | [`0x019c3989…`](https://explorer-bradbury.genlayer.com/tx/0x019c398964ca8c9553bfd8b9cabb039e8475278624f1a682e53c3462d10fc460) | DELIVERED |

Settling the same payout again is rejected ([`0x231cc66a…`](https://explorer-bradbury.genlayer.com/tx/0x231cc66ac93ae22614c574426ba7d57f6851fc1a17dfd457b4da3889828b68db)). Afterwards the contract holds exactly what it expects plus 0.0001 GEN sent with the reverted bet on "over": Bradbury still moves such a call's value into the contract, and `get_accounting` reports it as unaccounted.

## How a match resolves

1. **A page no fan writes.** The url must be `https://` on a host the owner
   approved as the competition's own (or its subdomain); anything else is refused before it is read.
2. **Scheduled at opening.** Validators read the page when the match opens; a
   match already live, finished or called off is refused.
3. **No bets on a known result.** Bets close at kickoff, and every bet reads the
   page first: live leaves the match open but returns the stake; final or void
   decides the match in that transaction and returns the stake.
4. **One narrow question.** The LLM sees the two teams and the page, fenced as
   data: scheduled, live, final or void, and for final the home and away goals.
   Text over 20,000 characters is refused, never cut.
5. **Consensus on the answer, the goals and the page hash, quote checked by text.**
   Each validator reads the page itself; the leader's quote must be on its own
   copy and, for a final, carry that score and both team names.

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
| `open_match(home, away, url, kickoff, resolve_by)` | anyone | two different team names; kickoff within a year; deadline after kickoff, within 30 days of it; the match must be scheduled |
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

## Tests (40 direct)

- **Opening**: the page is read; a match live, final or void is refused; only the owner approves sources; team, time and host validation; a page over the limit is refused, never cut.
- **Bets**: outcome, stake and kickoff checks; a bet on a live page goes back; a bet on a final page resolves the match and goes back.
- **Resolution**: winners share the pot pro rata with the remainder to the last; a draw; nobody on the result is VOID; postponed is VOID; no score by the deadline is VOID; a score read after the deadline still resolves; a quote not on the page, a wrong score line or non-integer goals are LLM errors; validators reject different goals, answer or quote; an unreadable page moves nothing; the balance is needed.
- **Settlement**: delivered and failed payouts, recovery by the bettor, a transaction that is not this payout is rejected.

## License

MIT
