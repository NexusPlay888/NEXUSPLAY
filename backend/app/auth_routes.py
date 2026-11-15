import base64
import hashlib
import hmac
import secrets
import time
import smtplib
from email.message import EmailMessage
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx
import jwt
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .auth import JWT_ISSUER, create_session_token, verify_telegram_user
from .config import settings
from .brand_guard import validate_public_name, validate_public_nickname
from .db import get_db
from .models import (
    AuthIdentity,
    AuthRateLimit,
    ConsumedAuthToken,
    EmailTwoFactorChallenge,
    GoogleAuthNonce,
    MarketplaceUser,
    NexusCredential,
    OAuthLoginState,
    UserModeration,
)

router = APIRouter(prefix="/api/auth", tags=["authentication"])
USERNAME_PATTERN = r"^[A-Za-z0-9_]{3,24}$"


class GoogleCredentialIn(BaseModel):
    credential: str = Field(min_length=50, max_length=10000)
    nonce: str = Field(min_length=16, max_length=128)


class RegistrationIn(BaseModel):
    registration_token: str = Field(min_length=30, max_length=4096)
    nickname: str = Field(min_length=3, max_length=24, pattern=USERNAME_PATTERN)
    public_nickname: str = Field(min_length=3, max_length=20, pattern=r"^[A-Za-z0-9_-]{3,20}$")
    password: str = Field(min_length=10, max_length=128)
    password_confirm: str = Field(min_length=10, max_length=128)

    @field_validator("nickname")
    @classmethod
    def validate_nickname_brand(cls, value: str) -> str:
        return validate_public_name(value, "Никнейм")

    @field_validator("public_nickname")
    @classmethod
    def validate_public_nickname_value(cls, value: str) -> str:
        return validate_public_nickname(value)


class PasswordLoginIn(BaseModel):
    email: str | None = Field(default=None, min_length=5, max_length=320)
    nickname: str | None = Field(default=None, min_length=3, max_length=24)
    password: str = Field(min_length=1, max_length=128)


class EmailTwoFactorVerifyIn(BaseModel):
    challenge_id: str = Field(min_length=32, max_length=64)
    code: str = Field(pattern=r"^[0-9]{6}$")


class EmailNicknameRecoveryRequestIn(BaseModel):
    email: str | None = Field(default=None, min_length=5, max_length=320)
    mode: str = Field(default="password", pattern=r"^(nickname|password)$")


class EmailNicknameRecoveryVerifyIn(BaseModel):
    challenge_id: str = Field(min_length=32, max_length=64)
    email: str | None = Field(default=None, min_length=5, max_length=320)
    code: str = Field(pattern=r"^[0-9]{6}$")
    mode: str = Field(default="password", pattern=r"^(nickname|password)$")


class EmailTwoFactorSettingIn(BaseModel):
    enabled: bool
    current_password: str = Field(min_length=1, max_length=128)


class PasswordResetOptionsIn(BaseModel):
    nickname: str | None = Field(default=None, min_length=3, max_length=24)


class GooglePasswordResetIn(GoogleCredentialIn):
    nickname: str | None = Field(default=None, min_length=3, max_length=24)


class PasswordResetConfirmIn(BaseModel):
    reset_token: str = Field(min_length=30, max_length=4096)
    password: str = Field(min_length=10, max_length=128)
    password_confirm: str = Field(min_length=10, max_length=128)


class PasswordChangeIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=10, max_length=128)
    new_password_confirm: str = Field(min_length=10, max_length=128)


def _normalise_nickname(value: str) -> str:
    return value.strip().lower()


def _telegram_login_is_configured() -> bool:
    client_id = (settings.telegram_login_client_id or "").strip()
    client_secret = (settings.telegram_login_client_secret or "").strip()
    redirect_uri = (settings.telegram_login_redirect_uri or "").strip()
    lowered = f"{client_id} {client_secret} {redirect_uri}".lower()
    return bool(
        client_id.isdigit()
        and client_secret
        and redirect_uri.startswith("https://")
        and not any(marker in lowered for marker in ("your-", "example.com", "replace-me", "placeholder"))
    )


def _check_user_is_not_blocked(db: Session, account_id: int) -> None:
    restriction = db.get(UserModeration, account_id)
    if not restriction:
        return
    now = datetime.now(timezone.utc)
    blocked_until = restriction.blocked_until
    if blocked_until and blocked_until.tzinfo is None:
        blocked_until = blocked_until.replace(tzinfo=timezone.utc)
    if restriction.is_banned:
        raise HTTPException(status_code=403, detail="Аккаунт заблокирован администрацией.")
    if blocked_until and blocked_until > now:
        raise HTTPException(status_code=403, detail=f"Аккаунт временно ограничен до {blocked_until.isoformat()}.")


def _verify_google_credential(payload: GoogleCredentialIn, db: Session, purpose: str, account_id: int | None = None) -> dict:
    if not settings.google_client_id:
        raise HTTPException(status_code=503, detail="Google Sign-In не настроен администратором.")
    try:
        google_jwks = jwt.PyJWKClient("https://www.googleapis.com/oauth2/v3/certs")
        signing_key = google_jwks.get_signing_key_from_jwt(payload.credential).key
        claims = jwt.decode(
            payload.credential,
            signing_key,
            algorithms=["RS256"],
            audience=settings.google_client_id,
            options={"require": ["exp", "iat", "iss", "aud", "sub"]},
        )
    except Exception:
        raise HTTPException(status_code=401, detail="Не удалось проверить Google ID token.")
    if claims.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(status_code=401, detail="Недопустимый издатель Google token.")
    if claims.get("nonce") != payload.nonce:
        raise HTTPException(status_code=401, detail="Google nonce не совпадает. Повтори вход.")
    nonce_row = (
        db.query(GoogleAuthNonce)
        .filter(GoogleAuthNonce.nonce == payload.nonce)
        .with_for_update()
        .first()
    )
    if nonce_row is None or nonce_row.purpose != purpose or nonce_row.used_at is not None:
        raise HTTPException(status_code=401, detail="Google подтверждение уже использовано или устарело. Повтори попытку.")
    expiry = nonce_row.expires_at
    if expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=timezone.utc)
    if expiry <= datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Google подтверждение истекло. Повтори попытку.")
    if nonce_row.account_id is not None and account_id != nonce_row.account_id:
        raise HTTPException(status_code=403, detail="Google подтверждение запрошено для другого NEXUS ID.")
    nonce_row.used_at = datetime.now(timezone.utc)
    if claims.get("email_verified") is not True or not claims.get("email"):
        raise HTTPException(status_code=403, detail="Для входа нужен подтверждённый Google email.")
    if not claims.get("sub"):
        raise HTTPException(status_code=401, detail="В Google token отсутствует идентификатор аккаунта.")
    return claims


