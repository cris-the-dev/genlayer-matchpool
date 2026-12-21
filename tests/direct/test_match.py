"""Opening on a scheduled match, bets until kickoff, the score read by validators, pro-rata prizes, VOID refunds and payout settlement."""

import pytest

from tests.direct.conftest import AWAY, DATE, DAY, EARLIER, HOME, LINE, STAKE, bet, chain_balance, open_match, page, tick, to_hex

def check(vm, c, answer="scheduled", h=0, a=0, mid=0, **kw):
    page(vm, answer, h, a, **kw)
    tick(vm)
    return c.check(mid)

def claim(vm, c, bid, answer="scheduled", h=0, a=0, **kw):
    page(vm, answer, h, a, **kw)
    tick(vm)
    return c.claim(bid)

def book(vm, c, *bets):
    """Place (who, outcome, stake) bets; the contract then holds the stakes."""
    for who, outcome, value in bets:
        bet(vm, c, who, outcome, value)
    chain_balance(vm, sum(v for _, _, v in bets))

def test_open_reads_the_page(mp, direct_alice):
    m = mp.get_match(0)
    assert (m["status"], m["home"], m["away"], m["source"], m["pool"]) == ("OPEN", HOME, AWAY, "league.example", 0)
    assert m["organizer"].lower() == to_hex(direct_alice).lower()

@pytest.mark.parametrize("answer", ["final", "live", "void"])
def test_a_match_not_scheduled_is_refused(answer, mp, direct_vm, direct_bob):
    with direct_vm.expect_revert("not scheduled"):
        open_match(direct_vm, mp, direct_bob, answer=answer, h=2, a=1)

def test_only_the_owner_approves_sources(mp, direct_vm, direct_alice, direct_bob):
    direct_vm.sender = direct_bob
    with direct_vm.expect_revert("not authorised"):
        mp.set_source("mine.example", "Mine")
    direct_vm.sender = direct_alice
    mp.set_source("fa.example", "FA")
    assert mp.get_sources()["fa.example"] == "FA"

@pytest.mark.parametrize(
    "kw, msg",
    [
        ({"home": "X"}, "two different teams"),
        ({"away": "northbridge  fc"}, "two different teams"),
        ({"kickoff": 0}, "within a year"),
        ({"kickoff": 2, "resolve": 2}, "within 30 days"),
        ({"kickoff": 2, "resolve": 40}, "within 30 days"),
        ({"url": "https://fan.example/x"}, "not an approved source"),
        ({"url": "https://league.example.evil/x"}, "not an approved source"),
        ({"url": "http://league.example/x"}, "https url"),
        ({"date": "2029-10-06"}, "fixture date"),
        ({"date": "3 January 2030"}, "fixture date"),
        ({"date": "2030-02-30"}, "fixture date"),
    ],
)
def test_open_validation(kw, msg, mp, direct_vm, direct_bob):
    with direct_vm.expect_revert(msg):
        open_match(direct_vm, mp, direct_bob, **kw)

def test_bet_validation(mp, direct_vm, direct_bob):
    with direct_vm.expect_revert("home, draw or away"):
        bet(direct_vm, mp, direct_bob, "over")
    with direct_vm.expect_revert("stake above 0"):
        bet(direct_vm, mp, direct_bob, "home", 0)
    tick(direct_vm, 2 * DAY)
    with direct_vm.expect_revert("bets closed"):
        bet(direct_vm, mp, direct_bob, "home")

def test_a_page_over_the_limit_is_refused_never_cut(mp, direct_vm):
    with direct_vm.expect_revert("over 20000 characters"):
        check(direct_vm, mp, body="<p>" + "x " * 10_001 + "</p>")

def test_winners_share_the_pool_pro_rata(mp, direct_vm, direct_alice, direct_bob, direct_charlie, ledger):
    book(direct_vm, mp, (direct_bob, "home", STAKE), (direct_charlie, "home", 2 * STAKE), (direct_alice, "away", 3 * STAKE + 1))
    assert check(direct_vm, mp) == "scheduled" and mp.get_match(0)["status"] == "OPEN"
    assert check(direct_vm, mp, "final", 2, 1) == "final"
    m = mp.get_match(0)
    assert (m["status"], m["outcome"], m["score"], m["quote"]) == ("RESOLVED", "home", "2-1", LINE) and len(m["page_hash"]) == 64
    with direct_vm.expect_revert("this bet backed away"):
        claim(direct_vm, mp, 2)
    total = 6 * STAKE + 1
    assert claim(direct_vm, mp, 0) == total * STAKE // (3 * STAKE)
    assert claim(direct_vm, mp, 1) == total - total * STAKE // (3 * STAKE)  # last winner: the remainder
    assert ledger.paid_to(direct_bob) + ledger.paid_to(direct_charlie) == total and mp.get_match(0)["paid"] == total
    with direct_vm.expect_revert("already paid"):
        claim(direct_vm, mp, 0)

