"""Runs the real detect.py on the test video, then stops it the way a service gets stopped."""
import os
import signal
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
VIDEO = ROOT / "data" / "pigeons.mov"
MODEL = ROOT / "yolo11n.pt"


pytestmark = pytest.mark.skipif(not (VIDEO.exists() and MODEL.exists()), reason="needs the test video and model")


def start_and_wait_for_spray(folder, *before):
    (folder / "yolo11n.pt").symlink_to(MODEL)
    # Blank keys: a test must never upload, even on the Pi where .env exists
    env = dict(os.environ, PYTHONUNBUFFERED="1", SUPABASE_URL="", SUPABASE_SECRET_KEY="")
    p = subprocess.Popen(
        [*before, sys.executable, str(ROOT / "detect.py"), str(VIDEO)],
        cwd=folder, env=env, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
    )
    seen = []
    for line in p.stdout:
        seen.append(line.strip())
        if "SPLASH ON" in line:
            return p
    raise AssertionError(f"never sprayed: {seen}")


@pytest.mark.parametrize("sig", [signal.SIGINT, signal.SIGTERM, signal.SIGHUP])
def test_pump_goes_off_when_service_is_stopped(tmp_path, sig):
    p = start_and_wait_for_spray(tmp_path)
    try:
        p.send_signal(sig)
        after = p.communicate(timeout=30)[0].split("\n")
    finally:
        p.kill()
    assert "SPLASH OFF" in after and "SHUTDOWN" in after
    assert p.returncode == 0
    assert (tmp_path / "sprays.json").exists()    # remembered for the next start


def test_nohup_keeps_running_when_the_terminal_closes(tmp_path):
    p = start_and_wait_for_spray(tmp_path, "nohup")
    try:
        p.send_signal(signal.SIGHUP)
        with pytest.raises(subprocess.TimeoutExpired):
            p.wait(timeout=2)
        p.send_signal(signal.SIGTERM)    # a real stop still works
        assert "SHUTDOWN" in p.communicate(timeout=30)[0]
    finally:
        p.kill()
