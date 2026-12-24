import threading

from adafruit_servokit import ServoKit
from gpiozero import OutputDevice

# ---------- Wiring ----------
PAN_CHANNEL = 0          # PCA9685 channel for the side-to-side servo
TILT_CHANNEL = 1         # PCA9685 channel for the up-down servo
PUMP_PIN = 17            # Pi GPIO pin wired to the MOSFET module


# ---------- Safety limits (degrees) ----------
# The servos can NEVER go past these, no matter what the camera sees.
# Start narrow, widen carefully once mounted on the roof.
PAN_MIN, PAN_MAX = 45, 135
TILT_MIN, TILT_MAX = 70, 110

# Longest the pump can ever stay on, even if the main loop freezes.
# Keep this a bit longer than BURST_SEC in control.py, which ends sprays normally.
MAX_PUMP_SEC = 1.0


FRAME_W, FRAME_H = 1280, 720   # camera resolution


def clamp(value, low, high):
    return max(low, min(high, value))

class Turret:
    def __init__(self):
        self.kit = ServoKit(channels=16)
        for ch in (PAN_CHANNEL, TILT_CHANNEL):
            self.kit.servo[ch].set_pulse_width_range(500, 2500)   # DS3225 range
        self.pump = OutputDevice(PUMP_PIN, active_high=True, initial_value=False)
        self._lock = threading.Lock()   # the timer runs on its own thread, so take turns
        self._off_timer = None          # set only while the pump is on
        self._closed = False
        self.center()

    def _move(self, pan, tilt):
        pan = clamp(pan, PAN_MIN, PAN_MAX)
        tilt = clamp(tilt, TILT_MIN, TILT_MAX)
        self.kit.servo[PAN_CHANNEL].angle = pan
        self.kit.servo[TILT_CHANNEL].angle = tilt

    def center(self):
        self._move(90, 90)

    def pixel_to_angles(self, cx, cy):
        # PLACEHOLDER: straight-line mapping until we calibrate with real water.
        pan = PAN_MAX - (cx / FRAME_W) * (PAN_MAX - PAN_MIN)
        tilt = TILT_MAX - (cy / FRAME_H) * (TILT_MAX - TILT_MIN)
        return pan, tilt

    def aim(self, cx, cy):
        pan, tilt = self.pixel_to_angles(cx, cy)
        self._move(pan, tilt)
        print(f"AIM pixel ({cx}, {cy}) -> pan {pan:.0f}, tilt {tilt:.0f}")

    def fire(self, on):
        with self._lock:
            if on:
                if self._closed or self._off_timer is not None:
                    return              # shut down, or already spraying: never extend it
                timer = threading.Timer(MAX_PUMP_SEC, lambda: self._time_up(timer))
                timer.daemon = True
                self._off_timer = timer
                timer.start()           # start the countdown BEFORE the water
                self.pump.on()
            else:
                self._pump_off()
        print("PUMP ON" if on else "PUMP OFF")

    def _pump_off(self):
        self.pump.off()
        if self._off_timer is not None:
            self._off_timer.cancel()
            self._off_timer = None

    def _time_up(self, timer):
        with self._lock:
            if self._off_timer is not timer:
                return                  # that spray already ended normally
            self._pump_off()
        print("PUMP OFF (safety timer: the main loop was too slow)")

    def shutdown(self):
        with self._lock:
            self._closed = True
            self._pump_off()  # pump ALWAYS off on exit
        self.center()
