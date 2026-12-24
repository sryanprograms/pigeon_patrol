import sys
import csv
import os
import signal
import time
from datetime import datetime

import cv2
from ultralytics import YOLO

from control import Bird, Controller, SprayLog
from uploader import Uploader

SOURCE = sys.argv[1] if len(sys.argv) > 1 else "data/pigeons.mov"
BIRD_CLASS = 14         # COCO class id for bird
PERSON_CLASS = 0        # COCO class id for person
CONF_THRESHOLD = 0.3    # tune later
PERSON_CONF = 0.25      # lower than for birds on purpose: when unsure, don't fire

SHOW_WINDOW = False     # False on the Pi (no screen), True on your Mac
frame_count = 0
fps_start = time.time()

# Aiming, timing and spray limits are in control.py
LOG_PATH = "shots.csv"
SPRAY_LOG_PATH = "sprays.json"   # recent spray times, so a restart keeps the limits

AQUA = (255, 200, 0)
YELLOW = (80, 220, 255)
WHITE = (255, 255, 255)
GRAY = (200, 200, 200)
RED = (60, 60, 255)

SNAPSHOT_DIR = "snapshots"
os.makedirs(SNAPSHOT_DIR, exist_ok=True)

model = YOLO("yolo11n.pt")
uploader = Uploader()

if SOURCE == "camera":
    from picamera2 import Picamera2
    picam = Picamera2()
    config = picam.create_video_configuration(main={"size": (1280, 720), "format": "RGB888"})
    picam.configure(config)
    picam.start()
    from libcamera import controls
    picam.set_controls({"AfMode": controls.AfModeEnum.Continuous})
    time.sleep(1)

    def read_frame():
        return True, picam.capture_array()
else:
    cap = cv2.VideoCapture(SOURCE)

    def read_frame():
        return cap.read()


class MockTurret:
    """Stand-in for the real turret. Same methods, just prints."""

    def aim(self, cx, cy):
        print(f"AIM at ({cx}, {cy})")

    def fire(self, on):
        print("SPLASH ON" if on else "SPLASH OFF")

    def shutdown(self):
        print("SHUTDOWN")


USE_REAL_TURRET = False   # flip to True once servos + pump are wired

if USE_REAL_TURRET:
    from turret import Turret
    turret = Turret()
else:
    turret = MockTurret()


def draw_marker(frame, cx, cy, size):
    # Thin, faint ring on every detected bird
    cv2.circle(frame, (cx, cy), size, GRAY, 1, cv2.LINE_AA)
    cv2.circle(frame, (cx, cy), 2, GRAY, -1, cv2.LINE_AA)


def to_bird(box):
    x1, y1, x2, y2 = box.xyxy[0].tolist()
    size = int(max(x2 - x1, y2 - y1) / 2) + 10
    return Bird(int((x1 + x2) / 2), int((y1 + y2) / 2), float(box.conf), size)


stop_requested = False


def stop_signal(signum, frame):
    # Only set a flag; the main loop checks it before each frame. Raising an error or
    # printing here could interrupt turret.py halfway through switching the pump.
    global stop_requested
    stop_requested = True


def log_shot(cx, cy, conf, raw_image, annotated_image):
    ts = datetime.now().strftime("%Y%m%d_%H%M%S_%f")
    raw_path = os.path.join(SNAPSHOT_DIR, f"shot_{ts}.jpg")
    ann_path = os.path.join(SNAPSHOT_DIR, f"shot_{ts}_annotated.jpg")
    cv2.imwrite(raw_path, raw_image)
    cv2.imwrite(ann_path, annotated_image)

    new_file = not os.path.exists(LOG_PATH)
    with open(LOG_PATH, "a", newline="") as f:
        writer = csv.writer(f)
        if new_file:
            writer.writerow(["timestamp", "cx", "cy", "confidence", "snapshot", "annotated"])
        writer.writerow([datetime.now().isoformat(timespec="seconds"), cx, cy, round(conf, 2), raw_path, ann_path])

    return raw_path, ann_path


