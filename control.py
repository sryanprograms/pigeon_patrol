"""Decides when to aim and when to spray.

No camera, model or pump code lives in here, so all of it can be tested on a Mac.
detect.py calls Controller.step() once per frame.

"now" is always time.monotonic(): a stopwatch that only counts up. The Pi's normal
clock can jump when it syncs with the internet, which would break these timers.
"""
import json
import math
import os
import time
from collections import deque
from dataclasses import dataclass

# ---------- Tracking ----------
CONFIRM_FRAMES = 5         # frames in a row needed to confirm
MAX_JUMP = 150             # pixels: farther than this = probably a different bird
LOST_SEC = 1.0             # a bird can vanish this long and still be the same bird

# ---------- People ----------
PERSON_HOLD_SEC = 2.0      # keep holding fire this long after a person was last seen
MAX_FRAME_AGE_SEC = 1.0    # a picture older than this can't prove nobody is there

# ---------- Aiming ----------
SETTLE_SEC = 0.5           # let the servos stop moving before firing
AIM_TOLERANCE = 40         # pixels: if the bird moves more than this, aim again

# ---------- Spraying ----------
BURST_SEC = 0.5            # how long each spray lasts (turret.py has its own backup limit)
COOLDOWN_SEC = 10.0        # wait after a spray before the next one
MAX_SPRAYS_PER_HOUR = 20


@dataclass
class Bird:
    cx: int
    cy: int
    conf: float
    size: int = 0          # only used for drawing


@dataclass
class Track:
    bird: Bird | None      # the bird we're following, or None if it isn't in this frame
    confirmed: bool = False
    newly_spotted: bool = False   # True once per pigeon


@dataclass
class Result:
    track: Track
    fired: bool            # True only on the frame where a spray starts


def distance(a, b):
    return ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5


class Tracker:
    """Follows one bird at a time, and remembers it through short gaps."""

    def __init__(self):
        self.streak = 0            # frames in a row we've seen the bird
        self.last_center = None    # where it was last seen
        self.last_seen = 0.0
        self.counted = False       # has this pigeon been counted yet?
        self.target_id = 0         # goes up by one for every new pigeon

    def update(self, birds, now):
        if self.last_center is not None and now - self.last_seen > LOST_SEC:
            self.last_center = None    # gone too long, free to pick another bird
            self.streak = 0

        if self.last_center is None:
            if not birds:
                return Track(None)
            bird = max(birds, key=lambda b: b.conf)
            self.streak = 0
            self.counted = False
            self.target_id += 1
        else:
            bird = min(birds, key=lambda b: distance((b.cx, b.cy), self.last_center), default=None)
            if bird is None or distance((bird.cx, bird.cy), self.last_center) > MAX_JUMP:
                # Our bird is missing. Wait for it instead of jumping to a neighbor.
                self.streak = 0
                return Track(None)

        self.streak += 1
        self.last_center = (bird.cx, bird.cy)
        self.last_seen = now
        confirmed = self.streak >= CONFIRM_FRAMES
        newly_spotted = confirmed and not self.counted
        if newly_spotted:
            self.counted = True
        return Track(bird, confirmed, newly_spotted)


class SprayLog:
    """Remembers recent sprays in a small file, so a restart can't reset the spray limits.

    The file uses normal clock time, because the monotonic stopwatch restarts with the Pi.
    """

    def __init__(self, path):
        self.path = path

    def load(self):
        """Spray times from the last hour, as time.monotonic() values, oldest first."""
        now = time.monotonic()
        try:
            with open(self.path) as f:
                saved = [float(t) for t in json.load(f)]
            if not all(math.isfinite(t) for t in saved):
                raise ValueError("bad time")
        except FileNotFoundError:
            return []
        except (OSError, ValueError, TypeError) as e:
            print(f"Can't read {self.path} ({e}), so no spraying for an hour")
            return [now] * MAX_SPRAYS_PER_HOUR
        # A time in the future means the clock went backwards: count it as just now
        ages = [max(0.0, time.time() - t) for t in saved]
        return sorted(now - age for age in ages if age < 3600)

    def save(self, sprays):
        """Returns True if saved. Writes a new file first, so a power cut can't leave half a file."""
        offset = time.time() - time.monotonic()
        temp = f"{self.path}.tmp"
        try:
            with open(temp, "w") as f:
                json.dump([t + offset for t in sprays], f)
                f.flush()
                os.fsync(f.fileno())
            os.replace(temp, self.path)
            return True
        except OSError as e:
            print(f"Not spraying: can't save {self.path} ({e})")
            return False