def _new_google_account_id(db: Session) -> int:
    # Existing marketplace rows use Telegram IDs. Keep non-Telegram accounts in a
    # signed-BIGINT range while retaining backwards compatibility with legacy FKs.
    for _ in range(30):
        candidate = secrets.randbelow(2_000_000_000_000_000_000) + 6_000_000_000_000_000_000
        if db.get(MarketplaceUser, candidate) is None:
            return candidate
    raise HTTPException(status_code=503, detail="Не удалось создать аккаунт. Попробуй ещё раз.")


def _ensure_google_account(db: Session, claims: dict) -> tuple[MarketplaceUser, AuthIdentity]:
    subject = str(claims["sub"])
    import hashlib
    print("[AUTH-DIAG] Google subject fingerprint:", hashlib.sha256(subject.encode("utf-8")).hexdigest()[:12])
    identity = db.query(AuthIdentity).filter(
        AuthIdentity.provider == "google", AuthIdentity.provider_subject == subject
    ).first()
    email = claims["email"].strip().lower()
    display_name = (claims.get("name") or claims.get("given_name") or "NEXUS User")[:128]
    if identity:
        account = db.get(MarketplaceUser, identity.account_id)
        if account is None:
            raise HTTPException(status_code=409, detail="Связанный NEXUS аккаунт не найден.")
        identity.email = email
        identity.email_verified = True
        identity.display_name = display_name[:160]
        return account, identity

    account_id = _new_google_account_id(db)
    account = MarketplaceUser(
        telegram_id=account_id,
        username=None,
        first_name=display_name,
        last_name=(claims.get("family_name") or "")[:128] or None,
    )
    db.add(account)
    db.flush()
    identity = AuthIdentity(
        provider="google",
        provider_subject=subject,
        account_id=account_id,
        email=email,
        email_verified=True,
        display_name=display_name[:160],
    )
    db.add(identity)
    db.flush()
    return account, identity


def _issue_flow_token(account_id: int, purpose: str, provider: str, ttl_minutes: int = 15) -> str:
    if len(settings.auth_secret_key) < 32:
        raise HTTPException(status_code=503, detail="AUTH_SECRET_KEY должен содержать минимум 32 символа.")
    now = datetime.now(timezone.utc)
    claims = {
        "sub": str(account_id),
        "purpose": purpose,
        "provider": provider,
        "iss": JWT_ISSUER,
        "iat": now,
        "exp": now + timedelta(minutes=ttl_minutes),
        "jti": secrets.token_urlsafe(16),
    }
    return jwt.encode(claims, settings.auth_secret_key, algorithm="HS256")


def _decode_flow_token(token: str, purpose: str) -> dict:
    if len(settings.auth_secret_key) < 32:
        raise HTTPException(status_code=503, detail="AUTH_SECRET_KEY не настроен корректно.")
    try:
        claims = jwt.decode(
            token,
            settings.auth_secret_key,
            algorithms=["HS256"],
            issuer=JWT_ISSUER,
            options={"require": ["sub", "purpose", "provider", "iss", "iat", "exp", "jti"]},
        )
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Ссылка подтверждения истекла. Начни процесс заново.")
    if claims.get("purpose") != purpose:
        raise HTTPException(status_code=403, detail="Недопустимый тип подтверждения.")
    return claims


def _session_for_account(db: Session, account: MarketplaceUser, provider: str, profile: dict | None = None) -> str:
    credential = db.get(NexusCredential, account.telegram_id)
    version = credential.session_version if credential else None
    return create_session_token(account.telegram_id, provider, profile, session_version=version)


def _hash_password(password: str) -> str:
    # scrypt is memory-hard; random per-password salt and encoded parameters allow future upgrades.
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1, dklen=64)
    return f"scrypt$16384$8$1${salt.hex()}${digest.hex()}"


def _verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, n, r, p, salt_hex, digest_hex = encoded.split("$", 5)
        if algorithm != "scrypt":
            return False
        expected = bytes.fromhex(digest_hex)
        actual = hashlib.scrypt(
            password.encode("utf-8"), salt=bytes.fromhex(salt_hex),
            n=int(n), r=int(r), p=int(p), dklen=len(expected),
        )
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def _validate_password_pair(password: str, confirmation: str) -> None:
    if password != confirmation:
        raise HTTPException(status_code=422, detail="Пароли не совпадают.")
    if len(password) < 10:
        raise HTTPException(status_code=422, detail="Пароль должен содержать не менее 10 символов.")
    if password.strip() != password:
        raise HTTPException(status_code=422, detail="Убери пробелы в начале и конце пароля.")


def _rate_limit_key(nickname: str, request: Request, action: str) -> str:
    ip = request.client.host if request.client else "unknown"
    raw = f"{action}:{_normalise_nickname(nickname)}:{ip}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _check_rate_limit(db: Session, key: str) -> AuthRateLimit | None:
    row = db.get(AuthRateLimit, key)
    if row is None:
        return None
    now = datetime.now(timezone.utc)
    blocked_until = row.blocked_until
    if blocked_until and blocked_until.tzinfo is None:
        blocked_until = blocked_until.replace(tzinfo=timezone.utc)
    if blocked_until and blocked_until > now:
        raise HTTPException(status_code=429, detail="Слишком много попыток. Попробуй позже.")
    window_started = row.window_started_at
    if window_started.tzinfo is None:
        window_started = window_started.replace(tzinfo=timezone.utc)
    if now - window_started > timedelta(minutes=15):
        row.attempts = 0
        row.window_started_at = now
        row.blocked_until = None
        db.flush()
    return row


