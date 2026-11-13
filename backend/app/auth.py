import hashlib
import hmac
import json
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qsl

import jwt
from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from .config import settings
from .db import get_db
from .models import AccountRole, AuthIdentity, MarketplaceUser, NexusCredential, UserModeration

JWT_ISSUER = "nexus-marketplace"


def create_session_token(
    account_id: int,
    provider: str,
    profile: dict | None = None,
    session_version: int | None = None,
) -> str:
    if len(settings.auth_secret_key) < 32:
        raise HTTPException(status_code=503, detail="AUTH_SECRET_KEY должен содержать минимум 32 символа.")
    now = datetime.now(timezone.utc)
    claims = {
        "sub": str(account_id),
        "provider": provider,
        "iss": JWT_ISSUER,
        "iat": now,
        # Keep accidental environment misconfiguration from creating multi-year sessions.
        "exp": now + timedelta(seconds=min(86400, max(300, settings.auth_session_ttl_seconds))),
    }
    if profile:
        claims["profile"] = profile
    if session_version is not None:
        claims["sv"] = int(session_version)
    return jwt.encode(claims, settings.auth_secret_key, algorithm="HS256")


def _verify_telegram_init_data(init_data: str) -> dict:
    if not init_data:
        raise HTTPException(status_code=401, detail="Войди через Telegram или Google.")
    if not settings.bot_token:
        raise HTTPException(status_code=503, detail="Telegram Mini App authentication не настроен.")

    pairs = parse_qsl(init_data, keep_blank_values=True)
    data = dict(pairs)
    if len(data) != len(pairs):
        raise HTTPException(status_code=401, detail="Некорректные данные Telegram.")
    received_hash = data.pop("hash", None)
    if not received_hash:
        raise HTTPException(status_code=401, detail="В данных Telegram отсутствует подпись.")

    check_string = "\n".join(f"{key}={value}" for key, value in sorted(data.items()))
    secret_key = hmac.new(b"WebAppData", settings.bot_token.encode("utf-8"), hashlib.sha256).digest()
    calculated_hash = hmac.new(secret_key, check_string.encode("utf-8"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(calculated_hash, received_hash):
        raise HTTPException(status_code=401, detail="Подпись Telegram недействительна.")

    try:
        auth_date = int(data.get("auth_date", "0"))
        tg_user = json.loads(data.get("user", "{}"))
        telegram_id = int(tg_user["id"])
    except (ValueError, TypeError, KeyError, json.JSONDecodeError):
        raise HTTPException(status_code=401, detail="Не удалось прочитать Telegram-профиль.")

    now = int(time.time())
    max_age = min(86400, max(60, settings.telegram_init_data_ttl_seconds))
    if auth_date > now + 60 or now - auth_date > max_age:
        raise HTTPException(status_code=401, detail="Сессия Telegram истекла. Перезапусти Mini App.")
    return {
        "telegram_id": telegram_id,
        "username": tg_user.get("username"),
        "first_name": tg_user.get("first_name", ""),
        "last_name": tg_user.get("last_name"),
        "auth_provider": "telegram",
    }


def get_current_user(
    init_data: str = Header(default="", alias="X-Telegram-Init-Data"),
    authorization: str | None = Header(default=None, alias="Authorization"),
    db: Session = Depends(get_db),
) -> dict:
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        if not token or len(settings.auth_secret_key) < 32:
            raise HTTPException(status_code=401, detail="Сессия недействительна. Войди снова.")
        try:
            claims = jwt.decode(
                token,
                settings.auth_secret_key,
                algorithms=["HS256"],
                issuer=JWT_ISSUER,
                options={"require": ["sub", "provider", "exp", "iat", "iss"]},
            )
            account_id = int(claims["sub"])
        except (jwt.PyJWTError, ValueError, TypeError, KeyError):
            raise HTTPException(status_code=401, detail="Сессия недействительна или истекла. Войди снова.")
        account_id_row = db.get(__import__("app.models", fromlist=["MarketplaceUser"]).MarketplaceUser, account_id)
        if account_id_row is None:
            raise HTTPException(status_code=401, detail="Профиль NEXUS не найден. Войди снова.")
        credential = db.get(NexusCredential, account_id)
        if credential is not None and claims.get("sv") != credential.session_version:
            raise HTTPException(status_code=401, detail="Сессия обновлена. Войди в NEXUS снова.")
        telegram_identity = db.query(AuthIdentity).filter(
            AuthIdentity.account_id == account_id,
            AuthIdentity.provider == "telegram",
        ).first()
        return {
            "id": account_id,
            "telegram_id": telegram_identity.telegram_user_id if telegram_identity else None,
            "username": account_id_row.username,
            "first_name": account_id_row.first_name,
            "last_name": account_id_row.last_name,
            "auth_provider": claims.get("provider", "session"),
            "email": (claims.get("profile") or {}).get("email"),
        }

    tg_user = _verify_telegram_init_data(init_data)
    identity = db.query(AuthIdentity).filter(
        AuthIdentity.provider == "telegram",
        AuthIdentity.telegram_user_id == tg_user["telegram_id"],
    ).first()
    account_id = identity.account_id if identity else tg_user["telegram_id"]
    return {
        "id": account_id,
        **tg_user,
    }


# Kept under the old name so existing marketplace routes continue to work.
verify_telegram_user = get_current_user


def get_optional_user(
    init_data: str = Header(default="", alias="X-Telegram-Init-Data"),
    authorization: str | None = Header(default=None, alias="Authorization"),
    db: Session = Depends(get_db),
) -> dict | None:
    if not init_data and not authorization:
        return None
    return get_current_user(init_data=init_data, authorization=authorization, db=db)


def _check_privileged_account(user: dict, db: Session) -> int:
    account_id = int(user["id"])
    if db.get(NexusCredential, account_id) is None:
        raise HTTPException(status_code=403, detail="Сначала заверши создание NEXUS ID.")
    profile = db.get(MarketplaceUser, account_id)
    if profile is None or not profile.public_nickname:
        raise HTTPException(status_code=403, detail="Сначала создай обязательный публичный ник в профиле NEXUSPLAY.")
    restriction = db.get(UserModeration, account_id)
    if restriction is not None:
        now = datetime.now(timezone.utc)
        blocked_until = restriction.blocked_until
        if blocked_until and blocked_until.tzinfo is None:
            blocked_until = blocked_until.replace(tzinfo=timezone.utc)
        if restriction.is_banned or (blocked_until and blocked_until > now):
            raise HTTPException(status_code=403, detail="Доступ ограничен администрацией NEXUS.")
    return account_id


def require_owner(
    user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Root owner is configured only by trusted server environment, never by UI/API."""
    if not settings.owner_account_ids:
        raise HTTPException(status_code=503, detail="Главный администратор ещё не назначен в backend/.env (NEXUS_OWNER_ACCOUNT_IDS).")
    account_id = _check_privileged_account(user, db)
    if account_id not in settings.owner_account_ids:
        raise HTTPException(status_code=403, detail="Операция доступна только главному администратору NEXUS.")
    return user


def require_admin(
    user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Every moderator request checks the current DB grant; JWT claims never contain roles."""
    account_id = _check_privileged_account(user, db)
    if account_id not in settings.owner_account_ids:
        grant = db.get(AccountRole, account_id)
        if grant is None or not grant.active or grant.role != "moderator":
            raise HTTPException(status_code=403, detail="Доступ только для назначенных модераторов NEXUS.")
    return user