def test_a_draw(mp, direct_vm, direct_bob, direct_charlie, ledger):
    book(direct_vm, mp, (direct_bob, "draw", STAKE), (direct_charlie, "home", STAKE))
    check(direct_vm, mp, "final", 1, 1, body="<p>3 Jan 2030</p><p>Northbridge FC 1-1 Eastfield United (FT)</p>", quote="3 Jan 2030 Northbridge FC 1-1 Eastfield United")
    assert mp.get_match(0)["outcome"] == "draw" and claim(direct_vm, mp, 0) == 2 * STAKE

def test_nobody_on_the_result_refunds_everyone(mp, direct_vm, direct_bob, direct_charlie, ledger):
    book(direct_vm, mp, (direct_bob, "draw", STAKE), (direct_charlie, "away", 2 * STAKE))
    check(direct_vm, mp, "final", 2, 1)
    assert mp.get_match(0)["status"] == "VOID" and mp.get_match(0)["outcome"] == "home"
    assert claim(direct_vm, mp, 0) == STAKE and claim(direct_vm, mp, 1) == 2 * STAKE
    assert mp.get_payout(0)["kind"] == "refund"

def test_postponed_is_void(mp, direct_vm, direct_bob, ledger):
    book(direct_vm, mp, (direct_bob, "home", STAKE))
    assert check(direct_vm, mp, "void") == "void" and mp.get_match(0)["status"] == "VOID"
    assert claim(direct_vm, mp, 0) == STAKE and ledger.paid_to(direct_bob) == STAKE

def test_a_bet_once_the_match_started_goes_back(mp, direct_vm, direct_bob, direct_charlie, ledger):
    book(direct_vm, mp, (direct_bob, "home", STAKE))
    chain_balance(direct_vm, 2 * STAKE)
    assert bet(direct_vm, mp, direct_charlie, "away", answer="live") == -1
    assert ledger.paid_to(direct_charlie) == STAKE and mp.get_payout(0)["kind"] == "returned"
    assert mp.get_match(0)["status"] == "OPEN" and mp.get_match(0)["pool"] == STAKE

def test_a_bet_on_a_final_page_resolves_and_goes_back(mp, direct_vm, direct_bob, direct_charlie, ledger):
    book(direct_vm, mp, (direct_bob, "home", STAKE))
    chain_balance(direct_vm, 2 * STAKE)
    assert bet(direct_vm, mp, direct_charlie, "home", answer="final", h=2, a=1) == -1
    assert mp.get_match(0)["status"] == "RESOLVED" and ledger.paid_to(direct_charlie) == STAKE

def test_no_result_by_the_deadline_is_void(mp, direct_vm, direct_bob, ledger):
    book(direct_vm, mp, (direct_bob, "home", STAKE))
    with direct_vm.expect_revert("no final score yet"):
        claim(direct_vm, mp, 0)
    tick(direct_vm, 5 * DAY)
    with direct_vm.expect_revert("deadline passed"):
        check(direct_vm, mp)
    assert claim(direct_vm, mp, 0, "live") == STAKE and mp.get_match(0)["status"] == "VOID"

def test_a_score_read_after_the_deadline_still_resolves(mp, direct_vm, direct_bob):
    book(direct_vm, mp, (direct_bob, "home", STAKE))
    tick(direct_vm, 5 * DAY)
    assert claim(direct_vm, mp, 0, "final", 2, 1) == STAKE and mp.get_match(0)["status"] == "RESOLVED"

@pytest.mark.parametrize(
    "h, a, quote, msg",
    [
        (2, 1, "Used by every Fortune 500 company.", "not on the page"),
        (1, 2, LINE, "score line"),
        (2, 1, "Westport 0-0 Southvale (FT)", "score line"),
        ("2", 1, LINE, "whole numbers"),
    ],
)
def test_a_reading_that_does_not_match_the_page_is_refused(h, a, quote, msg, mp, direct_vm):
    with direct_vm.expect_revert(msg):
        check(direct_vm, mp, "final", h, a, quote=quote)
    assert mp.get_match(0)["status"] == "OPEN"

def test_validator_checks_score_and_quote(mp, direct_vm):
    check(direct_vm, mp, "final", 2, 1)
    stored = direct_vm._captured_validators[-1][0]
    assert direct_vm.run_validator() is True
    assert direct_vm.run_validator(leader_result={**stored, "away_goals": 2}) is False
    assert direct_vm.run_validator(leader_result={**stored, "answer": "void"}) is False
    assert direct_vm.run_validator(leader_result={**stored, "quote": "Westport 0-0 Southvale (FT)"}) is False
    assert direct_vm.run_validator(leader_result={**stored, "quote": "thursday 3 january 2030  northbridge fc  2-1 EASTFIELD united"}) is True
    assert direct_vm.run_validator(leader_result={**stored, "quote": "Northbridge FC 2-1 Eastfield United (FT)"}) is False  # no date