def _record_failed_attempt(db: Session, key: str) -> None:
    now = datetime.now(timezone.utc)
    row = db.get(AuthRateLimit, key)
    if row is None:
        row = AuthRateLimit(key=key, attempts=1, window_started_at=now)
        db.add(row)
    else:
        started = row.window_started_at
        if started.tzinfo is None:
            started = started.replace(tzinfo=timezone.utc)
        if now - started > timedelta(minutes=15):
            row.attempts = 1
            row.window_started_at = now
            row.blocked_until = None
        else:
            row.attempts += 1
        if row.attempts >= 8:
            row.blocked_until = now + timedelta(minutes=15)
    db.commit()


def _frontend_redirect(**params: str) -> RedirectResponse:
    url = settings.frontend_url.rstrip("/") + "/#" + urlencode(params)
    return RedirectResponse(url=url, status_code=303)


def _send_email_otp(recipient: str, code: str) -> None:
    required = (settings.smtp_host, settings.smtp_username, settings.smtp_password, settings.smtp_from_email)
    if not all(required):
        raise HTTPException(status_code=503, detail="Email 2FA пока не настроена: администратору нужно указать SMTP-параметры в backend/.env.")
    message = EmailMessage()
    message["Subject"] = "Код входа NEXUS"
    message["From"] = settings.smtp_from_email
    message["To"] = recipient
    message.set_content(f"Твой код подтверждения NEXUS: {code}\n\nКод действует 5 минут. Если ты не пытался войти, просто проигнорируй это письмо.")
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as server:
            if settings.smtp_use_tls:
                server.starttls()
            server.login(settings.smtp_username, settings.smtp_password)
            server.send_message(message)
    except Exception:
        raise HTTPException(status_code=503, detail="Не удалось отправить код на почту. Проверь SMTP-настройки.")


def _send_nickname_recovery_otp(recipient: str, code: str, mode: str) -> None:
    required = (settings.smtp_host, settings.smtp_username, settings.smtp_password, settings.smtp_from_email)
    if not all(required):
        raise HTTPException(status_code=503, detail="Восстановление по почте пока не настроено администратором (SMTP).")
    message = EmailMessage()
    message["Subject"] = "Восстановление NEXUS ID"
    message["From"] = settings.smtp_from_email
    message["To"] = recipient
    next_step = (
        "После проверки почты мы покажем NEXUS ID, привязанные к этому адресу."
        if mode == "nickname"
        else "После проверки почты ты сможешь выбрать NEXUS ID и задать новый пароль."
    )
    message.set_content(
        f"Код подтверждения для восстановления NEXUS ID: {code}\n\n"
        f"{next_step}\n"
        "Код действует 5 минут, допускает не более пяти неверных попыток и может быть использован только один раз. "
        "Если ты не запрашивал восстановление, проигнорируй это письмо."
    )
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as server:
            if settings.smtp_use_tls:
                server.starttls()
            server.login(settings.smtp_username, settings.smtp_password)
            server.send_message(message)
    except Exception:
        raise HTTPException(status_code=503, detail="Не удалось отправить письмо. Проверь SMTP-настройки.")


def _otp_digest(challenge_id: str, code: str) -> str:
    return hmac.new(settings.auth_secret_key.encode(), f"{challenge_id}:{code}".encode(), hashlib.sha256).hexdigest()


@router.get("/config")
def auth_config():
    return {
        "google_client_id": settings.google_client_id or None,
        "telegram_login_enabled": _telegram_login_is_configured(),
        "session_ttl_seconds": settings.auth_session_ttl_seconds,
        "password_login_enabled": True,
    }


@router.get("/google/nonce")
def google_nonce(
    purpose: str = "login",
    nickname: str | None = None,
    init_data: str = Header(default="", alias="X-Telegram-Init-Data"),
    authorization: str | None = Header(default=None, alias="Authorization"),
    db: Session = Depends(get_db),
):
    if not settings.google_client_id:
        raise HTTPException(status_code=503, detail="Google Sign-In не настроен администратором.")
    if purpose not in {"login", "link", "recovery"}:
        raise HTTPException(status_code=422, detail="Неизвестный сценарий Google авторизации.")
    account_id = None
    if purpose == "link":
        principal = verify_telegram_user(init_data=init_data, authorization=authorization, db=db)
        account_id = principal["id"]
        _check_user_is_not_blocked(db, account_id)
    elif purpose == "recovery":
        if not nickname:
            raise HTTPException(status_code=422, detail="Укажи никнейм NEXUS ID.")
        credential = db.query(NexusCredential).filter(
            NexusCredential.nickname_normalized == _normalise_nickname(nickname)
        ).first()
        if credential is None:
            raise HTTPException(status_code=404, detail="NEXUS ID не найден или Google не привязан.")
        identity = db.query(AuthIdentity).filter(
            AuthIdentity.account_id == credential.account_id, AuthIdentity.provider == "google"
        ).first()
        if identity is None:
            raise HTTPException(status_code=403, detail="Google не привязан к этому NEXUS ID.")
        account_id = credential.account_id
    nonce = secrets.token_urlsafe(32)
    db.add(GoogleAuthNonce(
        nonce=nonce, purpose=purpose, account_id=account_id,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=5),
    ))
    db.commit()
    return {"nonce": nonce}


@router.post("/google")
def google_sign_in(payload: GoogleCredentialIn, db: Session = Depends(get_db)):
    claims = _verify_google_credential(payload, db, "login")
    account, identity = _ensure_google_account(db, claims)
    _check_user_is_not_blocked(db, account.telegram_id)
    credential = db.get(NexusCredential, account.telegram_id)
    db.commit()
    if credential is None:
        return {
            "registration_required": True,
            "registration_token": _issue_flow_token(account.telegram_id, "nexus_registration", "google"),
            "provider": "google",
            "first_name": account.first_name,
            "email": identity.email,
        }
    return {
        "access_token": _session_for_account(db, account, "google", {"username": credential.nickname, "first_name": account.first_name, "email": identity.email}),
        "token_type": "Bearer",
        "expires_in": settings.auth_session_ttl_seconds,
        "user": {"account_id": account.telegram_id, "nickname": credential.nickname},
    }


