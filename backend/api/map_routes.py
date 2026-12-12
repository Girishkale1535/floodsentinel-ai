"""
Map API Routes — now with real data from OSM, OSRM, and infrastructure services.
GET /api/map/flood-zones       — Real water body GeoJSON from Overpass
GET /api/map/evacuation-route  — Real OSRM routing with flood overlap scoring
GET /api/map/sensors           — Location-aware virtual sensors
GET /api/map/infrastructure    — Real hospitals/schools/shelters from OSM
"""

from fastapi import APIRouter, Query, HTTPException
from services.osm_service import fetch_water_bodies
from services.route_service import compute_routes
from services.infrastructure_service import fetch_critical_infrastructure

router = APIRouter()


@router.get("/flood-zones")
async def get_flood_zones(
    lat: float = Query(None, description="Latitude"),
    lng: float = Query(None, description="Longitude"),
    radius_km: int = Query(20, description="Search radius in km"),
):
    """Return real GeoJSON of water bodies from OpenStreetMap."""
    if lat is None or lng is None:
        raise HTTPException(status_code=400, detail="lat and lng are required")
    try:
        geojson = await fetch_water_bodies(lat, lng, radius_km)
        return geojson
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"OSM API unavailable: {str(e)}")


@router.get("/evacuation-route")
async def get_evacuation_route(
    origin_lat: float = Query(..., description="Origin latitude"),
    origin_lng: float = Query(..., description="Origin longitude"),
    dest_lat: float = Query(..., description="Destination latitude"),
    dest_lng: float = Query(..., description="Destination longitude"),
):
    """Compute safest evacuation route using OSRM + flood overlap scoring."""
    try:
        # Fetch flood zones for overlap scoring
        mid_lat = (origin_lat + dest_lat) / 2
        mid_lng = (origin_lng + dest_lng) / 2
        flood_zones = await fetch_water_bodies(mid_lat, mid_lng, radius_km=10)

        routes = await compute_routes(
            origin_lat, origin_lng,
            dest_lat, dest_lng,
            flood_zones_geojson=flood_zones,
        )
        return {
            "routes": routes,
            "count": len(routes),
            "algorithm": "OSRM + Shapely flood overlap scoring",
        }
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Routing failed: {str(e)}")


@router.get("/sensors")
async def get_sensors(
    lat: float = Query(None, description="Latitude"),
    lng: float = Query(None, description="Longitude"),
):
    """Return water sensors anchored at real OpenStreetMap water bodies."""
    if lat is None or lng is None:
        return []

    geojson = await fetch_water_bodies(lat, lng, radius_km=15)
    sensors = []
    seen_names = set()

    for feature in geojson.get("features", []):
        props = feature.get("properties", {})
        geom = feature.get("geometry", {})
        coords = geom.get("coordinates")
        if not coords:
            continue

        # Extract a real point on the water body
        if geom.get("type") == "LineString" and len(coords) > 0:
            pt = coords[len(coords) // 2]
        elif geom.get("type") == "Polygon" and len(coords[0]) > 0:
            pt = coords[0][0]
        else:
            continue

        raw_name = props.get("name")
        if not raw_name or raw_name == "Unknown water body":
            continue
        if raw_name in seen_names:
            continue
        seen_names.add(raw_name)

        sensors.append({
            "id": props.get("osm_id") or (len(sensors) + 1),
            "name": f"{raw_name} Gauge",
            "lat": round(float(pt[1]), 6),
            "lng": round(float(pt[0]), 6),
            "type": "water_level",
            "status": "active",
        })
        if len(sensors) >= 8:
            break

    return sensors


@router.get("/infrastructure")
async def get_infrastructure(
    lat: float = Query(None, description="Latitude"),
    lng: float = Query(None, description="Longitude"),
    radius_km: int = Query(15, description="Search radius in km"),
):
    """Return real critical infrastructure points from OpenStreetMap."""
    if lat is None or lng is None:
        raise HTTPException(status_code=400, detail="lat and lng are required")
    try:
        facilities = await fetch_critical_infrastructure(lat, lng, radius_km)
        return facilities
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Infrastructure API unavailable: {str(e)}")
