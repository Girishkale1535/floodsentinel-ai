import { useState, useEffect, useCallback } from 'react'
import { getRiskScore, getWeatherForecast, getSensorLevels } from '../services/api'

// ─── Hook ──────────────────────────────────────────────────
export default function useFloodData(lat = 18.5204, lng = 73.8567, refreshInterval = 30000) {
    const [riskScore, setRiskScore] = useState(null)
    const [rainfallData, setRainfallData] = useState([])
    const [waterLevelData, setWaterLevelData] = useState([])
    const [alerts, setAlerts] = useState([])
    const [loading, setLoading] = useState(true)

    const fetchData = useCallback(async () => {
        try {
            // Fetch live risk score from backend
            const riskRes = await getRiskScore(lat, lng)
            if (riskRes.data) setRiskScore(riskRes.data)
        } catch (err) {
            console.warn('Risk score fetch failed:', err)
        }

        try {
            // Fetch real-time + upcoming 24h weather for rainfall chart (no past history)
            const weatherRes = await getWeatherForecast(lat, lng)
            if (weatherRes.data && weatherRes.data.data) {
                const hourly = weatherRes.data.data
                const chartData = hourly.map(h => ({
                    time: h.time ? new Date(h.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
                    fullTime: h.time,
                    rainfall: h.precipitation || 0,
                }))
                setRainfallData(chartData)
            }
        } catch (err) {
            console.warn('Weather forecast fetch failed:', err)
        }

        try {
            // Fetch real-time & upcoming river discharge for water level chart
            const hydroRes = await getSensorLevels(lat, lng)
            if (hydroRes.data && hydroRes.data.daily) {
                const chartData = hydroRes.data.daily.map(d => ({
                    time: d.date,
                    fullTime: d.date,
                    level: d.discharge != null ? parseFloat(d.discharge.toFixed(2)) : 0,
                    upper: d.discharge != null ? parseFloat((d.discharge * 1.15).toFixed(2)) : 0,
                    lower: d.discharge != null ? parseFloat((d.discharge * 0.85).toFixed(2)) : 0,
                    danger: hydroRes.data.danger_threshold || 100,
                    isLive: !d.is_forecast,
                    isForecast: d.is_forecast,
                }))
                setWaterLevelData(chartData)
            }
        } catch (err) {
            console.warn('River level fetch failed:', err)
        }

        setLoading(false)
    }, [lat, lng])

    useEffect(() => {
        Promise.resolve().then(fetchData)

        const interval = setInterval(fetchData, refreshInterval)

        // ─── WebSocket Integration ───
        const alertWS = new WebSocket('ws://localhost:8000/ws/alerts')
        const sensorWS = new WebSocket('ws://localhost:8000/ws/sensors')

        alertWS.onmessage = (event) => {
            try {
                const newAlert = JSON.parse(event.data)
                setAlerts(prev => [newAlert, ...prev.slice(0, 19)])
            } catch (err) {
                console.warn('Alert WS parse error:', err)
            }
        }

        sensorWS.onmessage = (event) => {
            try {
                const update = JSON.parse(event.data)
                setWaterLevelData(prev => {
                    const time = new Date(update.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    const lastDanger = prev.length ? (prev[prev.length - 1]?.danger || 100) : 100
                    const level = Number(update.water_level) || 0
                    const newPoint = {
                        time,
                        fullTime: update.timestamp,
                        level,
                        upper: parseFloat((level * 1.15).toFixed(2)),
                        lower: parseFloat((level * 0.85).toFixed(2)),
                        danger: lastDanger,
                        isLive: true
                    }
                    return [...prev.slice(-23), newPoint]
                })
            } catch (err) {
                console.warn('Sensor WS parse error:', err)
            }
        }

        return () => {
            clearInterval(interval)
            alertWS.close()
            sensorWS.close()
        }
    }, [fetchData, refreshInterval])

    return { riskScore, rainfallData, waterLevelData, alerts, loading, refetch: fetchData }
}