@router.post("/google/link")
def google_link(
    payload: GoogleCredentialIn,
    current: dict = Depends(verify_telegram_user),
    db: Session = Depends(get_db),
):
    claims = _verify_google_credential(payload, db, "link", current["id"])
    if db.get(NexusCredential, current["id"]) is None:
        raise HTTPException(status_code=403, detail="Сначала заверши создание NEXUS ID, затем привязывай дополнительные способы входа.")
    _check_user_is_not_blocked(db, current["id"])
    subject = str(claims["sub"])
    existing = db.query(AuthIdentity).filter(
        AuthIdentity.provider == "google", AuthIdentity.provider_subject == subject
    ).first()
    if existing and existing.account_id != current["id"]:
        raise HTTPException(status_code=409, detail="Этот Google аккаунт уже привязан к другому профилю NEXUS.")
    if existing:
        db.commit()  # consume the server-issued single-use Google nonce
        return {"ok": True, "already_linked": True, "email": existing.email}

    account = db.get(MarketplaceUser, current["id"])
    if account is None:
        raise HTTPException(status_code=404, detail="Профиль NEXUS не найден.")
    db.add(AuthIdentity(
        provider="google", provider_subject=subject, account_id=current["id"],
        email=claims["email"].strip().lower(), email_verified=True,
        display_name=(claims.get("name") or "")[:160],
    ))
    db.commit()
    return {"ok": True, "email": claims["email"], "provider": "google"}


@router.post("/register/complete")
def complete_registration(payload: RegistrationIn, db: Session = Depends(get_db)):
    claims = _decode_flow_token(payload.registration_token, "nexus_registration")
    _validate_password_pair(payload.password, payload.password_confirm)
    nickname = validate_public_name(payload.nickname.strip(), "Никнейм")
    normalized = _normalise_nickname(nickname)
    public_nickname = validate_public_nickname(payload.public_nickname)
    public_nickname_normalized = public_nickname.casefold()
    if db.get(ConsumedAuthToken, claims["jti"]) is not None:
        raise HTTPException(status_code=409, detail="Ссылка создания аккаунта уже использована. Войди снова.")
    account_id = int(claims["sub"])
    account = db.get(MarketplaceUser, account_id)
    if account is None:
        raise HTTPException(status_code=404, detail="Профиль провайдера не найден. Повтори вход через Google или Telegram.")
    credential = db.get(NexusCredential, account_id)
    if credential is not None:
        raise HTTPException(status_code=409, detail="NEXUS ID уже создан. Войди по никнейму и паролю.")
    identity = db.query(AuthIdentity).filter(
        AuthIdentity.account_id == account_id,
        AuthIdentity.provider == claims["provider"],
    ).first()
    if identity is None:
        raise HTTPException(status_code=403, detail="Подтверждение провайдера не найдено. Повтори вход.")
    _check_user_is_not_blocked(db, account_id)
    existing_public_nickname = db.query(MarketplaceUser.telegram_id).filter(
        MarketplaceUser.public_nickname_normalized == public_nickname_normalized
    ).first()
    if existing_public_nickname is not None:
        raise HTTPException(status_code=409, detail="Этот публичный ник уже занят. Придумай другой.")
    if account.public_nickname_normalized and account.public_nickname_normalized != public_nickname_normalized:
        raise HTTPException(status_code=409, detail="Публичный ник для аккаунта уже закреплён и не меняется.")
    credential = NexusCredential(
        account_id=account_id,
        nickname=nickname,
        nickname_normalized=normalized,
        password_hash=_hash_password(payload.password),
        session_version=1,
    )
    account.username = nickname
    account.public_nickname = public_nickname
    account.public_nickname_normalized = public_nickname_normalized
    db.add(credential)
    db.add(ConsumedAuthToken(
        jti=claims["jti"], purpose="nexus_registration",
        expires_at=datetime.fromtimestamp(claims["exp"], tz=timezone.utc),
    ))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="NEXUS ID или публичный ник уже занят. Проверь оба поля и попробуй снова.")
    return {
        "access_token": _session_for_account(db, account, claims["provider"], {"username": nickname}),
        "token_type": "Bearer",
        "expires_in": settings.auth_session_ttl_seconds,
        "user": {"account_id": account_id, "nickname": nickname},
    }


@router.post("/password/login")
def password_login(payload: PasswordLoginIn, request: Request, db: Session = Depends(get_db)):
    email = (payload.email or "").strip().lower()
    nickname = (payload.nickname or "").strip()
    if bool(email) == bool(nickname):
        raise HTTPException(status_code=422, detail="Укажи только почту или только никнейм.")
    if email:
        if "@" not in email or "." not in email.rsplit("@", 1)[-1] or any(ch.isspace() for ch in email):
            raise HTTPException(status_code=422, detail="Укажи корректный адрес электронной почты.")
        identifier = email
        key = _rate_limit_key(identifier, request, "password_login")
        _check_rate_limit(db, key)
        identities = db.query(AuthIdentity).filter(
            AuthIdentity.email.isnot(None),
            AuthIdentity.email_verified.is_(True),
        ).all()
        matches = [row for row in identities if row.email and hmac.compare_digest(row.email.strip().lower(), email)]
        account_ids = {row.account_id for row in matches}
        if len(account_ids) != 1:
            _record_failed_attempt(db, key)
            raise HTTPException(status_code=401, detail="Не удалось выполнить вход. Проверь почту и пароль.")
        account_id = next(iter(account_ids))
        email_identity = next(row for row in matches if row.account_id == account_id)
        credential = db.query(NexusCredential).filter(NexusCredential.account_id == account_id).first()
    else:
        normalized = _normalise_nickname(nickname)
        key = _rate_limit_key(normalized, request, "password_login")
        _check_rate_limit(db, key)
        credential = db.query(NexusCredential).filter(NexusCredential.nickname_normalized == normalized).first()
        email_identity = None
    if credential is None or not _verify_password(payload.password, credential.password_hash):
        _record_failed_attempt(db, key)
        raise HTTPException(status_code=401, detail="Неверный почтовый адрес или никнейм либо пароль.")
    account = db.get(MarketplaceUser, credential.account_id)
    if account is None:
        _record_failed_attempt(db, key)
        raise HTTPException(status_code=401, detail="Не удалось выполнить вход. Проверь данные.")
    _check_user_is_not_blocked(db, account.telegram_id)
    if email_identity is None:
        email_identity = db.query(AuthIdentity).filter(
            AuthIdentity.account_id == account.telegram_id,
            AuthIdentity.email.isnot(None),
            AuthIdentity.email_verified.is_(True),
        ).first()
        if email_identity is None:
            raise HTTPException(status_code=403, detail="К этому NEXUS ID не привязана подтверждённая почта.")
    rate_row = db.get(AuthRateLimit, key)
    if rate_row:
        db.delete(rate_row)
    if credential.email_2fa_enabled:
        if not email_identity:
            db.commit()
            raise HTTPException(status_code=409, detail="Для email 2FA нет подтверждённой почты.")
        challenge_id = secrets.token_urlsafe(32)
        code = f"{secrets.randbelow(1_000_000):06d}"
        now = datetime.now(timezone.utc)
        db.add(EmailTwoFactorChallenge(
            id=challenge_id,
            account_id=account.telegram_id,
            code_hash=_otp_digest(challenge_id, code),
            expires_at=now + timedelta(minutes=5),
        ))
        db.commit()
        _send_email_otp(email_identity.email, code)
        return {"requires_2fa": True, "challenge_id": challenge_id, "message": "Код отправлен на привязанную почту. Он действует 5 минут."}
    db.commit()
    return {
        "access_token": _session_for_account(db, account, "password", {"username": credential.nickname}),
        "token_type": "Bearer",
        "expires_in": settings.auth_session_ttl_seconds,
        "user": {"account_id": account.telegram_id, "nickname": credential.nickname},
    }

