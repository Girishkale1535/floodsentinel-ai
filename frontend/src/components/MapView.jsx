import { MapContainer, TileLayer, ZoomControl, useMap } from 'react-leaflet'
import { useEffect, useState, useRef } from 'react'
import 'leaflet/dist/leaflet.css'
import FloodLayer from './FloodLayer'
import SensorLayer from './SensorLayer'
import EvacuationRoutes from './EvacuationRoutes'
import CriticalInfrastructureLayer from './CriticalInfrastructureLayer'
import EmergencySignalsLayer from './EmergencySignalsLayer'
import ShelterLayer from './ShelterLayer'
import { useShelter } from '../context/ShelterContext'
import useEmergencySignals from '../hooks/useEmergencySignals'
import { createEmergencySignal, deleteEmergencySignal, updateEmergencySignal } from '../services/api'

const TILE_LAYERS = {
  operational: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
  },
  terrain: {
    url: 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
    attribution: '&copy; Google Hybrid Satellite &mdash; High-Res Imagery',
  },
  streets: {
    url: 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    attribution: '&copy; Google Street Navigation',
  },
}

function RegionFlyTo({ center, zoom, bbox }) {
  const map = useMap()
  const prevKeyRef = useRef(null)

  useEffect(() => {
    const lat = center?.[0]
    const lng = center?.[1]
    const bboxKey = bbox ? bbox.join(',') : ''
    const currentKey = `${lat?.toFixed(5)}_${lng?.toFixed(5)}_${zoom}_${bboxKey}`

    // Only fly to new position when region coordinates actually change
    if (prevKeyRef.current === currentKey) return
    prevKeyRef.current = currentKey

    if (bbox && bbox.length === 4) {
      map.fitBounds([[bbox[0], bbox[1]], [bbox[2], bbox[3]]], { animate: true, duration: 1.2 })
    } else if (center && lat !== undefined && lng !== undefined) {
      map.flyTo([lat, lng], zoom || 12, { duration: 1.2 })
    }
  }, [center, zoom, bbox, map])
  return null
}

// Invalidate map size when fullscreen changes
function MapResizer({ isFullscreen }) {
  const map = useMap()
  useEffect(() => {
    setTimeout(() => map.invalidateSize(), 300)
  }, [isFullscreen, map])
  return null
}

function MapCapture({ onMap }) {
  const map = useMap()
  useEffect(() => {
    onMap?.(map)
  }, [map, onMap])
  return null
}

function PinLocationHandler({ active, onPick }) {
  const map = useMap()
  useEffect(() => {
    if (!active) return
    const container = map.getContainer()
    container.style.cursor = 'crosshair'
    const handler = (e) => {
      onPick(e.latlng.lat, e.latlng.lng)
    }
    map.once('click', handler)
    return () => {
      container.style.cursor = ''
      map.off('click', handler)
    }
  }, [active, map, onPick])
  return null
}

function getOrCreateSignalId() {
  const key = 'fs_signal_id'
  const existing = localStorage.getItem(key)
  if (existing) return existing
  const id = (globalThis.crypto?.randomUUID?.() || `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`).slice(0, 64)
  localStorage.setItem(key, id)
  return id
}

function getSignalId() {
  return localStorage.getItem('fs_signal_id')
}

function clearSignalId() {
  localStorage.removeItem('fs_signal_id')
}