def test_an_earlier_meeting_of_the_same_teams_never_decides_the_match(mp, direct_vm, direct_bob, ledger):
    """The page also lists the 3-0 from October: a reading quoting it is refused, by the leader and by validators."""
    book(direct_vm, mp, (direct_bob, "home", STAKE))
    with direct_vm.expect_revert("fixture date"):
        check(direct_vm, mp, "final", 3, 0, quote=EARLIER)
    with direct_vm.expect_revert("fixture date"):
        check(direct_vm, mp, "final", 2, 1, quote="Northbridge FC 2-1 Eastfield United (FT)")
    assert mp.get_match(0)["status"] == "OPEN" and ledger.transfers == []
    check(direct_vm, mp, "final", 2, 1)
    stored = direct_vm._captured_validators[-1][0]
    assert direct_vm.run_validator(leader_result={**stored, "home_goals": 3, "away_goals": 0, "quote": EARLIER}) is False
    m = mp.get_match(0)
    assert (m["status"], m["date"], m["score"]) == ("RESOLVED", DATE, "2-1")

def test_a_void_must_be_for_the_fixture_date(mp, direct_vm):
    with direct_vm.expect_revert("fixture date"):
        check(direct_vm, mp, "void", quote="Northbridge FC v Eastfield United: match postponed, waterlogged pitch.")
    assert mp.get_match(0)["status"] == "OPEN"

def test_an_unreadable_page_moves_nothing(mp, direct_vm, direct_bob):
    book(direct_vm, mp, (direct_bob, "home", STAKE))
    tick(direct_vm, 5 * DAY)
    with direct_vm.expect_revert("unavailable"):
        claim(direct_vm, mp, 0, status=404)
    assert mp.get_match(0)["status"] == "OPEN" and mp.get_bet(0)["status"] == "HELD"

def test_a_payout_needs_the_balance(mp, direct_vm, direct_bob):
    book(direct_vm, mp, (direct_bob, "home", STAKE))
    check(direct_vm, mp, "final", 2, 1)
    chain_balance(direct_vm, 0)
    with direct_vm.expect_revert("balance below payout"):
        claim(direct_vm, mp, 0)
    assert mp.get_bet(0)["status"] == "HELD"

def won(vm, c, who):
    book(vm, c, (who, "home", STAKE))
    check(vm, c, "final", 2, 1)
    claim(vm, c, 0)

def test_delivered_prize_settles(mp, direct_vm, direct_bob, chain):
    won(direct_vm, mp, direct_bob)
    tx, fin = chain.pay(mp, 0, "claim", [0])
    assert mp.settle_payout(0, tx, fin) == "DELIVERED"
    with direct_vm.expect_revert("already settled"):
        mp.settle_payout(0, tx, fin)

def test_failed_prize_is_recoverable_by_the_bettor(mp, direct_vm, direct_bob, direct_charlie, chain, ledger):
    won(direct_vm, mp, direct_bob)
    tx, fin = chain.pay(mp, 0, "claim", [0], delivered=False)
    assert mp.settle_payout(0, tx, fin) == "FAILED" and mp.get_recoverable(to_hex(direct_bob)) == STAKE
    direct_vm.sender = direct_bob
    tick(direct_vm)
    assert mp.recover(to_hex(direct_charlie)) == STAKE and ledger.paid_to(direct_charlie) == STAKE
    with direct_vm.expect_revert("nothing to recover"):
        mp.recover(to_hex(direct_charlie))

@pytest.mark.parametrize("kw", [{"sender": "0x" + "66" * 20}, {"at": 1}, {"status": 5}, {"result": 2}, {"delivered": None}, {"method": "bet"}, {"args": [1]}])
def test_settle_rejects_a_transaction_that_is_not_this_payout(kw, mp, direct_vm, direct_bob, chain):
    won(direct_vm, mp, direct_bob)
    method, a = kw.pop("method", "claim"), kw.pop("args", [0])
    tx, fin = chain.pay(mp, 0, method, a, **{"delivered": False, **kw})
    with direct_vm.expect_revert():
        mp.settle_payout(0, tx, fin)

def test_views_page(mp, direct_vm, direct_bob):
    bet(direct_vm, mp, direct_bob, "draw")
    m = mp.get_match(0)
    assert m["pools"] == {"home": 0, "draw": STAKE, "away": 0} and m["bets"]["draw"] == 1
    assert mp.get_matches(0, 10)["total"] == 1 and mp.get_bets(0, 0, 10)["items"][0]["outcome"] == "draw"
    assert mp.get_bets(1, 0, 10)["items"] == []
