from __future__ import annotations

import json
import re
from typing import Any, Dict, Optional, Tuple

import httpx
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import decrypt_secrets
from app.models.entities import Integration

settings = get_settings()


def _get_runtime_ai_config(db: Optional[Session] = None) -> Dict[str, Any]:
    cfg = {
        "provider": settings.ai_provider.lower().strip(),
        "ollama_base_url": settings.ollama_base_url.rstrip("/"),
        "ollama_model": settings.ollama_model,
        "openai_api_key": settings.openai_api_key,
        "openai_model": settings.openai_model,
    }
    if db is not None:
        ollama_row = db.query(Integration).filter(Integration.provider_key == "ollama").first()
        if ollama_row and ollama_row.is_enabled:
            pub = ollama_row.public_config or {}
            if pub.get("base_url"):
                cfg["ollama_base_url"] = str(pub["base_url"]).rstrip("/")
            if pub.get("model"):
                cfg["ollama_model"] = str(pub["model"])
            if pub.get("is_default"):
                cfg["provider"] = "ollama"

        openai_row = db.query(Integration).filter(Integration.provider_key == "openai").first()
        if openai_row and openai_row.is_enabled:
            secrets = decrypt_secrets(openai_row.encrypted_secrets)
            pub = openai_row.public_config or {}
            if secrets.get("api_key"):
                cfg["openai_api_key"] = str(secrets["api_key"])
            if pub.get("model"):
                cfg["openai_model"] = str(pub["model"])
            if pub.get("is_default") and cfg["openai_api_key"]:
                cfg["provider"] = "openai"
    return cfg


def check_ai_status(db: Optional[Session] = None) -> Dict[str, Any]:
    cfg = _get_runtime_ai_config(db)
    status = {
        "active_provider": cfg["provider"],
        "ollama": {"available": False, "base_url": cfg["ollama_base_url"], "model": cfg["ollama_model"], "models": [], "error": ""},
        "openai": {"configured": bool(cfg["openai_api_key"]), "model": cfg["openai_model"]},
    }
    try:
        with httpx.Client(timeout=2.5) as client:
            resp = client.get(f"{cfg['ollama_base_url']}/api/tags")
            if resp.status_code == 200:
                data = resp.json()
                models = [m.get("name", "") for m in data.get("models", []) if m.get("name")]
                status["ollama"]["available"] = True
                status["ollama"]["models"] = models
            else:
                status["ollama"]["error"] = f"HTTP {resp.status_code}"
    except Exception as exc:
        status["ollama"]["error"] = f"Not reachable ({type(exc).__name__})"
    return status


def generate_text(
    prompt: str,
    system_prompt: str = "",
    db: Optional[Session] = None,
    force_provider: Optional[str] = None,
    expect_json: bool = False,
) -> Tuple[Optional[str], str, str, Optional[str]]:
    """
    Returns (text_or_none, provider_used, model_used, error_message).
    Never fabricates LLM output when providers are unreachable.
    """
    cfg = _get_runtime_ai_config(db)
    provider = (force_provider or cfg["provider"]).lower().strip()

    if provider in ("none", "rule_engine", "template_engine"):
        return None, provider, "", "Deterministic mode selected."

    if provider == "ollama":
        try:
            payload: Dict[str, Any] = {
                "model": cfg["ollama_model"],
                "prompt": prompt,
                "stream": False,
                "options": {"temperature": 0.25},
            }
            if system_prompt:
                payload["system"] = system_prompt
            if expect_json:
                payload["format"] = "json"
            with httpx.Client(timeout=45.0) as client:
                resp = client.post(f"{cfg['ollama_base_url']}/api/generate", json=payload)
                resp.raise_for_status()
                text = (resp.json().get("response") or "").strip()
                return text, "ollama", cfg["ollama_model"], None
        except Exception as exc:
            return None, "ollama_unavailable", cfg["ollama_model"], f"Ollama unavailable: {exc}"

    if provider == "openai":
        api_key = cfg["openai_api_key"]
        if not api_key:
            return None, "openai_unconfigured", cfg["openai_model"], "OpenAI API key is not configured."
        try:
            messages = []
            if system_prompt:
                messages.append({"role": "system", "content": system_prompt})
            messages.append({"role": "user", "content": prompt})
            body: Dict[str, Any] = {
                "model": cfg["openai_model"],
                "messages": messages,
                "temperature": 0.25,
            }
            if expect_json:
                body["response_format"] = {"type": "json_object"}
            with httpx.Client(timeout=45.0) as client:
                resp = client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                    json=body,
                )
                resp.raise_for_status()
                text = resp.json()["choices"][0]["message"]["content"].strip()
                return text, "openai", cfg["openai_model"], None
        except Exception as exc:
            return None, "openai_unavailable", cfg["openai_model"], f"OpenAI request failed: {exc}"

    return None, "unavailable", "", f"Unsupported AI provider: {provider}"


def parse_json_safely(raw_text: Optional[str]) -> Optional[Dict[str, Any]]:
    if not raw_text:
        return None
    text = raw_text.strip()
    try:
        parsed = json.loads(text)
        return parsed if isinstance(parsed, dict) else None
    except ValueError:
        pass
    match = re.search(r"\{.*\}", text, flags=re.DOTALL)
    if match:
        try:
            parsed = json.loads(match.group(0))
            return parsed if isinstance(parsed, dict) else None
        except ValueError:
            return None
    return None
