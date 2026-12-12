import { useState, useEffect } from 'react'
import { GeoJSON } from 'react-leaflet'
import { useRegion } from '../context/RegionContext'
import { getFloodZones } from '../services/api'

function getColor(score) {
  if (score >= 80) return '#ef4444'
  if (score >= 60) return '#f97316'
  if (score >= 30) return '#eab308'
  return '#22c55e'
}

function getStatusText(score) {
  if (score >= 80) return 'CRITICAL'
  if (score >= 60) return 'HIGH RISK'
  if (score >= 30) return 'MODERATE'
  return 'SAFE'
}

function formatWaterBodyName(props = {}, regionName = '') {
  const rawName = props.name && props.name !== 'Unknown water body' ? props.name : null
  if (rawName) return rawName
  const type = props.waterway || props.natural || 'water'
  const label = type.charAt(0).toUpperCase() + type.slice(1)
  return regionName ? `${label} (${regionName})` : label
}

export default function FloodLayer({ riskScore }) {
  const { region } = useRegion()
  const [realZones, setRealZones] = useState(null)
  const liveScore = riskScore?.score ?? 0
  const isHighRisk = liveScore >= 60

  // Only fetch real OSM water body GeoJSON when flood risk is high
  useEffect(() => {
    if (!isHighRisk) return
    let cancelled = false
    async function fetchZones() {
      try {
        const res = await getFloodZones(region.lat, region.lng)
        if (!cancelled && res.data) {
          const features = (res.data.features || [])
            .map((f, i) => ({
              ...f,
              properties: {
                ...f.properties,
                risk_score: f.properties.risk_score || _estimateRisk(f, liveScore, i),
                zone_name: formatWaterBodyName(f.properties, region.regionName),
                confidence: 92,
              },
            }))
            .filter(f => (f.properties.risk_score ?? 0) >= 60)
          setRealZones({ type: 'FeatureCollection', features })
        }
      } catch (err) {
        console.warn('Flood zones fetch failed:', err)
        setRealZones(null)
      }
    }
    fetchZones()
    return () => { cancelled = true }
  }, [region.lat, region.lng, region.regionName, liveScore, isHighRisk])

  // Do not show flood zones when risk is not high
  if (!isHighRisk || !realZones?.features?.length) {
    return null
  }

  const style = (feature) => ({
    fillColor: getColor(feature.properties.risk_score),
    weight: 2,
    opacity: 0.8,
    color: getColor(feature.properties.risk_score),
    fillOpacity: 0.35,
    dashArray: '4, 4',
    className: 'flood-polygon-animated',
  })

  const onEachFeature = (feature, layer) => {
    const { risk_score, zone_name } = feature.properties

    layer.bindPopup(`
      <div style="font-family:Inter,sans-serif; color:#f1f5f9; min-width:180px; background:#1e293b; padding:4px; border-radius:8px;">
        <div style="font-weight:700; font-size:13px; margin-bottom:8px; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:6px;">
          ${zone_name}
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
          <span style="font-size:11px; color:#94a3b8; text-transform:uppercase; letter-spacing:0.5px;">Risk</span>
          <span style="font-family:monospace; font-weight:bold; color:#38bdf8;">${typeof risk_score === 'number' ? risk_score.toFixed(1) : risk_score}%</span>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <span style="font-size:11px; color:#94a3b8; text-transform:uppercase; letter-spacing:0.5px;">Time</span>
          <span style="font-family:monospace; font-weight:bold; color:#a855f7;">LIVE</span>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; padding-top:4px; border-top:1px solid rgba(255,255,255,0.05);">
          <span style="font-size:11px; color:#94a3b8; text-transform:uppercase;">Status</span>
          <span style="
            font-size:10px; font-weight:bold; padding:2px 6px; border-radius:4px; text-transform:uppercase;
            background:${getColor(risk_score)}20; color:${getColor(risk_score)}; border:1px solid ${getColor(risk_score)}50;
          ">${getStatusText(risk_score)}</span>
        </div>
      </div>
    `, { className: 'dark-popup' })
  }

  return <GeoJSON key={`flood-${region.lat}-${region.lng}`} data={realZones} style={style} onEachFeature={onEachFeature} />
}

function _estimateRisk(feature, liveScore, index) {
  const type = feature.properties?.waterway || feature.properties?.natural
  let weight = 0.85
  if (type === 'river') weight = 1.0
  else if (type === 'water') weight = 0.9
  else if (type === 'stream') weight = 0.8
  else if (type === 'canal') weight = 0.75
  const scaled = liveScore * weight + (index % 3) * 2
  return Math.round(Math.min(100, Math.max(0, scaled)) * 10) / 10
}
