# How to Run Correspond IQ

## Option 1: Run the Standalone `.exe` (Offline Demo & Local App)

No Python or Node.js installation required on Windows.

1. Double-click `release\CorrespondIQ.exe` in File Explorer, **or** run it from PowerShell:
   ```powershell
   .\release\CorrespondIQ.exe
   ```
2. Your default browser will open automatically (at `http://127.0.0.1:8000`).
3. Click **Launch Live Demo Inbox** to load the offline triage workspace immediately (close the console window or press `Ctrl+C` to stop).

---

## Option 2: Run from Source (Development Mode)

Open two PowerShell terminals in the project root:

**Terminal 1 — Backend (FastAPI on port `8000`):**
```powershell
Set-Location ".\backend"
.\.venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000
```

**Terminal 2 — Frontend (Vite on port `5173`):**
```powershell
Set-Location ".\frontend"
npm.cmd run dev -- --host localhost --port 5173
```

Then open **http://localhost:5173** in your browser.

---

## Option 3: Rebuild `CorrespondIQ.exe`

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\build_exe.ps1
```
