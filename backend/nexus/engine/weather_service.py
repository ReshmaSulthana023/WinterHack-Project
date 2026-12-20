"""Live winter weather fetcher (Open-Meteo) with deterministic offline climate fallbacks."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import httpx

from nexus.models import LiveWeatherResponse, WinterHazardInputs

WINTER_CITIES: dict[str, dict[str, Any]] = {
    "minneapolis": {
        "city_name": "Minneapolis, MN",
        "country": "US",
        "latitude": 44.9778,
        "longitude": -93.2650,
        "fallback": {
            "temperature_c": -14.5,
            "wind_speed_kmh": 34.0,
            "snowfall_cm_hr": 2.4,
            "precipitation_mm": 3.1,
        },
    },
    "montreal": {
        "city_name": "Montreal, QC",
        "country": "CA",
        "latitude": 45.5017,
        "longitude": -73.5673,
        "fallback": {
            "temperature_c": -8.2,
            "wind_speed_kmh": 46.0,
            "snowfall_cm_hr": 1.8,
            "precipitation_mm": 4.2,
        },
    },
    "oslo": {
        "city_name": "Oslo",
        "country": "NO",
        "latitude": 59.9139,
        "longitude": 10.7522,
        "fallback": {
            "temperature_c": -11.0,
            "wind_speed_kmh": 29.0,
            "snowfall_cm_hr": 1.6,
            "precipitation_mm": 2.2,
        },
    },
    "buffalo": {
        "city_name": "Buffalo, NY",
        "country": "US",
        "latitude": 42.8864,
        "longitude": -78.8784,
        "fallback": {
            "temperature_c": -5.5,
            "wind_speed_kmh": 54.0,
            "snowfall_cm_hr": 3.6,
            "precipitation_mm": 4.8,
        },
    },
}


def _metrics_to_hazard(
    temperature_c: float,
    wind_speed_kmh: float,
    snowfall_cm_hr: float,
    precipitation_mm: float,
) -> WinterHazardInputs:
    snowfall_intensity = round(min(100.0, max(0.0, snowfall_cm_hr * 24.0)), 1)
    # Freezing rain / wet snow near 0..-6C produces higher ice accretion risk
    freeze_band = 1.0 if -7.0 <= temperature_c <= 1.5 else 0.45
    ice_accumulation = round(
        min(100.0, max(0.0, (precipitation_mm * 16.0 * freeze_band) + (wind_speed_kmh * 0.25))),
        1,
    )
    return WinterHazardInputs(
        snowfall_intensity=snowfall_intensity,
        temperature_c=round(max(-50.0, min(50.0, temperature_c)), 1),
        wind_speed_kmh=round(max(0.0, min(200.0, wind_speed_kmh)), 1),
        ice_accumulation=ice_accumulation,
        duration_hours=12.0,
        preset_id=None,
    )


def list_supported_weather_cities() -> list[dict[str, Any]]:
    return [
        {
            "city_id": cid,
            "city_name": info["city_name"],
            "country": info["country"],
            "latitude": info["latitude"],
            "longitude": info["longitude"],
        }
        for cid, info in WINTER_CITIES.items()
    ]


def fetch_live_winter_weather(
    city_id: str = "minneapolis",
    timeout_seconds: float = 4.0,
) -> LiveWeatherResponse:
    """Fetch live Open-Meteo conditions for a winter city, falling back safely offline."""
    key = city_id.lower().strip()
    if key not in WINTER_CITIES:
        raise ValueError(
            f"Unsupported city '{city_id}'. Supported: {', '.join(WINTER_CITIES.keys())}"
        )
    meta = WINTER_CITIES[key]
    url = (
        "https://api.open-meteo.com/v1/forecast"
        f"?latitude={meta['latitude']}&longitude={meta['longitude']}"
        "&current=temperature_2m,wind_speed_10m,snowfall,precipitation"
    )
    source = "offline-climate-fallback"
    observed_at = datetime.now(timezone.utc).isoformat()
    metrics = dict(meta["fallback"])

    try:
        with httpx.Client(timeout=timeout_seconds) as client:
            resp = client.get(url)
            resp.raise_for_status()
            payload = resp.json()
            current = payload.get("current") or {}
            if "temperature_2m" in current:
                metrics = {
                    "temperature_c": float(current.get("temperature_2m", metrics["temperature_c"])),
                    "wind_speed_kmh": float(current.get("wind_speed_10m", metrics["wind_speed_kmh"])),
                    "snowfall_cm_hr": float(current.get("snowfall", 0.0)),
                    "precipitation_mm": float(current.get("precipitation", 0.0)),
                }
                observed_at = str(current.get("time") or observed_at)
                source = "open-meteo-live"
    except Exception:
        # Venue Wi-Fi offline or timeout -> deterministic climate fallback
        pass

    hazard = _metrics_to_hazard(
        temperature_c=metrics["temperature_c"],
        wind_speed_kmh=metrics["wind_speed_kmh"],
        snowfall_cm_hr=metrics["snowfall_cm_hr"],
        precipitation_mm=metrics["precipitation_mm"],
    )
    return LiveWeatherResponse(
        city_id=key,
        city_name=meta["city_name"],
        country=meta["country"],
        latitude=meta["latitude"],
        longitude=meta["longitude"],
        source=source,
        observed_at=observed_at,
        hazard=hazard,
        raw_metrics=metrics,
    )
