# NEXUS WinterGuard — AI-Powered Winter Infrastructure Resilience Simulator (v3.0)

> **Simulation Disclaimer:** NEXUS WinterGuard is a decision-support and educational simulation prototype. The Northstar City network, hazard rules, facilities, roads, dependencies and operational attributes are synthetic or modeled unless explicitly labeled otherwise. Outputs are scenario estimates only — not weather forecasts, predictions, engineering assessments, live road statuses, or operational restoration instructions.

## What NEXUS Does
NEXUS WinterGuard combines a winter hazard model with a unified, provenance-aware directed network across **five critical sectors** (`electricity`, `healthcare`, `telecom`, `water`, `transport`). It calculates deterministic hazard exposure, propagates service disruptions, models road passability and facility accessibility, calculates transparent 0–100 relative risk scores, explains recovery priorities, and compares winter scenarios.

## WinterGuard Features
- Three presets: Snowstorm Cascade, IceStorm Grid Crisis, and Extreme Cold Emergency.
- Editable snowfall, temperature, wind, ice accumulation, and event-duration inputs.
- Category-specific deterministic hazard rules with rule IDs and exposure explanations.
- Service states distinguish operational, exposed, degraded, failed, and protected behavior.
- Synthetic road passability and facility accessibility estimates.
- Preserved v2.0 provenance, data-quality, reset, risk, recovery, and scenario comparison behavior.

## Project Structure
- `backend/nexus/` — FastAPI backend, NetworkX graph traversal & risk engine, scenario comparator, ingestion connectors (OSM Overpass, Civic Open Data Snapshot, CSV/JSON/GeoJSON manual import), validation/quarantine, and raw artifact preservation.
- `backend/tests/` — Pytest unit and API integration tests.
- `frontend/` — React + TypeScript + Vite interactive UI with Topology & Geo Views, non-color-only severity tags, Node Inspector, Configurable Assumptions, Scenario Comparison (A vs B), and Data Administration panel.
- `infra/` — AWS SAM deployment template (`template.yaml`), PostgreSQL + PostGIS schema (`db/schema.sql`), and AWS deployment guide (`docs/AWS_DEPLOYMENT.md`).

## Local Quick Start

### 1. Run Backend (FastAPI + NetworkX)
```powershell
cd backend
python -m pip install -r requirements.txt
uvicorn nexus.api.main:app --reload --port 8000
```

### 2. Run Frontend (React + Vite)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### 3. Run Automated Tests
```powershell
cd backend
python -m pytest -v
```

## GitHub Pages Preview

Pushing to `main` builds and publishes the frontend using GitHub Actions. In the repository,
open **Settings → Pages** and set the build and deployment source to **GitHub Actions**.
The workflow publishes the frontend at `https://<owner>.github.io/WinterHack-Project/`.

GitHub Pages is static hosting only. This preview does not run the FastAPI backend, so sign-in,
simulation, and data APIs require a separately deployed backend.

## 3-Minute Demonstration Walkthrough
1. **Explore Map (0–30s):** Inspect the 17 interconnected nodes across Electricity, Water, Telecom, Healthcare, and Transport. Toggle **Topology View** vs **Geo Coordinates**, and notice solid (`verified`) vs dashed (`modeled`) vs dotted (`synthetic`) links.
2. **Scenario A (30–100s):** Click **1. Scenario A (Substation A)** in the top bar (or select Substation A and click **Simulate Failure**). Observe downstream ripple effects: `Mobile Tower B` (no backup) scores higher risk than `City General Hospital` (partial 12h backup + Solar Microgrid tie).
3. **Explain Risk & Recovery (100–140s):** Inspect the 4-factor risk breakdown (`0.35 Dependency + 0.30 Criticality + 0.20 Lack of Backup + 0.15 Exposure`), causal path chains, and the ordered **Recovery Priority Ranking**.
4. **Scenario B & Compare (140–180s):** Click **2. + Mobile Tower B** and **3. Compare A vs B** to view recalculated impacts, score deltas, and recovery rank shifts.
5. **Data Admin & Provenance:** Switch to the **Data Admin** tab, enter the dev admin key (`nexus-local-admin-dev-key`), run the bounded OSM Overpass / Civic Open-Data connectors or upload a CSV/GeoJSON file, and inspect raw artifact preservation and quarantined validation failures.
