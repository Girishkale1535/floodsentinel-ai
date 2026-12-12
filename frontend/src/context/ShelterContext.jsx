/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react'
import {
  listShelters,
  getShelterSummary,
  createShelter,
  updateShelter as apiUpdateShelter,
  deleteShelter as apiDeleteShelter,
  getNearestShelter,
  getShelterRoute,
} from '../services/api'

const ShelterContext = createContext(null)

const SHELTER_ID_KEY = 'fs_shelter_id'
const EXACT_LOC_KEY = 'fs_exact_location'

function loadSavedExactLocation() {
  try {
    const raw = localStorage.getItem(EXACT_LOC_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (typeof parsed?.lat === 'number' && typeof parsed?.lng === 'number') {
      return { lat: parsed.lat, lng: parsed.lng, accuracy: 1, manual: true }
    }
  } catch {
    // ignore invalid storage
  }
  return null
}

function getOrCreateShelterId() {
  const existing = localStorage.getItem(SHELTER_ID_KEY)
  if (existing) return existing
  const id = (globalThis.crypto?.randomUUID?.() || `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`).slice(0, 64)
  localStorage.setItem(SHELTER_ID_KEY, id)
  return id
}

function getShelterId() {
  return localStorage.getItem(SHELTER_ID_KEY)
}

function clearShelterId() {
  localStorage.removeItem(SHELTER_ID_KEY)
}

export function ShelterProvider({ children }) {
  const [shelters, setShelters] = useState([])
  const [summary, setSummary] = useState({ total: 0, hospitals: 0, schools: 0, government: 0, community: 0, estimated_capacity: 0 })
  const [selectedShelter, setSelectedShelter] = useState(null)
  const [shelterRoute, setShelterRoute] = useState(null)
  const [routeLoading, setRouteLoading] = useState(false)
  const [nearestSafe, setNearestSafe] = useState(null)
  const [userLocation, setUserLocation] = useState(loadSavedExactLocation)

  const setExactLocation = useCallback((lat, lng) => {
    const loc = { lat, lng, accuracy: 1, manual: true }
    localStorage.setItem(EXACT_LOC_KEY, JSON.stringify({ lat, lng }))
    setUserLocation(loc)
  }, [])

  const clearExactLocation = useCallback(() => {
    localStorage.removeItem(EXACT_LOC_KEY)
    setUserLocation(null)
  }, [])

  const activeOriginLabel = userLocation
    ? userLocation.manual
      ? 'My Pinned Location (Exact)'
      : `My Location${userLocation.accuracy ? ` (±${Math.round(userLocation.accuracy)}m)` : ''}`
    : 'Waiting for GPS…'

  const cancelNavigation = useCallback(() => {
    setSelectedShelter(null)
    setShelterRoute(null)
    setRouteLoading(false)
  }, [])

  // Track user location with high-accuracy GPS, keeping the most accurate fix
  useEffect(() => {
    if (!navigator.geolocation) return
    const applyFix = (pos) => {
      const next = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        manual: false,
      }
      setUserLocation((prev) => {
        if (prev?.manual) return prev
        if (!prev) return next
        // Prefer significantly more accurate fixes, or update if accuracy is comparable
        if ((next.accuracy || 9999) <= (prev.accuracy || 9999) * 1.2) {
          return next
        }
        return prev
      })
    }
    navigator.geolocation.getCurrentPosition(
      applyFix,
      () => {},
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    )
    const watcher = navigator.geolocation.watchPosition(
      applyFix,
      () => {},
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    )
    return () => navigator.geolocation.clearWatch(watcher)
  }, [])

  // Poll shelters
  const refresh = useCallback(async () => {
    try {
      const [listRes, sumRes] = await Promise.all([
        listShelters(),
        getShelterSummary(),
      ])
      setShelters(listRes.data || [])
      setSummary(prev => sumRes.data || prev)
    } catch (e) {
      console.warn('Shelter refresh failed:', e)
    }
  }, [])

  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 10000)
    return () => clearInterval(t)
  }, [refresh])

  // Fetch nearest shelter from live user GPS location only
  useEffect(() => {
    if (!userLocation) return
    let mounted = true
    async function fetchNearest() {
      try {
        const res = await getNearestShelter(userLocation.lat, userLocation.lng)
        if (mounted && res.data) setNearestSafe(res.data)
      } catch (e) {
        console.warn('Nearest shelter fetch failed:', e)
      }
    }
    fetchNearest()
    const t = setInterval(fetchNearest, 15000)
    return () => { mounted = false; clearInterval(t) }
  }, [userLocation])

  // Fetch route from live user GPS location only when a shelter is selected
  useEffect(() => {
    if (!selectedShelter || !userLocation) {
      setShelterRoute(null)
      return
    }
    let mounted = true
    async function fetchRoute() {
      setRouteLoading(true)
      try {
        const res = await getShelterRoute(
          userLocation.lat, userLocation.lng,
          selectedShelter.lat, selectedShelter.lng
        )
        if (mounted && res.data) setShelterRoute(res.data)
      } catch (e) {
        console.warn('Shelter route fetch failed:', e)
      } finally {
        if (mounted) setRouteLoading(false)
      }
    }
    fetchRoute()
    return () => { mounted = false }
  }, [selectedShelter, userLocation])

  const registerShelter = useCallback(async (data) => {
    const shelter_id = getShelterId() || getOrCreateShelterId()
    await createShelter({ ...data, shelter_id })
    await refresh()
  }, [refresh])

  const updateShelter = useCallback(async (data) => {
    const shelter_id = getShelterId()
    if (!shelter_id) return
    await apiUpdateShelter(shelter_id, data)
    await refresh()
  }, [refresh])

  const removeShelter = useCallback(async () => {
    const shelter_id = getShelterId()
    if (!shelter_id) return
    await apiDeleteShelter(shelter_id)
    clearShelterId()
    await refresh()
  }, [refresh])

  const hasActiveShelter = useMemo(() => {
    const sid = getShelterId()
    if (!sid) return false
    return shelters.some(s => s.public_id === sid.slice(0, 6))
  }, [shelters])

  return (
    <ShelterContext.Provider value={{
      shelters,
      summary,
      selectedShelter,
      setSelectedShelter,
      cancelNavigation,
      shelterRoute,
      routeLoading,
      nearestSafe,
      userLocation,
      setExactLocation,
      clearExactLocation,
      activeOriginLabel,
      registerShelter,
      updateShelter,
      removeShelter,
      hasActiveShelter,
      refresh,
    }}>
      {children}
    </ShelterContext.Provider>
  )
}

export function useShelter() {
  const ctx = useContext(ShelterContext)
  if (!ctx) throw new Error('useShelter must be used within ShelterProvider')
  return ctx
}
