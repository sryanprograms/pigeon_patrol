"""Tests for the pump's own off timer, using fake hardware so they run on a Mac."""
import importlib
import sys
import time
import types

import pytest


class FakePump:
    def __init__(self, *args, **kwargs):
        self.is_on = False

    def on(self):
        self.is_on = True

    def off(self):
        self.is_on = False


class FakeServo:
    angle = None

    def set_pulse_width_range(self, low, high):
        pass


class FakeKit:
    def __init__(self, channels):
        self.servo = [FakeServo() for _ in range(channels)]


@pytest.fixture
def turret(monkeypatch):
    kit = types.ModuleType("adafruit_servokit")
    kit.ServoKit = FakeKit
    gpio = types.ModuleType("gpiozero")
    gpio.OutputDevice = FakePump
    monkeypatch.setitem(sys.modules, "adafruit_servokit", kit)
    monkeypatch.setitem(sys.modules, "gpiozero", gpio)
    monkeypatch.delitem(sys.modules, "turret", raising=False)
    module = importlib.import_module("turret")
    monkeypatch.setattr(module, "MAX_PUMP_SEC", 0.2)  # keep the tests quick
    yield module.Turret()
    sys.modules.pop("turret", None)


def test_pump_turns_itself_off_when_the_loop_freezes(turret):
    turret.fire(True)
    assert turret.pump.is_on
    time.sleep(0.4)  # a frozen loop: nobody calls fire(False)
    assert not turret.pump.is_on


def test_repeated_fire_calls_cannot_extend_the_spray(turret):
    turret.fire(True)
    for _ in range(3):
        time.sleep(0.05)
        turret.fire(True)
    time.sleep(0.1)  # 0.25 s after the FIRST call
    assert not turret.pump.is_on


def test_old_timer_does_not_cut_off_the_next_spray(turret):
    turret.fire(True)
    time.sleep(0.12)
    turret.fire(False)
    turret.fire(True)
    time.sleep(0.12)  # the first timer would have ended by now
    assert turret.pump.is_on
    time.sleep(0.2)
    assert not turret.pump.is_on


def test_shutdown_turns_pump_off_and_blocks_firing(turret):
    turret.fire(True)
    turret.shutdown()
    assert not turret.pump.is_on
    turret.fire(True)
    assert not turret.pump.is_on
