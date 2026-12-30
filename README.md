# Optivra Intelligence

Internal B2B sales intelligence, lead discovery, digital research, and pipeline automation platform for **Optivra** (https://optivra.in).

## Architecture

- **Frontend (`frontend/`)**: Next.js (App Router), TypeScript, Tailwind CSS, Zod, React Hook Form, Lucide icons, Recharts.
- **Backend (`backend/`)**: Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy 2.0, modular AI agent architecture, SSRF-safe website crawler (BeautifulSoup + optional Playwright), encrypted SMTP delivery.
- **Database**: PostgreSQL (Supabase-compatible) via `backend/migrations/001_initial_schema.sql`. Supports local SQLite fallback for development when `DATABASE_URL` is unset.
- **AI Providers**: Local Ollama (`http://localhost:11434`) by default, optional OpenAI API adapter. Never fabricates AI findings when offline.

## Quick Start (Local Development)

### 1. Environment Variables
Copy `.env.example` to `backend/.env` and `frontend/.env.local` and configure values. **Never commit `.env` files.**

### 2. Backend (FastAPI — requires Python 3.11+)
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# Install dependencies:
pip install -r requirements.txt
# Run server (auto-initializes SQLite dev DB if DATABASE_URL is not Postgres):
uvicorn app.main:app --reload --port 8000
```
API docs: http://localhost:8000/docs

### 3. Frontend (Next.js)
```bash
cd frontend
npm.cmd install
npm.cmd run dev
```
App: http://localhost:3000

### 4. PostgreSQL / Supabase Setup
Run `backend/migrations/001_initial_schema.sql` in your Supabase SQL Editor or Postgres instance, then set `DATABASE_URL=postgresql://...` in `backend/.env`.

### 5. Local AI (Ollama)
```bash
ollama serve
ollama pull llama3.1:8b
```
Update `OLLAMA_MODEL` in `backend/.env` or in **Integrations** / **Settings**.

## Data Integrity & Compliance

- **No fabricated metrics**: When the database is empty, the dashboard shows zero real counts and guided onboarding.
- **Strict DEMO isolation**: Optional test fixtures are tagged `is_demo = true` and visibly badged `DEMO DATA`. They are excluded from live lead totals by default.
- **Human-approval default**: Email campaigns and follow-ups require explicit human approval before sending and enforce daily caps, suppression lists, and opt-out checks.
- **Permitted discovery only**: Never scrapes Google Maps or bypasses provider terms. Uses modular licensed/open search providers (OpenStreetMap Overpass, Brave Search API, Serper API, CSV import).
- **SSRF protection**: Website crawler blocks private/loopback/link-local/metadata IP ranges, enforces size and timeout limits, and validates redirects.

## Default Dev Account (only when `ALLOW_DEV_SEED=true`)
No hardcoded credentials are shipped in production. On first run with an empty `users` table, use `/login` → **Initialize Admin Account** (only enabled while zero users exist) to create your founder/admin account.
