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


@pytest.mark.skipif(not (VIDEO.exists() and MODEL.exists()), reason="needs the test video and model")
@pytest.mark.parametrize("sig", [signal.SIGTERM, signal.SIGHUP])
def test_pump_goes_off_when_service_is_stopped(tmp_path, sig):
    (tmp_path / "yolo11n.pt").symlink_to(MODEL)
    # Blank keys: a test must never upload, even on the Pi where .env exists
    env = dict(os.environ, PYTHONUNBUFFERED="1", SUPABASE_URL="", SUPABASE_SECRET_KEY="")
    p = subprocess.Popen(
        [sys.executable, str(ROOT / "detect.py"), str(VIDEO)],
        cwd=tmp_path, env=env, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
    )
    try:
        seen = []
        for line in p.stdout:
            seen.append(line.strip())
            if "SPLASH ON" in line:
                break
        assert "SPLASH ON" in seen, seen
        p.send_signal(sig)
        after = p.communicate(timeout=30)[0].split("\n")
    finally:
        p.kill()
    assert "SPLASH OFF" in after and "SHUTDOWN" in after
    assert p.returncode == 0
