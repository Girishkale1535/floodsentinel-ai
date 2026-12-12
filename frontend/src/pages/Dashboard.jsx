import { useMemo, useState, useCallback, useEffect } from 'react'
import { useRegion } from '../context/RegionContext'
import TopNavBar from '../components/TopNavBar'
import LeftPanel from '../components/LeftPanel'
import RightCommandPanel from '../components/RightCommandPanel'
import BottomDataStream from '../components/BottomDataStream'
import MapView from '../components/MapView'
import AnalyticsPanel from '../components/AnalyticsPanel'
import ShelterRegistrationModal from '../components/ShelterRegistrationModal'
import useFloodData from '../hooks/useFloodData'

export default function Dashboard() {
  const { region } = useRegion()

  const [layers, setLayers] = useState({
    floodPrediction: true,
    waterSensors: true,
    evacuationRoutes: true,
    criticalInfrastructure: false,
  })

  const [selectedRouteId, setSelectedRouteId] = useState('none')
  const [viewMode, setViewMode] = useState('operational')
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [showAnalytics, setShowAnalytics] = useState(false)
  const [showShelterModal, setShowShelterModal] = useState(false)

  const { riskScore, rainfallData, waterLevelData, alerts } = useFloodData(region.lat, region.lng, 30000)
  const mapCenter = useMemo(() => [region.lat, region.lng], [region.lat, region.lng])

  // Automated alert status (derived; no manual controls)
  const alertStatus = useMemo(() => {
    const score = riskScore?.score || 0
    const level = riskScore?.level || 'LOW'
    const raw = riskScore?.raw || {}
    const trend = raw.trend || 'stable'

    const publicAlert = score > 70 && (trend === 'rising' || level === 'HIGH')
      ? 'SENT'
      : score > 50
        ? 'PENDING'
        : 'NOT SENT'

    const authorities = score > 85
      ? 'NOTIFIED'
      : score > 70
        ? 'STANDBY'
        : 'PENDING'

    const triggerReason = publicAlert === 'SENT'
      ? `High rainfall + ${trend === 'rising' ? 'river surge' : 'elevated risk'} (Score: ${score}%)`
      : authorities === 'NOTIFIED'
        ? `Critical risk level (Score: ${score}%)`
        : null

    return {
      publicAlert,
      authorities,
      lastTriggerTime: triggerReason ? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null,
      triggerReason,
    }
  }, [riskScore])

  // Body scroll lock in fullscreen
  useEffect(() => {
    if (isFullscreen) {
      document.body.classList.add('fullscreen-lock')
    } else {
      document.body.classList.remove('fullscreen-lock')
    }
    return () => document.body.classList.remove('fullscreen-lock')
  }, [isFullscreen])

  const toggleLayer = useCallback((layer) => {
    setLayers(prev => ({ ...prev, [layer]: !prev[layer] }))
  }, [])

  return (
    <div className={`h-screen w-screen flex flex-col ${isFullscreen ? 'fullscreen-mode' : ''}`} style={{ background: '#0a0e1a' }}>
      {/* Top Nav — 48px */}
      <TopNavBar
        riskScore={riskScore}
        showAnalytics={showAnalytics}
        setShowAnalytics={setShowAnalytics}
        onOfferShelter={() => setShowShelterModal(true)}
        className="top-navbar"
      />

      {/* Main Content */}
      <div className="main-content flex-1 flex overflow-hidden relative">
        {/* LEFT PANEL — 240px */}
        <div className="left-panel relative z-10 flex-shrink-0" style={{ width: 240 }}>
          <div className="h-full overflow-y-auto p-3 space-y-3" style={{ background: 'rgba(10,14,26,0.6)' }}>
            <LeftPanel
              layers={layers}
              toggleLayer={toggleLayer}
              viewMode={viewMode}
              setViewMode={setViewMode}
            />
          </div>
        </div>

        {/* MAP — center fills remaining */}
        <div className="map-wrapper flex-1 relative z-0">
          <MapView
            layers={layers}
            riskScore={riskScore}
            selectedRouteId={selectedRouteId}
            center={mapCenter}
            zoom={region.zoom || 12}
            bbox={region.bbox}
            viewMode={viewMode}
            setViewMode={setViewMode}
            isFullscreen={isFullscreen}
            toggleFullscreen={() => setIsFullscreen(prev => !prev)}
            onOfferShelter={() => setShowShelterModal(true)}
          />
          {/* Floating Analytics Panel (Item 5) */}
          {showAnalytics && (
            <AnalyticsPanel
              rainfallData={rainfallData}
              waterLevelData={waterLevelData}
              onClose={() => setShowAnalytics(false)}
            />
          )}
        </div>

        {/* RIGHT COMMAND PANEL — 320px */}
        <div className="right-panel relative z-10 flex-shrink-0" style={{ width: 320 }}>
          <div className="h-full overflow-y-auto p-3" style={{ background: 'rgba(10,14,26,0.6)' }}>
            <RightCommandPanel
              riskScore={riskScore}
              alertStatus={alertStatus}
              selectedRouteId={selectedRouteId}
              setSelectedRouteId={setSelectedRouteId}
              showEvacuationRoutes={layers.evacuationRoutes}
              onToggleEvacuationRoutes={() => toggleLayer('evacuationRoutes')}
            />
          </div>
        </div>
      </div>

      {/* Bottom Alert Ticker — 36px */}
      <BottomDataStream liveAlerts={alerts} className="bottom-ticker" />

      {/* Shelter Registration Modal */}
      <ShelterRegistrationModal
        open={showShelterModal}
        onClose={() => setShowShelterModal(false)}
      />
    </div>
  )
}