@router.post("/password/login/verify-email")
def password_login_verify_email(payload: EmailTwoFactorVerifyIn, request: Request, db: Session = Depends(get_db)):
    if payload.challenge_id.startswith(("nrec_", "prec_")):
        raise HTTPException(status_code=401, detail="Код предназначен для восстановления NEXUS ID, а не для входа.")
    challenge = db.get(EmailTwoFactorChallenge, payload.challenge_id)
    now = datetime.now(timezone.utc)
    if challenge is None or challenge.consumed_at is not None:
        raise HTTPException(status_code=401, detail="Код недействителен или уже использован. Войди заново.")
    expires = challenge.expires_at if challenge.expires_at.tzinfo else challenge.expires_at.replace(tzinfo=timezone.utc)
    if expires <= now:
        raise HTTPException(status_code=401, detail="Срок действия кода истёк. Войди заново.")
    if challenge.attempts >= 5:
        raise HTTPException(status_code=429, detail="Слишком много неверных кодов. Войди заново позже.")
    if not hmac.compare_digest(challenge.code_hash, _otp_digest(payload.challenge_id, payload.code)):
        challenge.attempts += 1
        db.commit()
        raise HTTPException(status_code=401, detail="Неверный код подтверждения.")
    challenge.consumed_at = now
    credential = db.get(NexusCredential, challenge.account_id)
    account = db.get(MarketplaceUser, challenge.account_id)
    if credential is None or account is None or not credential.email_2fa_enabled:
        db.commit()
        raise HTTPException(status_code=401, detail="Вход больше недоступен. Начни заново.")
    _check_user_is_not_blocked(db, account.telegram_id)
    db.commit()
    return {"access_token": _session_for_account(db, account, "password", {"username": credential.nickname}), "token_type": "Bearer", "expires_in": settings.auth_session_ttl_seconds, "user": {"account_id": account.telegram_id, "nickname": credential.nickname}}


@router.post("/password/2fa")
def set_email_two_factor(payload: EmailTwoFactorSettingIn, current: dict = Depends(verify_telegram_user), db: Session = Depends(get_db)):
    credential = db.get(NexusCredential, current["id"])
    if credential is None or not _verify_password(payload.current_password, credential.password_hash):
        raise HTTPException(status_code=401, detail="Неверный текущий пароль NEXUS ID.")
    if payload.enabled:
        email_identity = db.query(AuthIdentity).filter(AuthIdentity.account_id == current["id"], AuthIdentity.email.isnot(None), AuthIdentity.email_verified.is_(True)).first()
        if email_identity is None:
            raise HTTPException(status_code=409, detail="Сначала привяжи Google с подтверждённым email.")
        if not all((settings.smtp_host, settings.smtp_username, settings.smtp_password, settings.smtp_from_email)):
            raise HTTPException(status_code=503, detail="SMTP ещё не настроен администратором. Email 2FA пока нельзя включить.")
    credential.email_2fa_enabled = payload.enabled
    db.commit()
    return {"ok": True, "email_2fa_enabled": credential.email_2fa_enabled}


@router.post("/password/recovery/email/request")
def password_recovery_email_request(
    payload: EmailNicknameRecoveryRequestIn,
    request: Request,
    db: Session = Depends(get_db),
):
    email = payload.email.strip().lower()
    mode = payload.mode
    if "@" not in email or "." not in email.rsplit("@", 1)[-1] or any(ch.isspace() for ch in email):
        raise HTTPException(status_code=422, detail="Укажи корректный адрес электронной почты.")
    if not all((settings.smtp_host, settings.smtp_username, settings.smtp_password, settings.smtp_from_email)):
        raise HTTPException(status_code=503, detail="Восстановление по почте пока не настроено администратором (SMTP).")

    rate_key = _rate_limit_key(email, request, f"{mode}_recovery_email")
    ip = request.client.host if request.client else "unknown"
    ip_rate_key = hashlib.sha256(f"{mode}_recovery_ip:{ip}".encode("utf-8")).hexdigest()
    _check_rate_limit(db, rate_key)
    _check_rate_limit(db, ip_rate_key)

    identity = (
        db.query(AuthIdentity)
        .join(NexusCredential, NexusCredential.account_id == AuthIdentity.account_id)
        .filter(
            AuthIdentity.email == email,
            AuthIdentity.email_verified.is_(True),
        )
        .order_by(AuthIdentity.created_at.asc())
        .first()
    )

    # Opaque purpose-bound IDs keep account existence private and prevent using
    # a nickname-recovery OTP as a password-reset or login-2FA OTP.
    challenge_id = ("nrec_" if mode == "nickname" else "prec_") + secrets.token_urlsafe(26)
    code = None
    if identity is not None:
        code = f"{secrets.randbelow(1_000_000):06d}"
        now = datetime.now(timezone.utc)
        db.add(EmailTwoFactorChallenge(
            id=challenge_id,
            account_id=identity.account_id,
            code_hash=_otp_digest(challenge_id, code),
            expires_at=now + timedelta(minutes=5),
        ))

    # Count all requests, including unknown emails, to limit enumeration and mail abuse.
    _record_failed_attempt(db, rate_key)
    _record_failed_attempt(db, ip_rate_key)
    if identity is not None and code:
        _send_nickname_recovery_otp(email, code, mode)

    return {
        "ok": True,
        "message": "Если к этой почте привязан NEXUS ID, на неё отправлен код подтверждения. Проверь входящие и папку «Спам».",
        "challenge_id": challenge_id,
    }


