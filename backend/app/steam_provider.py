"""Configurable REST adapter for a contracted Steam top-up supplier.

No supplier is assumed. The supplier must implement the documented JSON contract
in README-STEAM-SUPPLIER.md. Credentials remain server-side only.
"""
import httpx
from fastapi import HTTPException
from .config import settings


class SteamSupplier:
    def __init__(self):
        self.base_url = settings.steam_supplier_base_url.strip().rstrip("/")
        self.api_key = settings.steam_supplier_api_key.strip()

    @property
    def configured(self) -> bool:
        if not self.base_url or not self.api_key or not self.regions:
            return False
        from urllib.parse import urlparse
        parsed = urlparse(self.base_url)
        local_http = parsed.hostname in {"localhost", "127.0.0.1"}
        return bool(parsed.netloc and (parsed.scheme == "https" or (parsed.scheme == "http" and local_http)))

    @property
    def regions(self) -> list[str]:
        return [item.strip().upper() for item in settings.steam_supported_regions.split(",") if item.strip()]

    def _request(self, method: str, path: str, *, payload: dict | None = None, idempotency_key: str | None = None) -> dict:
        if not self.configured:
            raise HTTPException(status_code=503, detail="Поставщик Steam не настроен. Добавь URL и API-ключ в backend/.env.")
        headers = {"Authorization": f"Bearer {self.api_key}", "Accept": "application/json"}
        if idempotency_key:
            headers["Idempotency-Key"] = idempotency_key
        url = f"{self.base_url}/{path.lstrip('/')}"
        try:
            with httpx.Client(timeout=15.0) as client:
                response = client.request(method, url, json=payload, headers=headers)
                response.raise_for_status()
                data = response.json()
        except httpx.HTTPStatusError as exc:
            raise HTTPException(status_code=502, detail=f"Поставщик Steam вернул ошибку HTTP {exc.response.status_code}.") from exc
        except (httpx.HTTPError, ValueError) as exc:
            raise HTTPException(status_code=502, detail="Не удалось связаться с поставщиком Steam или разобрать его ответ.") from exc
        if not isinstance(data, dict):
            raise HTTPException(status_code=502, detail="Поставщик Steam вернул неожиданный формат ответа.")
        return data

    def quote(self, *, login: str, region: str, amount_minor: int, currency: str) -> dict:
        if not self.regions:
            raise HTTPException(status_code=503, detail="Список поддерживаемых регионов Steam не настроен администратором.")
        if region.upper() not in self.regions:
            raise HTTPException(status_code=400, detail="Этот регион не включён в список поддерживаемых поставщиком.")
        data = self._request("POST", settings.steam_supplier_quote_path, payload={
            "steam_login": login, "region": region.upper(),
            "amount_minor": int(amount_minor), "currency": currency.upper(),
        })
        try:
            cost = int(data["supplier_cost_minor"])
            returned_currency = str(data.get("currency", currency)).upper()
        except (KeyError, TypeError, ValueError) as exc:
            raise HTTPException(status_code=502, detail="Ответ поставщика не содержит supplier_cost_minor.") from exc
        if cost <= 0 or len(returned_currency) != 3:
            raise HTTPException(status_code=502, detail="Поставщик вернул некорректную стоимость или валюту.")
        raw_quote_id = data.get("quote_id")
        quote_id = str(raw_quote_id).strip()[:160] if raw_quote_id is not None else ""
        return {"supplier_cost_minor": cost, "currency": returned_currency,
                "supplier_quote_id": quote_id}

    def create_order(self, *, order_id: int, login: str, region: str, amount_minor: int, currency: str, quote_id: str = "") -> dict:
        payload = {"client_order_id": str(order_id), "steam_login": login, "region": region,
                  "amount_minor": amount_minor, "currency": currency}
        if quote_id:
            payload["quote_id"] = quote_id
        data = self._request("POST", settings.steam_supplier_order_path, payload=payload,
                             idempotency_key=f"nexusplay-steam-{order_id}")
        raw_provider_id = data.get("order_id", data.get("id", ""))
        provider_id = str(raw_provider_id).strip() if raw_provider_id is not None else ""
        if not provider_id:
            raise HTTPException(status_code=502, detail="Поставщик не вернул идентификатор заказа.")
        return {"provider_order_id": provider_id, "status": str(data.get("status", "processing")).lower()}
