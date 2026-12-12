import { useMemo } from 'react'
import { useRegion } from '../context/RegionContext'

const SEVERITY_COLORS = {
  critical: { dot: '🔴', text: 'text-red-400' },
  high:     { dot: '🟠', text: 'text-orange-400' },
  medium:   { dot: '🟡', text: 'text-yellow-400' },
  low:      { dot: '🟢', text: 'text-green-400' },
  info:     { dot: '⚪', text: 'text-slate-400' },
}

export default function BottomDataStream({ liveAlerts = [], className = '' }) {
  const { region } = useRegion()

  const events = useMemo(() => {
    return liveAlerts
      .filter(a => a?.message)
      .slice(0, 15)
      .map((a, idx) => ({
        id: a.id || `${a.timestamp || 'live'}-${idx}`,
        time: a.timestamp
          ? new Date(a.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        msg: a.message,
        severity: a.severity || 'info',
      }))
  }, [liveAlerts])

  return (
    <div className={`bottom-ticker h-9 bg-[#0a0e1a] border-t border-white/5 flex items-center px-3 shrink-0 font-mono text-[10px] overflow-hidden ${className}`}>
      <div className="flex items-center gap-2 whitespace-nowrap px-2 border-r border-white/10 h-full text-slate-500 mr-3 tracking-widest uppercase">
        <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse shadow-[0_0_5px_#22c55e]"></span>
        Live Feed
      </div>

      {events.length > 0 ? (
        <div className="flex gap-8 overflow-x-hidden animate-slide relative flex-1">
          {events.map((ev) => {
            const sev = SEVERITY_COLORS[ev.severity] || SEVERITY_COLORS.info
            return (
              <div key={ev.id} className="flex items-center gap-1.5 whitespace-nowrap min-w-max">
                <span className="text-[9px]">{sev.dot}</span>
                <span className="text-slate-600">{ev.time}</span>
                <span className="text-slate-700">—</span>
                <span className={sev.text}>{ev.msg}</span>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="flex items-center gap-2 text-slate-400 truncate">
          <span className="text-[9px]">🟢</span>
          <span>Live telemetry active for {region.regionName} — no active flood threshold alerts</span>
        </div>
      )}
    </div>
  )
}