@router.post("/password/recovery/email/verify")
def password_recovery_email_verify(
    payload: EmailNicknameRecoveryVerifyIn,
    request: Request,
    db: Session = Depends(get_db),
):
    expected_prefix = "nrec_" if payload.mode == "nickname" else "prec_"
    if not payload.challenge_id.startswith(expected_prefix):
        raise HTTPException(status_code=401, detail="Код не подходит для выбранного сценария восстановления.")
    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.rsplit("@", 1)[-1] or any(ch.isspace() for ch in email):
        raise HTTPException(status_code=422, detail="Укажи корректный адрес электронной почты.")

    rate_key = _rate_limit_key(email, request, f"{payload.mode}_recovery_verify")
    ip = request.client.host if request.client else "unknown"
    ip_rate_key = hashlib.sha256(f"{payload.mode}_recovery_verify_ip:{ip}".encode("utf-8")).hexdigest()
    _check_rate_limit(db, rate_key)
    _check_rate_limit(db, ip_rate_key)

    challenge = db.get(EmailTwoFactorChallenge, payload.challenge_id)
    now = datetime.now(timezone.utc)
    if challenge is None or challenge.consumed_at is not None:
        raise HTTPException(status_code=401, detail="Код недействителен или уже использован. Запроси новый код.")
    expires = challenge.expires_at if challenge.expires_at.tzinfo else challenge.expires_at.replace(tzinfo=timezone.utc)
    if expires <= now:
        raise HTTPException(status_code=401, detail="Срок действия кода истёк. Запроси новый код.")
    if challenge.attempts >= 5:
        raise HTTPException(status_code=429, detail="Слишком много неверных кодов. Запроси новый код позже.")

    if not hmac.compare_digest(challenge.code_hash, _otp_digest(payload.challenge_id, payload.code)):
        challenge.attempts += 1
        _record_failed_attempt(db, rate_key)
        _record_failed_attempt(db, ip_rate_key)
        raise HTTPException(status_code=401, detail="Неверный код подтверждения.")

    credentials = (
        db.query(NexusCredential)
        .join(AuthIdentity, AuthIdentity.account_id == NexusCredential.account_id)
        .filter(
            AuthIdentity.email == email,
            AuthIdentity.email_verified.is_(True),
        )
        .distinct()
        .all()
    )
    if not any(item.account_id == challenge.account_id for item in credentials):
        challenge.attempts += 1
        _record_failed_attempt(db, rate_key)
        _record_failed_attempt(db, ip_rate_key)
        raise HTTPException(status_code=401, detail="Код или почта не совпадают. Проверь адрес и попробуй ещё раз.")

    challenge.consumed_at = now
    ordered_credentials = sorted(credentials, key=lambda row: row.nickname_normalized)
    if payload.mode == "nickname":
        accounts = [{"nickname": item.nickname} for item in ordered_credentials]
    else:
        accounts = [
            {
                "nickname": item.nickname,
                "reset_token": _issue_flow_token(item.account_id, "nexus_password_reset", "email", ttl_minutes=10),
            }
            for item in ordered_credentials
        ]
    db.commit()
    return {"ok": True, "mode": payload.mode, "accounts": accounts}


@router.post("/password/reset/options")
def password_reset_options(payload: PasswordResetOptionsIn, db: Session = Depends(get_db)):
    credential = db.query(NexusCredential).filter(
        NexusCredential.nickname_normalized == _normalise_nickname(payload.nickname)
    ).first()
    providers: list[str] = []
    if credential:
        providers = [row.provider for row in db.query(AuthIdentity).filter(AuthIdentity.account_id == credential.account_id).all()]
    return {
        "providers": sorted(set(providers)),
        "google_enabled": bool(settings.google_client_id and "google" in providers),
        "telegram_enabled": bool(_telegram_login_is_configured() and "telegram" in providers),
        "message": "Для восстановления подтверди владение уже привязанным Google или Telegram аккаунтом.",
    }


@router.post("/password/reset/google")
def password_reset_google(payload: GooglePasswordResetIn, db: Session = Depends(get_db)):
    credential = db.query(NexusCredential).filter(
        NexusCredential.nickname_normalized == _normalise_nickname(payload.nickname)
    ).first()
    claims = _verify_google_credential(payload, db, "recovery", credential.account_id if credential else None)
    identity = db.query(AuthIdentity).filter(
        AuthIdentity.provider == "google", AuthIdentity.provider_subject == str(claims["sub"])
    ).first()
    if credential is None or identity is None or identity.account_id != credential.account_id:
        raise HTTPException(status_code=403, detail="Этот Google аккаунт не привязан к указанному NEXUS ID.")
    _check_user_is_not_blocked(db, credential.account_id)
    db.commit()  # consume the server-issued single-use Google nonce
    return {"reset_token": _issue_flow_token(credential.account_id, "nexus_password_reset", "google", ttl_minutes=10)}


