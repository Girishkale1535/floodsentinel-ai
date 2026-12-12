# 🌊 FloodSentinel AI — Flood Prediction & Evacuation Platform

FloodSentinel AI is a real-time, research-grade flood prediction, risk assessment, and safe evacuation routing platform powered by FastAPI, React, Leaflet, and live geospatial & meteorological APIs.

---

## 🚀 Quick Start (Easiest & Most Efficient Ways to Run)

We have pre-configured everything (Python 3.12 virtual environment + NPM dependencies) and provided **one-command runners**:

### Option 1: Double-Click or Run Batch File (Windows)
Double-click [`start.bat`](file:///d:/Girish%20K/PROJECTS/FLOOD%20PROJECT/Flood_Prediction-main/flood_project/start.bat) or run from Command Prompt:
```cmd
start.bat
```

### Option 2: Unified Python Runner (Cross-Platform)
Run the concurrent runner which manages both backend and frontend with unified colored logs and graceful shutdown:
```bash
backend\.venv\Scripts\python.exe run.py
```
*(or simply `python run.py` if python is in your PATH)*

### Option 3: PowerShell Script
```powershell
.\start.ps1
```

---

## 🌐 Access Points

| Service | URL | Description |
|---|---|---|
| **Frontend Web App** | [http://localhost:5173](http://localhost:5173) | Interactive Real-Time Dashboard & Live Map |
| **Backend API** | [http://localhost:8000](http://localhost:8000) | FastAPI REST & WebSocket Server |
| **Interactive API Docs** | [http://localhost:8000/docs](http://localhost:8000/docs) | Swagger UI for testing all API endpoints |

---

## 🛠 Manual Execution (Step-by-Step)

If you prefer to run the backend and frontend in separate terminal windows:

### 1. Run the Backend
```bash
cd backend
.venv\Scripts\activate
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Run the Frontend
```bash
cd frontend
npm run dev
```

---

## 🧩 Project Architecture

```
flood_project/
├── run.py                 # Unified launcher (starts backend + frontend)
├── start.bat              # Windows 1-click launcher
├── start.ps1              # PowerShell 1-click launcher
├── backend/
│   ├── .venv/             # Isolated Python 3.12 virtual environment
│   ├── main.py            # FastAPI entry point & WebSocket broadcaster
│   ├── requirements.txt   # Backend Python dependencies
│   ├── api/               # API route handlers (weather, map, sensors, shelters, etc.)
│   ├── database/          # SQLite / SQLAlchemy connection & models
│   ├── models/            # ML models (CNN classifier, segmentation, LSTM)
│   └── services/          # Live integrations (Open-Meteo, OSM, OSRM, Alerting)
├── frontend/
│   ├── index.html         # HTML root
│   ├── package.json       # Node.js dependencies (React 19, Vite, Leaflet, Tailwind)
│   └── src/
│       ├── App.jsx        # Main application component
│       ├── components/    # UI components (MapView, CommandPanel, Alerts, etc.)
│       ├── context/       # React Context providers (RegionContext, ShelterContext)
│       ├── hooks/         # Custom hooks (useFloodData, WebSocket listeners)
│       ├── pages/         # Dashboard, AIModels, LiveMap, DataUpload
│       └── services/      # Axios API client
└── ml_training/           # Scripts to train CNN & LSTM flood models
```

---

## 📡 Live Integrated Data Sources

- **Weather & Rainfall**: [Open-Meteo API](https://open-meteo.com) (real-time precipitation, soil moisture, forecast)
- **River Discharge**: Open-Meteo Flood API (GloFAS hydrological models)
- **Elevation**: Open-Meteo Elevation API
- **Water Bodies & Critical Infrastructure**: OpenStreetMap (Overpass API)
- **Safe Evacuation Routing**: OSRM (Open Source Routing Machine)