def draw_scope(frame, cx, cy, size, conf, color=AQUA):
    r = size
    aa = cv2.LINE_AA

    overlay = frame.copy()
    cv2.circle(overlay, (cx, cy), r, color, -1, aa)
    cv2.addWeighted(overlay, 0.12, frame, 0.88, 0, frame)

    cv2.circle(frame, (cx, cy), r, color, 2, aa)

    tick = max(6, r // 4)
    cv2.line(frame, (cx, cy - r), (cx, cy - r + tick), color, 2, aa)
    cv2.line(frame, (cx, cy + r), (cx, cy + r - tick), color, 2, aa)
    cv2.line(frame, (cx - r, cy), (cx - r + tick, cy), color, 2, aa)
    cv2.line(frame, (cx + r, cy), (cx + r - tick, cy), color, 2, aa)

    cv2.circle(frame, (cx, cy), 3, WHITE, -1, aa)

    label = f"pigeon {conf:.0%}"
    (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 1)
    lx, ly = cx - tw // 2, cy - r - 10
    cv2.rectangle(frame, (lx - 6, ly - th - 6), (lx + tw + 6, ly + 4), color, -1)
    cv2.putText(frame, label, (lx, ly), cv2.FONT_HERSHEY_SIMPLEX, 0.5, WHITE, 1, aa)


# Ctrl+C sends SIGINT, "systemctl stop" sends SIGTERM and closing an SSH window sends SIGHUP.
# Without this, they could stop Python before the cleanup turns the pump off.
signal.signal(signal.SIGINT, stop_signal)
signal.signal(signal.SIGTERM, stop_signal)
if signal.getsignal(signal.SIGHUP) != signal.SIG_IGN:   # "nohup" means keep running, so respect it
    signal.signal(signal.SIGHUP, stop_signal)

spray_log = SprayLog(SPRAY_LOG_PATH)
recent_sprays = spray_log.load()
print(f"Sprays in the last hour: {len(recent_sprays)}")
controller = Controller(turret, recent_sprays, spray_log.save)

try:
    while not stop_requested:
        frame_time = time.monotonic()
        ok, frame = read_frame()
        if not ok:
            break
        raw = frame.copy()  # clean frame, no overlays, for training data later

        results = model(frame, classes=[PERSON_CLASS, BIRD_CLASS],
                        conf=min(PERSON_CONF, CONF_THRESHOLD), verbose=False)
        boxes = results[0].boxes
        people = [b for b in boxes if int(b.cls) == PERSON_CLASS and float(b.conf) >= PERSON_CONF]
        birds = [to_bird(b) for b in boxes if int(b.cls) == BIRD_CLASS and float(b.conf) >= CONF_THRESHOLD]

        # ---------- Decide: aim, spray or wait ----------
        now = time.monotonic()
        result = controller.step(birds, bool(people), now, frame_age=now - frame_time)
        target = result.track.bird

        # ---------- Drawing ----------
        for b in birds:
            draw_marker(frame, b.cx, b.cy, 12)   # faint ring on every bird the model sees
        for p in people:
            x1, y1, x2, y2 = map(int, p.xyxy[0].tolist())
            cv2.rectangle(frame, (x1, y1), (x2, y2), RED, 2)
        if target:
            color = YELLOW if result.track.confirmed else AQUA
            draw_scope(frame, target.cx, target.cy, target.size, target.conf, color)

        # ---------- Logging ----------
        if result.track.newly_spotted:
            uploader.send("spotted", target.conf, target.cx, target.cy)
        if result.fired:
            raw_path, ann_path = log_shot(target.cx, target.cy, target.conf, raw, frame)
            uploader.send("sprayed", target.conf, target.cx, target.cy, raw_path, ann_path)

        # ---------- On-screen status ----------
        status_color = AQUA if controller.state == "FIRING" else WHITE
        cv2.putText(frame, controller.status(now), (20, 40), cv2.FONT_HERSHEY_SIMPLEX, 0.8, status_color, 2, cv2.LINE_AA)

        # FPS readout every 30 frames
        frame_count += 1
        if frame_count % 30 == 0:
            fps = 30 / (time.time() - fps_start)
            print(f"FPS: {fps:.1f}")
            fps_start = time.time()

        if SHOW_WINDOW:
            cv2.imshow("Pigeon Patrol", frame)
            if cv2.waitKey(1) & 0xFF == ord("q"):
                break

finally:
    # Runs on Ctrl+C, a crash or a service stop: pump off, turret centered.
    # A second stop signal must not interrupt this.
    for sig in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
        signal.signal(sig, signal.SIG_IGN)
    turret.fire(False)
    turret.shutdown()
    if SOURCE == "camera":
        picam.stop()
    else:
        cap.release()
    cv2.destroyAllWindows()
