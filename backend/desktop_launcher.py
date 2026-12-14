import os
import secrets
import socket
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

from cryptography.fernet import Fernet


def _pick_port(preferred: int = 8000) -> int:
    for candidate in (preferred, 0):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", candidate))
                return int(s.getsockname()[1])
            except OSError:
                continue
    return preferred


def _ensure_local_secrets(data_dir: Path) -> None:
    keys_file = data_dir / "local_keys.env"
    existing = {}
    if keys_file.is_file():
        for line in keys_file.read_text(encoding="utf-8").splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                existing[k.strip()] = v.strip()

    changed = False
    if not existing.get("SESSION_SECRET"):
        existing["SESSION_SECRET"] = secrets.token_urlsafe(40)
        changed = True
    if not existing.get("ENCRYPTION_KEY"):
        existing["ENCRYPTION_KEY"] = Fernet.generate_key().decode("ascii")
        changed = True

    if changed:
        lines = [f"{k}={v}" for k, v in existing.items()]
        keys_file.write_text("\n".join(lines) + "\n", encoding="utf-8")

    os.environ.setdefault("SESSION_SECRET", existing["SESSION_SECRET"])
    os.environ.setdefault("ENCRYPTION_KEY", existing["ENCRYPTION_KEY"])


def _open_browser_when_ready(url: str) -> None:
    for _ in range(40):
        try:
            with urllib.request.urlopen(f"{url}/health", timeout=1) as resp:
                if resp.status == 200:
                    webbrowser.open(url)
                    return
        except Exception:
            time.sleep(0.25)


def main() -> None:
    # Ensure backend imports resolve when frozen or run directly
    backend_dir = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
    if str(backend_dir) not in sys.path:
        sys.path.insert(0, str(backend_dir))

    data_dir = Path(os.getenv("CORRESPOND_DATA_DIR", "").strip() or (Path(os.getenv("LOCALAPPDATA", str(Path.home()))) / "CorrespondIQ"))
    data_dir.mkdir(parents=True, exist_ok=True)
    os.environ["CORRESPOND_DATA_DIR"] = str(data_dir)
    _ensure_local_secrets(data_dir)

    port_env = os.getenv("CORRESPOND_PORT", "").strip()
    port = int(port_env) if port_env.isdigit() else _pick_port(8000)

    os.environ["COOKIE_SECURE"] = "false"
    os.environ["CORRESPOND_SERVE_SPA"] = "1"
    os.environ.setdefault("FRONTEND_URL", f"http://127.0.0.1:{port}")

    import uvicorn
    import main as app_main

    app_url = f"http://127.0.0.1:{port}"
    print("=" * 60)
    print("  Correspond IQ — Offline & Live Email Triage Workspace")
    print(f"  Running at: {app_url}")
    print(f"  Data folder: {data_dir}")
    print("  Press Ctrl+C or close this window to exit.")
    print("=" * 60)

    no_browser = "--no-browser" in sys.argv or os.getenv("CORRESPOND_NO_BROWSER") == "1"
    if not no_browser:
        threading.Thread(target=_open_browser_when_ready, args=(app_url,), daemon=True).start()

    uvicorn.run(app_main.app, host="127.0.0.1", port=port, log_level="warning")


if __name__ == "__main__":
    main()
