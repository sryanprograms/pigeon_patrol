"""Tests for the decision logic. No camera, model or pump needed: time is just a number."""
import control
from control import Bird, Controller, Tracker

DT = 0.1  # pretend each frame takes 0.1 seconds


class FakeTurret:
    def __init__(self):
        self.pump_on = False
        self.aims = []

    def aim(self, cx, cy):
        self.aims.append((cx, cy))

    def fire(self, on):
        self.pump_on = on


class Sim:
    """Feeds frames to a Controller and remembers when it sprayed."""

    def __init__(self):
        self.turret = FakeTurret()
        self.c = Controller(self.turret)
        self.now = 1000.0
        self.shots = []

    def frame(self, *birds, person=False, frame_age=0.0):
        self.now += DT
        result = self.c.step([Bird(x, y, 0.8) for x, y in birds], person, self.now, frame_age)
        if result.fired:
            self.shots.append(self.now)
        return result

    def run(self, seconds, *birds, **kw):
        return [self.frame(*birds, **kw) for _ in range(round(seconds / DT))]

    def until_firing(self, *birds):
        for _ in range(100):
            if self.frame(*birds).fired:
                return
        raise AssertionError("never fired")


BIRD = (600, 300)


# ---------- 1. People ----------
def test_never_fires_while_person_in_view():
    s = Sim()
    s.run(30, BIRD, person=True)
    assert s.shots == [] and not s.turret.pump_on


def test_person_stops_a_spray_already_running():
    s = Sim()
    s.until_firing(BIRD)
    assert s.turret.pump_on
    s.frame(BIRD, person=True)
    assert not s.turret.pump_on


def test_person_appearing_while_aiming_cancels_the_shot():
    s = Sim()
    while s.c.state != "AIMING":
        s.frame(BIRD)
    s.run(3, BIRD, person=True)
    assert s.shots == []


def test_keeps_holding_after_person_leaves():
    s = Sim()
    s.frame(BIRD, person=True)
    left = s.now
    s.run(5, BIRD)
    assert s.shots and s.shots[0] - left >= control.PERSON_HOLD_SEC


def test_old_frame_is_treated_as_unsafe():
    s = Sim()
    s.run(10, BIRD, frame_age=control.MAX_FRAME_AGE_SEC + 1)
    assert s.shots == []


# ---------- 4. Spray limit ----------
def test_minimum_gap_between_sprays():
    s = Sim()
    s.run(60, BIRD)
    gaps = [b - a for a, b in zip(s.shots, s.shots[1:])]
    assert gaps and min(gaps) >= control.COOLDOWN_SEC


def test_hourly_limit_then_recovers():
    s = Sim()
    s.run(3 * 3600, BIRD)
    for start in s.shots:
        in_hour = [t for t in s.shots if start <= t < start + 3600]
        assert len(in_hour) <= control.MAX_SPRAYS_PER_HOUR
    assert len(s.shots) > control.MAX_SPRAYS_PER_HOUR  # it does come back


# ---------- 5. Servo settling ----------
def test_waits_for_servos_before_firing():
    s = Sim()
    while not s.turret.aims:
        s.frame(BIRD)
    aimed = s.now
    s.until_firing(BIRD)
    assert s.shots[0] - aimed >= control.SETTLE_SEC - 1e-6


def test_moving_bird_restarts_the_wait():
    s = Sim()
    while not s.turret.aims:
        s.frame(BIRD)
    s.run(0.3, BIRD)
    moved = (BIRD[0] + 100, BIRD[1])
    s.frame(moved)
    re_aimed = s.now
    assert s.turret.aims[-1] == moved
    s.until_firing(moved)
    assert s.shots[0] - re_aimed >= control.SETTLE_SEC - 1e-6


def test_does_not_fire_if_bird_leaves_while_aiming():
    s = Sim()
    while not s.turret.aims:
        s.frame(BIRD)
    s.run(5)
    assert s.shots == [] and s.c.state == "IDLE"


# ---------- Spray length ----------
def test_spray_ends_on_its_own():
    s = Sim()
    s.until_firing(BIRD)
    s.run(control.BURST_SEC + DT, BIRD)
    assert not s.turret.pump_on


# ---------- 6. Counting ----------
def count(frames):
    t, now, n = Tracker(), 0.0, 0
    for birds in frames:
        now += DT
        n += t.update([Bird(x, y, 0.8) for x, y in birds], now).newly_spotted
    return n


def test_one_missed_frame_is_still_the_same_pigeon():
    assert count([[BIRD]] * 10 + [[]] + [[BIRD]] * 10) == 1


def test_missed_frame_in_a_flock_does_not_jump_to_a_neighbor():
    other = (1100, 300)
    assert count([[BIRD]] + [[BIRD, other]] * 10 + [[other]] + [[BIRD, other]] * 10) == 1


def test_new_pigeon_is_counted_once_the_old_one_is_really_gone():
    other = (1100, 300)
    assert count([[BIRD]] * 10 + [[other]] * 30) == 2


def test_never_fires_on_a_frame_where_the_bird_is_missing():
    s = Sim()
    while s.c.state != "AIMING":
        s.frame(BIRD)
    s.run(0.4, BIRD)
    assert not s.frame().fired
    assert not s.frame((1100, 300)).fired
