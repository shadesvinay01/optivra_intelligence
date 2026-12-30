from __future__ import annotations

from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

import httpx
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import decrypt_secrets
from app.models.entities import Integration

settings = get_settings()

# OpenStreetMap tag mapping for common Indian B2B discovery categories
OSM_TAG_MAP: Dict[str, List[str]] = {
    "restaurant": ['["amenity"="restaurant"]', '["amenity"="cafe"]'],
    "hotel": ['["tourism"="hotel"]', '["tourism"="guest_house"]'],
    "dental": ['["amenity"="dentist"]'],
    "clinic": ['["amenity"="clinic"]', '["amenity"="doctors"]', '["amenity"="hospital"]'],
    "hospital": ['["amenity"="hospital"]'],
    "real estate": ['["office"="estate_agent"]'],
    "school": ['["amenity"="school"]', '["amenity"="college"]'],
    "gym": ['["leisure"="fitness_centre"]'],
    "pharmacy": ['["amenity"="pharmacy"]'],
    "manufacturing": ['["industrial"]', '["office"="company"]'],
    "software": ['["office"="it"]'],
}


def _get_provider_key(db: Optional[Session], provider_key: str, env_fallback: str) -> str:
    if db is not None:
        row = db.query(Integration).filter(Integration.provider_key == provider_key).first()
        if row and row.is_enabled:
            secrets = decrypt_secrets(row.encrypted_secrets)
            if secrets.get("api_key"):
                return str(secrets["api_key"])
    return env_fallback


def _match_osm_filters(industry: str, category: str) -> List[str]:
    text = f"{industry} {category}".lower()
    for key, filters in OSM_TAG_MAP.items():
        if key in text:
            return filters
    return ['["office"]', '["shop"]']


def discover_via_overpass(city: str, country: str, industry: str, category: str, limit: int) -> List[Dict[str, Any]]:
    """Uses OpenStreetMap Nominatim + Overpass public API (no scraping of Google Maps)."""
    query = f"{city}, {country}"
    headers = {"User-Agent": "OptivraIntelligence/1.0 (+https://optivra.in)"}
    with httpx.Client(timeout=20.0, headers=headers) as client:
        nom = client.get(
            "https://nominatim.openstreetmap.org/search",
            params={"q": query, "format": "json", "limit": 1},
        )
        nom.raise_for_status()
        places = nom.json()
        if not places:
            raise ValueError(f"Location not found via OpenStreetMap: {query}")
        lat = float(places[0]["lat"])
        lon = float(places[0]["lon"])

        filters = _match_osm_filters(industry, category)
        radius_m = 12000
        unions = "\n".join(
            f'  node{f}(around:{radius_m},{lat},{lon});\n  way{f}(around:{radius_m},{lat},{lon});'
            for f in filters
        )
        overpass_ql = f"[out:json][timeout:18];(\n{unions}\n);out center {min(limit * 3, 120)};"
        ov = client.post("https://overpass-api.de/api/interpreter", data={"data": overpass_ql})
        ov.raise_for_status()
        elements = ov.json().get("elements", [])

    results: List[Dict[str, Any]] = []
    for el in elements:
        tags = el.get("tags") or {}
        name = (tags.get("name") or "").strip()
        if not name:
            continue
        website = tags.get("website") or tags.get("contact:website") or ""
        phone = tags.get("phone") or tags.get("contact:phone") or ""
        email = tags.get("email") or tags.get("contact:email") or ""
        addr_parts = [
            tags.get("addr:housenumber", ""),
            tags.get("addr:street", ""),
            tags.get("addr:suburb", ""),
            tags.get("addr:city", city),
            tags.get("addr:postcode", ""),
        ]
        address = ", ".join(p.strip() for p in addr_parts if p and p.strip())
        osm_type = el.get("type", "node")
        osm_id = el.get("id", "")
        source_url = f"https://www.openstreetmap.org/{osm_type}/{osm_id}" if osm_id else ""

        results.append(
            {
                "name": name,
                "website_url": website.strip() or None,
                "phone": phone.strip() or None,
                "email": email.strip() or None,
                "address": address,
                "city": tags.get("addr:city") or city,
                "country": country,
                "industry": industry,
                "category": category or tags.get("amenity") or tags.get("tourism") or tags.get("office") or tags.get("shop") or industry,
                "description": tags.get("description") or f"Public OpenStreetMap listing ({tags.get('amenity') or tags.get('tourism') or tags.get('office') or industry})",
                "source_provider": "overpass",
                "source_url": source_url,
                "verification_status": "partially_verified" if (website or phone or email) else "unverified",
                "is_demo": False,
            }
        )
        if len(results) >= limit:
            break
    return results