class Controller:
    """States: IDLE -> TRACKING -> AIMING -> FIRING -> COOLDOWN -> IDLE"""

    def __init__(self, turret, sprays=(), save_sprays=lambda sprays: True):
        self.turret = turret
        self.save_sprays = save_sprays
        self.tracker = Tracker()
        self.state = "IDLE"
        self.state_start = 0.0
        self.aimed_at = None       # pixel the servos are pointing at
        self.aimed_id = None       # which pigeon that was
        self.hold_until = None     # no firing before this time (person seen)
        self.sprays = deque(sprays)    # start times of sprays in the last hour

    def _set_state(self, state, now):
        self.state, self.state_start = state, now

    def _aim(self, bird, now):
        self.turret.aim(bird.cx, bird.cy)
        self.aimed_at = (bird.cx, bird.cy)
        self.aimed_id = self.tracker.target_id
        self._set_state("AIMING", now)    # restarts the settle timer

    def _under_hourly_limit(self, now):
        while self.sprays and now - self.sprays[0] >= 3600:
            self.sprays.popleft()
        return len(self.sprays) < MAX_SPRAYS_PER_HOUR

    def _spray_allowed(self, now):
        # The gap check matters after a restart, when there is no COOLDOWN state to wait in
        recent = self.sprays and now - self.sprays[-1] < COOLDOWN_SEC
        return self._under_hourly_limit(now) and not recent

    def step(self, birds, person_seen, now, frame_age=0.0):
        # People first: this check comes before anything that could spray
        if person_seen or frame_age > MAX_FRAME_AGE_SEC:
            self.hold_until = now + PERSON_HOLD_SEC
        holding = self.hold_until is not None and now < self.hold_until

        if holding and self.state == "FIRING":
            self.turret.fire(False)
            self._set_state("COOLDOWN", now)
        elif holding and self.state == "AIMING":
            self._set_state("TRACKING", now)

        track = self.tracker.update(birds, now)
        elapsed = now - self.state_start
        fired = False

        if self.state in ("IDLE", "TRACKING"):
            self.state = "TRACKING" if track.bird else "IDLE"
            if track.confirmed and not holding and self._spray_allowed(now):
                self._aim(track.bird, now)

        elif self.state == "AIMING":
            if self.tracker.last_center is None or self.tracker.target_id != self.aimed_id:
                self._set_state("TRACKING" if track.bird else "IDLE", now)    # lost our bird
            elif track.confirmed:
                if distance((track.bird.cx, track.bird.cy), self.aimed_at) > AIM_TOLERANCE:
                    self._aim(track.bird, now)
                elif elapsed >= SETTLE_SEC:
                    self.sprays.append(now)
                    if self.save_sprays(self.sprays):
                        self._set_state("FIRING", now)
                        self.turret.fire(True)
                        fired = True
                    else:
                        self.sprays.pop()
                        self._set_state("COOLDOWN", now)    # try again later

        elif self.state == "FIRING":
            if elapsed >= BURST_SEC:
                self.turret.fire(False)
                self._set_state("COOLDOWN", now)

        elif self.state == "COOLDOWN":
            if elapsed >= COOLDOWN_SEC:
                self._set_state("IDLE", now)
                self.tracker.streak = 0    # must re-confirm before the next shot

        return Result(track, fired)

    def status(self, now):
        """Short text for the on-screen display."""
        if self.hold_until is not None and now < self.hold_until:
            return "HOLDING FIRE"
        if self.state == "TRACKING":
            if not self._under_hourly_limit(now):
                return "HOURLY LIMIT"
            return f"TRACKING  {min(self.tracker.streak, CONFIRM_FRAMES)}/{CONFIRM_FRAMES}"
        return self.state