export default function MapView({ layers = {}, riskScore, selectedRouteId, center = [18.5204, 73.8567], zoom = 12, bbox, viewMode = 'operational', setViewMode, isFullscreen, toggleFullscreen, onOfferShelter }) {
  const { selectedShelter, shelterRoute, routeLoading, cancelNavigation, activeOriginLabel, setExactLocation } = useShelter()
  const tile = TILE_LAYERS[viewMode] || TILE_LAYERS.operational
  // Reduce overlay opacity in terrain mode
  const overlayOpacity = viewMode === 'terrain' ? 0.65 : 1.0
  const [map, setMap] = useState(null)
  const [pinMode, setPinMode] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [reportBusy, setReportBusy] = useState(false)
  const [geoError, setGeoError] = useState(null)

  const { signals, counts, refresh } = useEmergencySignals({
    getMapBounds: () => map?.getBounds?.(),
    pollMs: 5000,
  })

  async function getPosition() {
    setGeoError(null)
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation not supported'))
        return
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        (err) => reject(err),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 }
      )
    })
  }

  async function submitStatus(status) {
    setReportBusy(true)
    try {
      const { lat, lng } = await getPosition()
      const existingId = getSignalId()
      if (existingId) {
        try {
          await updateEmergencySignal(existingId, { status })
        } catch {
          await createEmergencySignal({ lat, lng, status, signal_id: existingId })
        }
      } else {
        const signal_id = getOrCreateSignalId()
        await createEmergencySignal({ lat, lng, status, signal_id })
      }
      await refresh()
      setReportOpen(false)
    } catch (e) {
      console.warn('Status submit failed:', e)
      setGeoError(e?.message || 'Unable to report status')
    } finally {
      setReportBusy(false)
    }
  }

  async function removeMySignal() {
    const signal_id = getSignalId()
    if (!signal_id) return
    setReportBusy(true)
    try {
      await deleteEmergencySignal(signal_id)
      clearSignalId()
      await refresh()
      setReportOpen(false)
    } catch (e) {
      console.warn('Remove signal failed:', e)
      setGeoError(e?.message || 'Unable to remove signal')
    } finally {
      setReportBusy(false)
    }
  }

  return (
    <div className="w-full h-full relative">
      <MapContainer center={center} zoom={zoom} zoomControl={false}
        style={{ height: '100%', width: '100%' }} className="z-0">
        <RegionFlyTo center={center} zoom={zoom} bbox={bbox} />
        <MapResizer isFullscreen={isFullscreen} />
        <MapCapture onMap={setMap} />
        <PinLocationHandler
          active={pinMode}
          onPick={(lat, lng) => {
            setExactLocation(lat, lng)
            setPinMode(false)
          }}
        />
        <TileLayer key={viewMode} attribution={tile.attribution} url={tile.url} />

        <div style={{ opacity: overlayOpacity }}>
          {layers.floodPrediction && <FloodLayer riskScore={riskScore} />}
          {layers.criticalInfrastructure && <CriticalInfrastructureLayer />}
          {layers.waterSensors && <SensorLayer sensors={[]} />}
          {layers.evacuationRoutes && <EvacuationRoutes routes={[]} selectedRouteId={selectedRouteId} />}
        </div>

        <EmergencySignalsLayer signals={signals} />
        <ShelterLayer />

        <ZoomControl position="bottomright" />
      </MapContainer>

      {/* Fullscreen Toggle Button */}
      <button
        onClick={toggleFullscreen}
        className="absolute top-3 right-3 z-[1000] flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border transition-all text-[10px] font-medium"
        style={{
          background: isFullscreen ? 'rgba(239,68,68,0.15)' : 'rgba(15,23,42,0.85)',
          backdropFilter: 'blur(12px)',
          borderColor: isFullscreen ? 'rgba(239,68,68,0.3)' : 'rgba(255,255,255,0.1)',
          color: isFullscreen ? '#fca5a5' : '#94a3b8',
        }}
        title={isFullscreen ? 'Exit Tactical Mode' : 'Enter Tactical Mode'}
      >
        {isFullscreen ? '✕ Exit Tactical' : '⛶ Tactical Mode'}
      </button>

      {/* Top Map Style Quick Switcher */}
      <div className="absolute top-3 left-3 z-[1000] flex items-center gap-1 p-1 rounded-lg border border-white/10 bg-[#0f172a]/90 backdrop-blur shadow-xl">
        {[
          { id: 'operational', label: 'Dark GIS', icon: '⬛' },
          { id: 'terrain', label: 'Live Satellite', icon: '🛰️' },
          { id: 'streets', label: 'Streets', icon: '🗺️' },
        ].map((mode) => (
          <button
            key={mode.id}
            onClick={() => setViewMode?.(mode.id)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold transition-all ${
              viewMode === mode.id
                ? 'bg-blue-500/25 text-blue-300 border border-blue-500/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent'
            }`}
          >
            <span>{mode.icon}</span>
            <span>{mode.label}</span>
          </button>
        ))}
      </div>

      {/* Fullscreen mode info badge */}
      {isFullscreen && (
        <div className="absolute top-3 left-64 z-[1000] flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#0f172a]/90 backdrop-blur border border-white/10">
          <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></div>
          <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Tactical Mode</span>
        </div>
      )}

      {/* Active Navigation Route Banner with Cancel/Remove option */}
      {selectedShelter && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-[1100] flex items-center gap-3 px-3.5 py-2 rounded-xl border border-green-500/35 bg-[#0b1224]/95 backdrop-blur shadow-2xl">
          <div className="flex items-center gap-2">
            <span className="text-sm">🧭</span>
            <div>
              <div className="text-[11px] font-bold text-slate-100 leading-tight">
                Navigating to {selectedShelter.name || 'Community Shelter'}
              </div>
              <div className="text-[9px] font-mono text-slate-400">
                From: {activeOriginLabel}
              </div>
              <div className="text-[9px] font-mono text-green-300">
                {routeLoading
                  ? 'Computing safest route…'
                  : shelterRoute?.routes?.[0]
                    ? `${shelterRoute.routes[0].distance_km} km • ${shelterRoute.routes[0].duration_min} min`
                    : 'Route active'}
              </div>
            </div>
          </div>
          <button
            onClick={cancelNavigation}
            className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-red-500/20 border border-red-500/35 text-red-200 hover:bg-red-500/30 transition-colors"
            title="Cancel and remove navigation route"
          >
            ✕ Cancel Route
          </button>
        </div>
      )}

      {/* Floating Emergency Signal Button */}
      <button
        onClick={() => { setGeoError(null); setReportOpen(true) }}
        className="absolute bottom-5 left-5 z-[1200] flex items-center gap-2 px-3 py-2 rounded-xl border border-white/10 bg-[#0f172a]/90 backdrop-blur text-slate-100 text-[11px] font-bold shadow-lg hover:border-white/20 transition-all"
        title="Report My Status"
      >
        <span className="text-base">📍</span>
        Report My Status
        <span className="ml-1 text-[9px] font-mono text-slate-400">{counts.help + counts.stranded + counts.safe}</span>
      </button>

      {/* Floating Pin Exact Location Button */}
      <button
        onClick={() => setPinMode(p => !p)}
        className={`absolute bottom-5 left-48 z-[1200] flex items-center gap-1.5 px-3 py-2 rounded-xl border backdrop-blur text-[11px] font-bold shadow-lg transition-all ${
          pinMode
            ? 'border-cyan-400/60 bg-cyan-500/25 text-cyan-200'
            : 'border-white/10 bg-[#0f172a]/90 text-slate-200 hover:border-white/25'
        }`}
        title="Click on the map to set your exact location"
      >
        <span>🎯</span>
        {pinMode ? 'Click Map to Pin…' : 'Pin Exact Location'}
      </button>

      {/* Floating Offer Shelter Button */}
      <button
        onClick={onOfferShelter}
        className="absolute bottom-5 right-5 z-[1200] flex items-center gap-2 px-3 py-2 rounded-xl border border-green-500/20 bg-[#0f172a]/90 backdrop-blur text-green-200 text-[11px] font-bold shadow-lg hover:border-green-500/35 hover:bg-green-500/10 transition-all"
        title="Offer Shelter"
      >
        <span className="text-base">🏠</span>
        Offer Shelter
      </button>

      {/* Report Modal */}
      {reportOpen && (
        <div className="absolute inset-0 z-[1300] flex items-end sm:items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }}>
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0b1224] shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-white/5 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-extrabold text-slate-100 tracking-wide">Crowdsourced Emergency Signals</div>
                <div className="text-[9px] text-slate-400">Anonymous • No personal data • Auto-expires in 30 minutes</div>
              </div>
              <button onClick={() => setReportOpen(false)} className="text-slate-400 hover:text-slate-200 text-sm">✕</button>
            </div>

            <div className="p-4 space-y-2.5">
              <button
                disabled={reportBusy}
                onClick={() => submitStatus('help')}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-red-500/25 bg-red-500/10 hover:bg-red-500/15 transition-colors text-left"
              >
                <span className="text-[12px] font-bold text-red-200">🔴 Need Help</span>
                <span className="text-[10px] text-red-300/80 font-mono">{reportBusy ? 'SENDING…' : 'TAP'}</span>
              </button>

              <button
                disabled={reportBusy}
                onClick={() => submitStatus('stranded')}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-amber-500/25 bg-amber-500/10 hover:bg-amber-500/15 transition-colors text-left"
              >
                <span className="text-[12px] font-bold text-amber-200">🟡 Waiting / Stranded</span>
                <span className="text-[10px] text-amber-300/80 font-mono">{reportBusy ? 'SENDING…' : 'TAP'}</span>
              </button>

              <button
                disabled={reportBusy}
                onClick={() => submitStatus('safe')}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-green-500/25 bg-green-500/10 hover:bg-green-500/15 transition-colors text-left"
              >
                <span className="text-[12px] font-bold text-green-200">🟢 Safe</span>
                <span className="text-[10px] text-green-300/80 font-mono">{reportBusy ? 'SENDING…' : 'TAP'}</span>
              </button>

              {geoError && (
                <div className="mt-2 p-2 rounded-lg border border-red-500/20 bg-red-500/10 text-[10px] text-red-200">
                  {geoError}
                </div>
              )}

              <div className="pt-2 mt-2 border-t border-white/5 flex items-center justify-between">
                <div className="text-[9px] text-slate-500">
                  {getSignalId() ? 'You have an active signal (update anytime).' : 'No active signal yet.'}
                </div>
                <div className="flex items-center gap-2">
                  {getSignalId() && (
                    <button
                      disabled={reportBusy}
                      onClick={removeMySignal}
                      className="text-[10px] font-bold px-2.5 py-1 rounded-md border border-white/10 bg-white/5 hover:bg-white/10 text-slate-200"
                    >
                      Remove My Signal
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