@router.post("/password/reset/confirm")
def password_reset_confirm(payload: PasswordResetConfirmIn, db: Session = Depends(get_db)):
    claims = _decode_flow_token(payload.reset_token, "nexus_password_reset")
    _validate_password_pair(payload.password, payload.password_confirm)
    if db.get(ConsumedAuthToken, claims["jti"]) is not None:
        raise HTTPException(status_code=409, detail="Ссылка восстановления уже использована. Начни процесс заново.")
    account_id = int(claims["sub"])
    credential = db.get(NexusCredential, account_id)
    if credential is None:
        raise HTTPException(status_code=404, detail="NEXUS ID не найден.")
    _check_user_is_not_blocked(db, account_id)
    credential.password_hash = _hash_password(payload.password)
    credential.password_changed_at = datetime.now(timezone.utc)
    credential.session_version += 1
    db.add(ConsumedAuthToken(
        jti=claims["jti"], purpose="nexus_password_reset",
        expires_at=datetime.fromtimestamp(claims["exp"], tz=timezone.utc),
    ))
    db.commit()
    return {"ok": True, "nickname": credential.nickname, "message": "Пароль изменён. Войди с новым паролем."}


@router.post("/password/change")
def password_change(
    payload: PasswordChangeIn,
    current: dict = Depends(verify_telegram_user),
    db: Session = Depends(get_db),
):
    _validate_password_pair(payload.new_password, payload.new_password_confirm)
    credential = db.get(NexusCredential, current["id"])
    if credential is None or not _verify_password(payload.current_password, credential.password_hash):
        raise HTTPException(status_code=401, detail="Текущий пароль указан неверно.")
    credential.password_hash = _hash_password(payload.new_password)
    credential.password_changed_at = datetime.now(timezone.utc)
    credential.session_version += 1
    db.commit()
    return {"ok": True, "message": "Пароль изменён. Для безопасности войди снова."}


@router.get("/telegram/start")
def telegram_login_start(
    purpose: str = "login",
    username: str | None = None,
    link: bool = False,
    init_data: str = Header(default="", alias="X-Telegram-Init-Data"),
    authorization: str | None = Header(default=None, alias="Authorization"),
    db: Session = Depends(get_db),
):
    if not _telegram_login_is_configured():
        raise HTTPException(status_code=503, detail="Telegram Login не настроен через @BotFather.")
    if len(settings.auth_secret_key) < 32:
        raise HTTPException(status_code=503, detail="AUTH_SECRET_KEY не настроен корректно.")

    flow = "link" if link else purpose
    if flow not in {"login", "link", "recovery"}:
        raise HTTPException(status_code=422, detail="Неизвестный сценарий Telegram авторизации.")
    link_account_id = None
    if flow == "link":
        principal = verify_telegram_user(init_data=init_data, authorization=authorization, db=db)
        link_account_id = principal["id"]
        if db.get(NexusCredential, link_account_id) is None:
            raise HTTPException(status_code=403, detail="Сначала заверши создание NEXUS ID, затем привязывай Telegram.")
        _check_user_is_not_blocked(db, link_account_id)
    elif flow == "recovery":
        if not username:
            raise HTTPException(status_code=422, detail="Укажи никнейм NEXUS ID.")
        credential = db.query(NexusCredential).filter(
            NexusCredential.nickname_normalized == _normalise_nickname(username)
        ).first()
        if credential is None:
            raise HTTPException(status_code=404, detail="NEXUS ID не найден или Telegram не привязан.")
        linked = db.query(AuthIdentity).filter(
            AuthIdentity.account_id == credential.account_id, AuthIdentity.provider == "telegram"
        ).first()
        if linked is None:
            raise HTTPException(status_code=403, detail="Telegram не привязан к этому NEXUS ID.")
        link_account_id = credential.account_id

    state = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(48)
    nonce = secrets.token_urlsafe(24)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest()).rstrip(b"=").decode("ascii")
    db.add(OAuthLoginState(
        state=state,
        provider="telegram",
        code_verifier=f"{verifier}|{flow}",
        nonce=nonce,
        account_id=link_account_id,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
    ))
    db.commit()
    params = {
        "client_id": settings.telegram_login_client_id,
        "redirect_uri": settings.telegram_login_redirect_uri,
        "response_type": "code",
        "scope": "openid profile",
        "state": state,
        "nonce": nonce,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
    }
    return {"authorization_url": "https://oauth.telegram.org/auth?" + urlencode(params)}


