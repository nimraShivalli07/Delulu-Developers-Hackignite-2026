# Smart Email Triage & Action Board (Correspond)

khuzaima, nimra , saheera, rahman

---

## Google Cloud Console OAuth 2.0 Setup (for `http://localhost:5173`)

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create/select a project.
2. Go to **APIs & Services → Library**, search for **Gmail API**, and click **Enable**.
3. Go to **APIs & Services → OAuth consent screen**:
   - Choose **External**, fill App Name (`Correspond`), User Support Email, and Developer Contact Email.
   - Add scopes: `openid`, `email`, `profile`, and `https://www.googleapis.com/auth/gmail.readonly`.
   - Under **Test users**, add your Gmail address.
4. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - Authorized JavaScript origins: `http://localhost:5173`
   - Authorized redirect URIs: `http://localhost:8000/api/auth/google/callback`
5. Copy `backend/.env.example` to `backend/.env` and fill in:
   - `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET`
   - `TOKEN_ENCRYPTION_KEY` (e.g. run `python -c "import secrets, base64; print(base64.urlsafe_b64encode(secrets.token_bytes(32)).decode())"`)
   - `SESSION_SECRET` (random 32+ char string)
6. Restart the backend (`uvicorn main:app --host 0.0.0.0 --port 8000`) and click **Sign in with Google (OAuth 2.0)** at `http://localhost:5173`.