def discover_via_brave(db: Session, city: str, country: str, industry: str, keywords: str, limit: int) -> List[Dict[str, Any]]:
    api_key = _get_provider_key(db, "brave_search", settings.brave_search_api_key)
    if not api_key:
        raise ValueError("Brave Search API key is not configured. Add it in Integrations or switch provider.")
    q = f"{industry} {keywords} in {city} {country}".strip()
    with httpx.Client(timeout=15.0) as client:
        resp = client.get(
            "https://api.search.brave.com/res/v1/web/search",
            headers={"X-Subscription-Token": api_key, "Accept": "application/json"},
            params={"q": q, "count": min(limit, 20)},
        )
        resp.raise_for_status()
        items = resp.json().get("web", {}).get("results", [])

    results: List[Dict[str, Any]] = []
    skip_domains = ("justdial.com", "indiamart.com", "zomato.com", "swiggy.com", "tripadvisor.", "facebook.com", "instagram.com", "linkedin.com", "youtube.com")
    for item in items:
        url = item.get("url", "")
        host = (urlparse(url).hostname or "").lower()
        if any(sd in host for sd in skip_domains):
            continue
        title = (item.get("title") or "").split("|")[0].split("-")[0].strip()
        if not title:
            continue
        results.append(
            {
                "name": title[:200],
                "website_url": url,
                "phone": None,
                "email": None,
                "address": f"{city}, {country}",
                "city": city,
                "country": country,
                "industry": industry,
                "category": industry,
                "description": (item.get("description") or "")[:500],
                "source_provider": "brave",
                "source_url": url,
                "verification_status": "partially_verified",
                "is_demo": False,
            }
        )
    return results[:limit]


def discover_via_serper(db: Session, city: str, country: str, industry: str, keywords: str, limit: int) -> List[Dict[str, Any]]:
    api_key = _get_provider_key(db, "serper", settings.serper_api_key)
    if not api_key:
        raise ValueError("Serper API key is not configured. Add it in Integrations or switch provider.")
    q = f"{industry} {keywords} in {city} {country}".strip()
    with httpx.Client(timeout=15.0) as client:
        resp = client.post(
            "https://google.serper.dev/search",
            headers={"X-API-KEY": api_key, "Content-Type": "application/json"},
            json={"q": q, "num": min(limit, 20)},
        )
        resp.raise_for_status()
        items = resp.json().get("organic", [])

    results: List[Dict[str, Any]] = []
    for item in items:
        url = item.get("link", "")
        title = (item.get("title") or "").split("|")[0].split("-")[0].strip()
        if not title:
            continue
        results.append(
            {
                "name": title[:200],
                "website_url": url or None,
                "phone": None,
                "email": None,
                "address": f"{city}, {country}",
                "city": city,
                "country": country,
                "industry": industry,
                "category": industry,
                "description": (item.get("snippet") or "")[:500],
                "source_provider": "serper",
                "source_url": url,
                "verification_status": "partially_verified" if url else "unverified",
                "is_demo": False,
            }
        )
    return results[:limit]


def discover_demo_fixtures(city: str, country: str, industry: str, limit: int) -> List[Dict[str, Any]]:
    """Clearly labelled synthetic test fixtures isolated with is_demo=True."""
    templates = [
        {
            "name": f"[DEMO] {city} Heritage Spice Kitchen",
            "website_url": None,
            "phone": None,
            "email": None,
            "address": f"Central Commercial Area, {city}, {country}",
            "industry": industry or "Restaurants",
            "category": "Hospitality / Dining",
            "description": "DEMO DATA FIXTURE — Synthetic test record representing a dine-in restaurant with no verified website on file.",
        },
        {
            "name": f"[DEMO] North East Smile Dental Studio ({city})",
            "website_url": "https://example.org",
            "phone": None,
            "email": None,
            "address": f"MG Road, {city}, {country}",
            "industry": industry or "Dental Clinics",
            "category": "Healthcare / Dental",
            "description": "DEMO DATA FIXTURE — Synthetic test record representing a multi-chair dental clinic for workflow testing.",
        },
        {
            "name": f"[DEMO] Brahmaputra Boutique Residency ({city})",
            "website_url": "https://example.com",
            "phone": None,
            "email": None,
            "address": f"Station Road, {city}, {country}",
            "industry": industry or "Hotels",
            "category": "Hospitality / Hotel",
            "description": "DEMO DATA FIXTURE — Synthetic test record representing a 32-room business hotel evaluating direct booking.",
        },
        {
            "name": f"[DEMO] Eastern Crest Properties ({city})",
            "website_url": None,
            "phone": None,
            "email": None,
            "address": f"GS Road, {city}, {country}",
            "industry": industry or "Real Estate",
            "category": "Real Estate Agency",
            "description": "DEMO DATA FIXTURE — Synthetic test record representing a residential real estate brokerage.",
        },
    ]
    return [
        {
            **t,
            "city": city,
            "country": country,
            "source_provider": "demo_fixtures",
            "source_url": "demo://local-fixture",
            "verification_status": "unverified",
            "is_demo": True,
        }
        for t in templates[:limit]
    ]