@router.get("/telegram/callback")
def telegram_login_callback(
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    db: Session = Depends(get_db),
):
    if error:
        return _frontend_redirect(auth_error="Вход через Telegram был отменён или отклонён.")
    if not code or not state:
        return _frontend_redirect(auth_error="Telegram не вернул код авторизации.")

    state_row = db.get(OAuthLoginState, state)
    if state_row is None or state_row.provider != "telegram":
        return _frontend_redirect(auth_error="Ссылка входа устарела. Попробуй ещё раз.")
    now = datetime.now(timezone.utc)
    expires_at = state_row.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= now:
        db.delete(state_row)
        db.commit()
        return _frontend_redirect(auth_error="Время входа истекло. Попробуй ещё раз.")

    verifier_and_flow = state_row.code_verifier.split("|", 1)
    verifier = verifier_and_flow[0]
    flow = verifier_and_flow[1] if len(verifier_and_flow) == 2 else "login"
    expected_nonce = state_row.nonce
    target_account_id = state_row.account_id
    db.delete(state_row)  # one-use state, including failed exchanges
    db.commit()

    try:
        token_response = httpx.post(
            "https://oauth.telegram.org/token",
            data={
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": settings.telegram_login_redirect_uri,
                "client_id": settings.telegram_login_client_id,
                "code_verifier": verifier,
            },
            auth=(settings.telegram_login_client_id, settings.telegram_login_client_secret),
            timeout=15.0,
        )
        token_response.raise_for_status()
        token_data = token_response.json()
        id_token_value = token_data["id_token"]
        jwks = jwt.PyJWKClient("https://oauth.telegram.org/.well-known/jwks.json")
        signing_key = jwks.get_signing_key_from_jwt(id_token_value).key
        claims = jwt.decode(
            id_token_value,
            signing_key,
            algorithms=["RS256"],
            audience=settings.telegram_login_client_id,
            issuer="https://oauth.telegram.org",
            options={"require": ["exp", "iss", "aud", "sub"]},
        )
    except Exception:
        return _frontend_redirect(auth_error="Не удалось проверить ответ Telegram. Попробуй снова.")

    if claims.get("nonce") != expected_nonce:
        return _frontend_redirect(auth_error="Проверка Telegram nonce не пройдена.")
    try:
        telegram_id = int(claims["id"])
    except (KeyError, ValueError, TypeError):
        return _frontend_redirect(auth_error="Telegram не вернул профиль пользователя. Разреши scope profile.")

    subject = str(claims["sub"])
    identity_by_subject = db.query(AuthIdentity).filter(
        AuthIdentity.provider == "telegram", AuthIdentity.provider_subject == subject
    ).first()
    identity_by_telegram = db.query(AuthIdentity).filter(
        AuthIdentity.provider == "telegram", AuthIdentity.telegram_user_id == telegram_id
    ).first()
    if identity_by_subject and identity_by_telegram and identity_by_subject.account_id != identity_by_telegram.account_id:
        return _frontend_redirect(auth_error="Этот Telegram ID связан с конфликтующими профилями NEXUS.")

    # If the same Telegram account first entered through Mini App initData, reconcile
    # its provisional identity with the OpenID subject only after Telegram verifies id.
    if identity_by_telegram and identity_by_telegram.provider_subject != subject:
        subject_owner = db.query(AuthIdentity).filter(
            AuthIdentity.provider == "telegram", AuthIdentity.provider_subject == subject
        ).first()
        if subject_owner and subject_owner.account_id != identity_by_telegram.account_id:
            return _frontend_redirect(auth_error="Этот Telegram уже привязан к другому профилю NEXUS.")
        identity_by_telegram.provider_subject = subject

    identity = identity_by_subject or identity_by_telegram
    if flow in {"link", "recovery"}:
        if target_account_id is None:
            return _frontend_redirect(auth_error="Не найден целевой профиль NEXUS.")
        target_account = db.get(MarketplaceUser, target_account_id)
        if target_account is None:
            return _frontend_redirect(auth_error="Целевой профиль NEXUS не найден.")
        legacy_same_account = target_account_id == telegram_id
        if identity and identity.account_id != target_account_id:
            return _frontend_redirect(auth_error="Этот Telegram уже привязан к другому профилю NEXUS.")
        if flow == "recovery" and identity is None and not legacy_same_account:
            return _frontend_redirect(auth_error="Этот Telegram не привязан к указанному NEXUS ID.")
        if identity is None:
            identity = AuthIdentity(
                provider="telegram", provider_subject=subject,
                account_id=target_account_id, telegram_user_id=telegram_id,
                display_name=(claims.get("name") or "")[:160],
            )
            db.add(identity)
        else:
            identity.telegram_user_id = telegram_id
            identity.display_name = (claims.get("name") or "")[:160]
        account = target_account
    else:
        if identity:
            account = db.get(MarketplaceUser, identity.account_id)
            if account is None:
                return _frontend_redirect(auth_error="Аккаунт NEXUS не найден.")
            identity.telegram_user_id = telegram_id
            identity.display_name = (claims.get("name") or "")[:160]
        else:
            account = db.get(MarketplaceUser, telegram_id)
            if account is None:
                account = MarketplaceUser(
                    telegram_id=telegram_id,
                    username=None,
                    first_name=(claims.get("given_name") or claims.get("name") or "Telegram User")[:128],
                    last_name=(claims.get("family_name") or "")[:128] or None,
                )
                db.add(account)
                db.flush()
            identity = AuthIdentity(
                provider="telegram", provider_subject=subject,
                account_id=account.telegram_id, telegram_user_id=telegram_id,
                display_name=(claims.get("name") or "")[:160],
            )
            db.add(identity)

    try:
        _check_user_is_not_blocked(db, account.telegram_id)
        db.commit()
    except HTTPException as exc:
        db.rollback()
        return _frontend_redirect(auth_error=str(exc.detail))
    except Exception:
        db.rollback()
        return _frontend_redirect(auth_error="Не удалось сохранить Telegram аккаунт.")

    if flow == "recovery":
        return _frontend_redirect(reset_token=_issue_flow_token(account.telegram_id, "nexus_password_reset", "telegram", ttl_minutes=10))

    credential = db.get(NexusCredential, account.telegram_id)
    if credential is None:
        return _frontend_redirect(setup_token=_issue_flow_token(account.telegram_id, "nexus_registration", "telegram"), setup_provider="telegram")
    session_token = _session_for_account(db, account, "telegram", {"username": credential.nickname})
    return _frontend_redirect(auth_token=session_token)


@router.get("/me")
def auth_me(user: dict = Depends(verify_telegram_user), db: Session = Depends(get_db)):
    account = db.get(MarketplaceUser, user["id"])
    if account is None:
        # A Telegram Mini App identity may be valid before its MarketplaceUser row
        # is created by the legacy /api/me handler. Do not silently invent a login.
        raise HTTPException(status_code=404, detail="Профиль NEXUS не найден. Обнови страницу.")

    if user.get("telegram_id"):
        miniapp_or_legacy = db.query(AuthIdentity).filter(
            AuthIdentity.provider == "telegram",
            AuthIdentity.telegram_user_id == user["telegram_id"],
        ).first()
        if miniapp_or_legacy is None:
            db.add(AuthIdentity(
                provider="telegram",
                provider_subject=f"telegram-miniapp:{user['telegram_id']}",
                account_id=account.telegram_id,
                telegram_user_id=user["telegram_id"],
                display_name=account.first_name[:160],
            ))
            try:
                db.commit()
            except IntegrityError:
                db.rollback()

    credential = db.get(NexusCredential, account.telegram_id)
    identity_rows = db.query(AuthIdentity).filter(AuthIdentity.account_id == user["id"]).all()
    response = {
        "account_id": user["id"],
        "username": credential.nickname if credential else None,
        "public_nickname": account.public_nickname or None,
        "public_nickname_required": bool(credential is not None and not account.public_nickname),
        "has_password": credential is not None,
        "email_2fa_enabled": bool(credential.email_2fa_enabled) if credential else False,
        "registration_complete": credential is not None,
        "auth_provider": user.get("auth_provider", "telegram"),
        "identities": [
            {"provider": row.provider, "email": row.email, "email_verified": row.email_verified}
            for row in identity_rows
        ],
    }
    if credential is None:
        provider = user.get("auth_provider", "telegram")
        response["registration_required"] = True
        response["registration_token"] = _issue_flow_token(account.telegram_id, "nexus_registration", provider)
    return response
