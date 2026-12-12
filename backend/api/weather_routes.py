"""
Weather API Routes — serves real Open-Meteo weather data.
"""

from fastapi import APIRouter, Query, HTTPException
from services.weather_service import fetch_open_meteo

router = APIRouter()


@router.get("/current")
async def get_current_weather(
    lat: float = Query(..., description="Latitude"),
    lng: float = Query(..., description="Longitude"),
):
    """Get current weather snapshot for a location."""
    try:
        data = await fetch_open_meteo(lat, lng)
        return data["current"]
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Weather API unavailable: {str(e)}")


@router.get("/history")
async def get_weather_history(
    lat: float = Query(..., description="Latitude"),
    lng: float = Query(..., description="Longitude"),
    hours: int = Query(24, description="Number of upcoming/current hours to return"),
):
    """Get current and upcoming real-time hourly weather data."""
    try:
        data = await fetch_open_meteo(lat, lng)
        hourly = data.get("hourly", [])
        now_idx = data.get("now_idx", 0)
        end_idx = min(len(hourly), now_idx + hours)
        return {
            "lat": data["lat"],
            "lng": data["lng"],
            "hours_requested": hours,
            "data": hourly[now_idx:end_idx],
        }
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Weather API unavailable: {str(e)}")


@router.get("/forecast")
async def get_weather_forecast(
    lat: float = Query(..., description="Latitude"),
    lng: float = Query(..., description="Longitude"),
):
    """Get real-time + next 24h hourly forecast — used for live charts & LSTM."""
    try:
        data = await fetch_open_meteo(lat, lng)
        hourly = data.get("hourly", [])
        now_idx = data.get("now_idx", 0)
        forecast = hourly[now_idx:now_idx + 24]
        return {
            "lat": data["lat"],
            "lng": data["lng"],
            "forecast_hours": len(forecast),
            "data": forecast,
        }
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Weather API unavailable: {str(e)}")
