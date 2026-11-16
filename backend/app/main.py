from datetime import datetime, timezone, timedelta
from collections import defaultdict, deque
from threading import Lock
from pathlib import Path
from urllib.parse import urlparse
import base64
import binascii
import time
import re
import uuid
import json
import hmac
import hashlib
import urllib.request
import urllib.error
from email.utils import parsedate_to_datetime

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.responses import JSONResponse
from sqlalchemy import func, inspect, text, or_, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload
from pydantic import BaseModel, ConfigDict, Field, field_validator

from .auth import require_admin, require_owner, verify_telegram_user
from .db import Base, engine, get_db
from .config import settings
from .brand_guard import validate_public_nickname
from .models import (AccountRole, MarketplaceProduct, MarketplaceUser, Product, SellerProfile, SafeDeal, SafeDealMessage, ProductConversation, ProductChatMessage,
                     UserModeration, NexusCredential,
                     MarketplaceReview, WishlistItem, UserNotification, AdminAuditLog, MarketplaceDeliveryItem,
                     AccountFundsControl, ExperienceProfile, ExperienceTransaction,
                     ShopSubscription, PlatformPromoCode, PlatformCommissionSettings, PlatformCommission, SteamTopupOrder,
                     ParticipantLevelBadge, UserReward)
from .auth_routes import router as auth_router
from .steam_provider import SteamSupplier
from .schemas import (
    CurrentUserOut,
    MarketplaceProductCreate,
    MarketplaceProductOut,
    MarketplaceProductReview,
    MarketplaceProductUpdate,
    ProductCreate,
    ProductOut,
    ProductUpdate,
    SellerApply,
    SellerProfileOut,
    SellerStatusChange,
    SellerProfileAdminUpdate,
)

class PublicNicknameCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    public_nickname: str = Field(min_length=3, max_length=20, pattern=r"^[A-Za-z0-9_-]{3,20}$")

    @field_validator("public_nickname")
    @classmethod
    def validate_public_nickname_field(cls, value: str) -> str:
        return validate_public_nickname(value)


class PublicProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    bio: str = Field(default="", max_length=500)

    @field_validator("bio")
    @classmethod
    def clean_bio(cls, value: str) -> str:
        cleaned = value.replace("\r\n", "\n").strip()
        if any(ord(char) < 32 and char not in "\n\t" for char in cleaned):
            raise ValueError("Описание профиля содержит недопустимые управляющие символы.")
        return cleaned


class CurrencyTopupOrderRequest(BaseModel):
    amount_minor: int = Field(gt=0, le=1000000000)


Base.metadata.create_all(bind=engine)

# Small additive migration for databases created by earlier NEXUS builds.
with engine.begin() as connection:
    credential_columns = {column["name"] for column in inspect(engine).get_columns("nexus_credentials")}
    if inspect(engine).has_table("product_conversations"):
        conversation_columns = {column["name"] for column in inspect(engine).get_columns("product_conversations")}
        conversation_additions = {
            "buyer_last_read_at": "TIMESTAMP WITH TIME ZONE",
            "seller_last_read_at": "TIMESTAMP WITH TIME ZONE",
            "buyer_last_read_message_id": "INTEGER",
            "seller_last_read_message_id": "INTEGER",
        }
        for column_name, column_sql in conversation_additions.items():
            if column_name not in conversation_columns:
                connection.execute(text(f"ALTER TABLE product_conversations ADD COLUMN {column_name} {column_sql}"))
    if inspect(engine).has_table("experience_profiles"):
        experience_columns = {column["name"] for column in inspect(engine).get_columns("experience_profiles")}
        if "pinned_level" not in experience_columns:
            connection.execute(text("ALTER TABLE experience_profiles ADD COLUMN pinned_level INTEGER"))
    if "email_2fa_enabled" not in credential_columns:
        connection.execute(text("ALTER TABLE nexus_credentials ADD COLUMN email_2fa_enabled BOOLEAN NOT NULL DEFAULT FALSE"))
    # Additive migration for pre-sale chat complaint workflow.
    if inspect(engine).has_table("product_conversations"):
        chat_columns = {column["name"] for column in inspect(engine).get_columns("product_conversations")}
        additions = {
            "report_status": "VARCHAR(20) NOT NULL DEFAULT 'none'",
            "report_reason": "VARCHAR(1000)",
            "reported_by": "BIGINT",
            "reported_at": "TIMESTAMP WITH TIME ZONE",
            "report_closed_at": "TIMESTAMP WITH TIME ZONE",
        }
        for column_name, column_sql in additions.items():
            if column_name not in chat_columns:
                connection.execute(text(f"ALTER TABLE product_conversations ADD COLUMN {column_name} {column_sql}"))
    # Optional seller-authored marketplace listing information. Existing listings
    # remain valid and are migrated with empty values, so no buyer sees blank sections.
    if inspect(engine).has_table("marketplace_products"):
        product_columns = {column["name"] for column in inspect(engine).get_columns("marketplace_products")}
        listing_additions = {
            "purchase_conditions": "TEXT NOT NULL DEFAULT ''",
            "delivery_method_details": "TEXT NOT NULL DEFAULT ''",
            "fulfillment_time": "TEXT NOT NULL DEFAULT ''",
            "seller_guarantees": "TEXT NOT NULL DEFAULT ''",
            "return_policy": "TEXT NOT NULL DEFAULT ''",
            "additional_instructions": "TEXT NOT NULL DEFAULT ''",
            # Existing listings conservatively migrate with one available manual unit.
            "stock_quantity": "INTEGER NOT NULL DEFAULT 1",
        }
        for column_name, column_sql in listing_additions.items():
            if column_name not in product_columns:
                connection.execute(text(f"ALTER TABLE marketplace_products ADD COLUMN {column_name} {column_sql}"))
    # Add NEXUS Official inventory without rebuilding or resetting existing products.
    if inspect(engine).has_table("products"):
        official_product_columns = {column["name"] for column in inspect(engine).get_columns("products")}
        if "stock_quantity" not in official_product_columns:
            connection.execute(text("ALTER TABLE products ADD COLUMN stock_quantity INTEGER NOT NULL DEFAULT 1"))

    if inspect(engine).has_table("marketplace_products"):
        product_columns = {column["name"] for column in inspect(engine).get_columns("marketplace_products")}
        if "view_count" not in product_columns:
            connection.execute(text("ALTER TABLE marketplace_products ADD COLUMN view_count INTEGER NOT NULL DEFAULT 0"))
        currency_additions = {
            "listing_mode": "VARCHAR(24) NOT NULL DEFAULT 'fixed'",
            "currency_code": "VARCHAR(3) NOT NULL DEFAULT ''",
            "currency_stock_minor": "INTEGER NOT NULL DEFAULT 0",
            "currency_unit_price_minor": "INTEGER NOT NULL DEFAULT 0",
            "currency_min_order_minor": "INTEGER NOT NULL DEFAULT 0",
            "currency_rate_micros": "INTEGER NOT NULL DEFAULT 0",
            "currency_markup_bps": "INTEGER NOT NULL DEFAULT 0",
            "currency_rate_updated_at": "TIMESTAMP WITH TIME ZONE",
        }
        for column_name, column_sql in currency_additions.items():
            if column_name not in product_columns:
                connection.execute(text(f"ALTER TABLE marketplace_products ADD COLUMN {column_name} {column_sql}"))
    if inspect(engine).has_table("safe_deals"):
        deal_columns = {column["name"] for column in inspect(engine).get_columns("safe_deals")}
        if "currency_amount_minor" not in deal_columns:
            connection.execute(text("ALTER TABLE safe_deals ADD COLUMN currency_amount_minor INTEGER NOT NULL DEFAULT 0"))
    # Typed listing metadata is additive; existing products receive safe defaults.
    for table_name in ("marketplace_products", "products"):
        if inspect(engine).has_table(table_name):
            existing_columns = {column["name"] for column in inspect(engine).get_columns(table_name)}
            if "product_type" not in existing_columns:
                connection.execute(text(f"ALTER TABLE {table_name} ADD COLUMN product_type VARCHAR(32) NOT NULL DEFAULT 'digital_key'"))
            if "product_details" not in existing_columns:
                connection.execute(text(f"ALTER TABLE {table_name} ADD COLUMN product_details TEXT NOT NULL DEFAULT '{{}}'"))
    if inspect(engine).has_table("marketplace_users"):
        user_columns = {column["name"] for column in inspect(engine).get_columns("marketplace_users")}
        user_additions = {
            "avatar_url": "VARCHAR(500) NOT NULL DEFAULT ''",
            "public_nickname": "VARCHAR(20)",
            "public_nickname_normalized": "VARCHAR(20)",
            "bio": "TEXT NOT NULL DEFAULT ''",
        }
        for column_name, column_sql in user_additions.items():
            if column_name not in user_columns:
                connection.execute(text(f"ALTER TABLE marketplace_users ADD COLUMN {column_name} {column_sql}"))
        connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_marketplace_users_public_nickname_normalized ON marketplace_users(public_nickname_normalized)"))
    if inspect(engine).has_table("seller_profiles"):
        seller_columns = {column["name"] for column in inspect(engine).get_columns("seller_profiles")}
        if "shop_image_url" not in seller_columns:
            connection.execute(text("ALTER TABLE seller_profiles ADD COLUMN shop_image_url VARCHAR(500) NOT NULL DEFAULT ''"))
    if inspect(engine).has_table("products"):
        nexus_product_columns = {column["name"] for column in inspect(engine).get_columns("products")}
        nexus_product_additions = {
            "purchase_conditions": "TEXT NOT NULL DEFAULT ''",
            "delivery_method_details": "TEXT NOT NULL DEFAULT ''",
            "fulfillment_time": "TEXT NOT NULL DEFAULT ''",
            "seller_guarantees": "TEXT NOT NULL DEFAULT ''",
            "return_policy": "TEXT NOT NULL DEFAULT ''",
            "additional_instructions": "TEXT NOT NULL DEFAULT ''",
        }
        for column_name, column_sql in nexus_product_additions.items():
            if column_name not in nexus_product_columns:
                connection.execute(text(f"ALTER TABLE products ADD COLUMN {column_name} {column_sql}"))

    if inspect(engine).has_table("steam_topup_orders"):
        steam_columns = {column["name"] for column in inspect(engine).get_columns("steam_topup_orders")}
        if "payment_reference" not in steam_columns:
            connection.execute(text("ALTER TABLE steam_topup_orders ADD COLUMN payment_reference VARCHAR(160)"))
        if "paid_at" not in steam_columns:
            connection.execute(text("ALTER TABLE steam_topup_orders ADD COLUMN paid_at TIMESTAMP WITH TIME ZONE"))
        if "supplier_quote_id" not in steam_columns:
            connection.execute(text("ALTER TABLE steam_topup_orders ADD COLUMN supplier_quote_id VARCHAR(160)"))
        if "commission_rate_bps" not in steam_columns:
            connection.execute(text("ALTER TABLE steam_topup_orders ADD COLUMN commission_rate_bps INTEGER NOT NULL DEFAULT 500"))
        if "promo_code_id" not in steam_columns:
            connection.execute(text("ALTER TABLE steam_topup_orders ADD COLUMN promo_code_id INTEGER"))
        if "promo_discount_minor" not in steam_columns:
            connection.execute(text("ALTER TABLE steam_topup_orders ADD COLUMN promo_discount_minor INTEGER NOT NULL DEFAULT 0"))
        # Enforce payment-reference uniqueness also on installations where the
        # Steam orders table was created by an earlier v11.1 preview.
        connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_steam_payment_reference ON steam_topup_orders(payment_reference)"))

    # Persistent public profile for the first-party NEXUS Official store.
    connection.execute(text("""
        CREATE TABLE IF NOT EXISTS nexus_official_store (
            id INTEGER PRIMARY KEY,
            shop_name VARCHAR(80) NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            shop_image_url VARCHAR(500) NOT NULL DEFAULT '',
            updated_at TIMESTAMP
        )
    """))
    connection.execute(text("""
        INSERT INTO nexus_official_store (id, shop_name, description, shop_image_url)
        VALUES (1, 'NEXUS Store', '', '')
        ON CONFLICT (id) DO NOTHING
    """))

class ReviewCreate(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=1200)

    @field_validator("comment")
    @classmethod
    def validate_comment(cls, value: str) -> str:
        return value.strip()


class ImageDataUpload(BaseModel):
    data_url: str = Field(min_length=40, max_length=7_100_000)


class NexusOfficialStoreUpdate(BaseModel):
    shop_name: str = Field(min_length=2, max_length=80)
    description: str = Field(default="", max_length=2000)

    @field_validator("shop_name")
    @classmethod
    def clean_shop_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Название NEXUS Official должно содержать минимум 2 символа.")
        return cleaned

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: str) -> str:
        return value.strip()


class SellerProfileUpdate(BaseModel):
    description: str = Field(default="", max_length=2000)


class FavoriteCreate(BaseModel):
    source: str = Field(pattern="^(store|marketplace)$")
    product_id: int = Field(gt=0)


class PromoQuoteItem(BaseModel):
    source: str = Field(pattern="^(marketplace|store)$")
    product_id: int = Field(gt=0)
    quantity: int = Field(ge=1, le=25)


class PromoQuoteRequest(BaseModel):
    code: str = Field(min_length=3, max_length=24)
    items: list[PromoQuoteItem] = Field(min_length=1, max_length=50)

    @field_validator("code")
    @classmethod
    def normalize_code(cls, value: str) -> str:
        return value.strip().upper()


class ModeratorGrantRequest(BaseModel):
    # Account IDs are strings to preserve 64-bit precision in browser JavaScript.
    account_id: str = Field(pattern=r"^[0-9]{1,19}$")


def _notify(db: Session, account_id: int, kind: str, title: str, body: str = "", reference_type: str | None = None, reference_id: int | None = None):
    db.add(UserNotification(account_id=account_id, kind=kind[:32], title=title[:120], body=body[:500],
                            reference_type=reference_type, reference_id=reference_id))


def _notify_shop_followers(db: Session, seller_id: int, title: str, body: str, kind: str = "shop"):
    subscriptions = db.query(ShopSubscription).filter_by(seller_id=seller_id).all()
    for subscription in subscriptions:
        _notify(db, subscription.subscriber_id, kind, title, body, "seller", seller_id)


def _audit(db: Session, admin_id: int, action: str, target_type: str, target_id: object, details: str = ""):
    db.add(AdminAuditLog(admin_telegram_id=admin_id, action=action[:64], target_type=target_type[:40],
                         target_id=str(target_id)[:120], details=details[:1000]))


class UserModerationRequest(BaseModel):
    action: str = Field(pattern="^(ban|temporary_block|unban)$")
    duration_minutes: int | None = Field(default=None, ge=1, le=525600)
    reason: str = Field(default="", max_length=500)


class ProductChatMessageCreate(BaseModel):
    body: str = Field(min_length=1, max_length=4000)

    @field_validator("body")
    @classmethod
    def validate_body(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Сообщение не может быть пустым.")
        return cleaned


class ProductChatReportCreate(BaseModel):
    reason: str = Field(min_length=3, max_length=1000)

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("Укажи причину жалобы (не менее 3 символов).")
        return cleaned


class ProductChatReportResolve(BaseModel):
    resolution: str = Field(min_length=3, max_length=1000)

    @field_validator("resolution")
    @classmethod
    def validate_resolution(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("Укажи результат рассмотрения.")
        return cleaned


class FundsControlRequest(BaseModel):
    action: str = Field(pattern="^(freeze|unfreeze)$")
    reason: str = Field(default="", max_length=500)


def require_onboarding_user(
    telegram_user: dict = Depends(verify_telegram_user),
    db: Session = Depends(get_db),
) -> dict:
    """Verified Google/Telegram identity may access only profile setup until NEXUS ID exists."""
    restriction = db.get(UserModeration, telegram_user["id"])
    if restriction:
        now = datetime.now(timezone.utc)
        blocked_until = restriction.blocked_until
        if blocked_until and blocked_until.tzinfo is None:
            blocked_until = blocked_until.replace(tzinfo=timezone.utc)
        if restriction.is_banned:
            raise HTTPException(status_code=403, detail="Аккаунт заблокирован администрацией.")
        if blocked_until and blocked_until > now:
            raise HTTPException(status_code=403, detail=f"Аккаунт временно ограничен до {blocked_until.isoformat()}.")
    return telegram_user


def require_active_user(
    telegram_user: dict = Depends(require_onboarding_user),
    db: Session = Depends(get_db),
) -> dict:
    if db.get(NexusCredential, telegram_user["id"]) is None:
        raise HTTPException(status_code=403, detail="Сначала заверши создание NEXUS ID: подтверди Google или Telegram, затем выбери никнейм и пароль.")
    profile = db.get(MarketplaceUser, telegram_user["id"])
    if profile is None or not profile.public_nickname:
        raise HTTPException(status_code=403, detail="Сначала создай обязательный публичный ник в профиле NEXUSPLAY.")
    return telegram_user

app = FastAPI(title="NEXUS API", version="0.5.0")

UPLOAD_DIR = Path(__file__).resolve().parents[1] / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    # NEXUS uses Bearer and Telegram headers, not cross-site cookies.
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "X-Telegram-Init-Data"],
    max_age=600,
)

# Lightweight per-process request throttling. Authentication endpoints already
# have persistent per-account/IP checks; this is an additional coarse API shield.
# For multiple workers/instances, move this bucket to Redis or an edge WAF.
_RATE_BUCKETS: dict[str, deque[float]] = defaultdict(deque)
_RATE_LOCK = Lock()
_RATE_WINDOW_SECONDS = 60
_RATE_LIMITS = {"auth": 30, "write": 90, "read": 300}
_MAX_JSON_BODY_BYTES = 1_048_576
_MAX_IMAGE_JSON_BODY_BYTES = 8_000_000


@app.middleware("http")
async def nexus_security_middleware(request: Request, call_next):
    path = request.url.path
    method = request.method.upper()

    # Image uploads use JSON data URLs and have a separate, bounded body limit.
    image_upload_path = (
        path in {"/api/me/avatar", "/api/seller/shop-image"}
        or bool(re.fullmatch(r"/api/(?:seller|admin)/products/\d+/image", path))
        or bool(re.fullmatch(r"/api/admin/marketplace/products/\d+/image", path))
        or bool(re.fullmatch(r"/api/admin/sellers/\d+/image", path))
    )
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            max_body = _MAX_IMAGE_JSON_BODY_BYTES if image_upload_path else _MAX_JSON_BODY_BYTES
            if int(content_length) > max_body:
                return JSONResponse(status_code=413, content={"detail": "Размер изображения слишком большой. Максимум 5 МБ." if image_upload_path else "Request body is too large."})
        except ValueError:
            return JSONResponse(status_code=400, content={"detail": "Invalid Content-Length header."})

    if path.startswith("/api/") and path != "/api/health":
        client_ip = request.client.host if request.client else "unknown"
        if path.startswith("/api/auth/"):
            group = "auth"
        elif method in {"POST", "PUT", "PATCH", "DELETE"}:
            group = "write"
        else:
            group = "read"
        key = f"{client_ip}:{group}"
        now = time.monotonic()
        with _RATE_LOCK:
            bucket = _RATE_BUCKETS[key]
            while bucket and now - bucket[0] >= _RATE_WINDOW_SECONDS:
                bucket.popleft()
            limit = _RATE_LIMITS[group]
            if len(bucket) >= limit:
                return JSONResponse(
                    status_code=429,
                    headers={"Retry-After": str(_RATE_WINDOW_SECONDS)},
                    content={"detail": "Слишком много запросов. Попробуй через минуту."},
                )
            bucket.append(now)
            # Bound memory use if many distinct client addresses hit the API.
            if len(_RATE_BUCKETS) > 10000:
                stale_before = now - _RATE_WINDOW_SECONDS
                stale_keys = [k for k, q in _RATE_BUCKETS.items() if not q or q[-1] < stale_before]
                for stale_key in stale_keys[:5000]:
                    _RATE_BUCKETS.pop(stale_key, None)

    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    if path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    if request.url.scheme == "https":
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    return response




class CommissionSettingsUpdate(BaseModel):
    deal_percent: float = Field(ge=0, le=100)
    steam_percent: float = Field(ge=0, le=100)


@app.get("/api/admin/commissions", dependencies=[Depends(require_owner)])
def admin_commission_dashboard(db: Session = Depends(get_db)):
    rates = _commission_settings(db)
    rows = db.query(PlatformCommission).order_by(PlatformCommission.id.desc()).limit(500).all()
    totals = {}
    for row in db.query(PlatformCommission.currency, func.sum(PlatformCommission.commission_minor)).filter(
        PlatformCommission.status == "accrued").group_by(PlatformCommission.currency).all():
        totals[row[0]] = int(row[1] or 0)
    steam_orders = db.query(SteamTopupOrder).order_by(SteamTopupOrder.id.desc()).limit(100).all()
    promo_ids = {o.promo_code_id for o in steam_orders if o.promo_code_id is not None}
    promo_lookup = {p.id: p.code for p in db.query(PlatformPromoCode).filter(PlatformPromoCode.id.in_(promo_ids)).all()} if promo_ids else {}
    return {"deal_percent": rates.deal_rate_bps / 100,
            "steam_percent": rates.steam_rate_bps / 100,
            "totals_minor": totals,
            "entries": [{"id": r.id, "source_type": r.source_type, "source_id": r.source_id,
                "gross_minor": r.gross_minor, "commission_minor": r.commission_minor,
                "currency": r.currency, "rate_percent": r.rate_bps / 100,
                "status": r.status, "created_at": r.created_at} for r in rows],
            "steam_orders": [{"id": o.id, "steam_login": o.steam_login, "region": o.region,
                "amount_minor": o.amount_minor, "supplier_cost_minor": o.supplier_cost_minor,
                "platform_commission_minor": o.platform_commission_minor,
                "promo_discount_minor": getattr(o, "promo_discount_minor", 0) or 0,
                "promo_code": promo_lookup.get(o.promo_code_id),
                "total_minor": o.total_minor, "currency": o.currency,
                "status": o.status, "provider_order_id": o.provider_order_id,
                "created_at": o.created_at} for o in steam_orders]}


@app.put("/api/admin/commissions", dependencies=[Depends(require_owner)])
def update_commission_settings(payload: CommissionSettingsUpdate, db: Session = Depends(get_db)):
    rates = _commission_settings(db)
    rates.deal_rate_bps = round(payload.deal_percent * 100)
    rates.steam_rate_bps = round(payload.steam_percent * 100)
    db.commit()
    return {"deal_percent": rates.deal_rate_bps / 100, "steam_percent": rates.steam_rate_bps / 100}


class SteamTopupQuoteRequest(BaseModel):
    steam_login: str = Field(min_length=2, max_length=64, pattern=r"^[A-Za-z0-9_.-]+$")
    region: str = Field(min_length=2, max_length=32)
    amount_minor: int = Field(gt=0, le=100000000)
    promo_code: str = Field(default="", max_length=24)

    @field_validator("promo_code")
    @classmethod
    def normalize_steam_promo_code(cls, value: str) -> str:
        return value.strip().upper()


def _get_active_platform_promo(db: Session, code: str) -> PlatformPromoCode | None:
    if not code:
        return None
    promo = db.query(PlatformPromoCode).filter_by(code=code, is_active=True).first()
    if promo is None:
        raise HTTPException(status_code=404, detail="Промокод NEXUSPLAY не найден или отключён.")
    now = datetime.now(timezone.utc)
    expiry = promo.expires_at
    if expiry and expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=timezone.utc)
    if expiry and expiry <= now:
        raise HTTPException(status_code=409, detail="Срок действия промокода истёк.")
    if promo.max_uses is not None and promo.uses_count >= promo.max_uses:
        raise HTTPException(status_code=409, detail="Лимит использований промокода исчерпан.")
    return promo


class SteamTopupOrderCreate(SteamTopupQuoteRequest):
    quote_id: str = Field(default="", max_length=160)
    quoted_total_minor: int | None = Field(default=None, ge=0)
    quoted_commission_minor: int | None = Field(default=None, ge=0)


@app.get("/api/steam/topups/catalog")
def steam_topup_catalog():
    supplier = SteamSupplier()
    return {"supplier_ready": supplier.configured, "supported_regions": supplier.regions,
            "currency": settings.steam_currency.upper(),
            "message": "Поставщик настроен." if supplier.configured else "Для расчёта и исполнения Steam-заказов требуется API-контракт поставщика."}


@app.post("/api/steam/topups/quote", dependencies=[Depends(require_active_user)])
def quote_steam_topup(payload: SteamTopupQuoteRequest, db: Session = Depends(get_db)):
    supplier = SteamSupplier()
    supplied = supplier.quote(login=payload.steam_login, region=payload.region,
                              amount_minor=payload.amount_minor, currency=settings.steam_currency)
    rates = _commission_settings(db)
    fee_before_discount = (supplied["supplier_cost_minor"] * rates.steam_rate_bps + 5000) // 10000
    promo = _get_active_platform_promo(db, payload.promo_code)
    promo_discount = (fee_before_discount * promo.discount_percent // 100) if promo else 0
    fee = fee_before_discount - promo_discount
    return {"amount_minor": payload.amount_minor, "supplier_cost_minor": supplied["supplier_cost_minor"],
            "commission_minor": fee, "commission_before_discount_minor": fee_before_discount,
            "promo_code": promo.code if promo else None, "promo_discount_minor": promo_discount,
            "total_minor": supplied["supplier_cost_minor"] + fee,
            "currency": supplied["currency"], "quote_id": supplied["supplier_quote_id"],
            "rate_percent": rates.steam_rate_bps / 100, "supplier_ready": True}


@app.post("/api/steam/topups/orders", status_code=201, dependencies=[Depends(require_active_user)])
def create_steam_topup_order(payload: SteamTopupOrderCreate, telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    supplier = SteamSupplier()
    supplied = supplier.quote(login=payload.steam_login, region=payload.region,
                              amount_minor=payload.amount_minor, currency=settings.steam_currency)
    if payload.quote_id and supplied["supplier_quote_id"] and payload.quote_id != supplied["supplier_quote_id"]:
        raise HTTPException(status_code=409, detail="Расчёт поставщика изменился. Обнови стоимость перед заказом.")
    rates = _commission_settings(db)
    fee_before_discount = (supplied["supplier_cost_minor"] * rates.steam_rate_bps + 5000) // 10000
    promo = _get_active_platform_promo(db, payload.promo_code)
    promo_discount = (fee_before_discount * promo.discount_percent // 100) if promo else 0
    fee = fee_before_discount - promo_discount
    recalculated_total = supplied["supplier_cost_minor"] + fee
    if payload.quoted_total_minor is not None and payload.quoted_total_minor != recalculated_total:
        raise HTTPException(status_code=409, detail="Цена изменилась после расчёта. Обнови расчёт перед созданием заказа.")
    if payload.quoted_commission_minor is not None and payload.quoted_commission_minor != fee:
        raise HTTPException(status_code=409, detail="Комиссия или промокод изменились. Обнови расчёт перед созданием заказа.")
    order = SteamTopupOrder(buyer_telegram_id=telegram_user["id"], steam_login=payload.steam_login,
        region=payload.region.upper(), amount_minor=payload.amount_minor,
        supplier_cost_minor=supplied["supplier_cost_minor"], platform_commission_minor=fee,
        commission_rate_bps=rates.steam_rate_bps, promo_code_id=promo.id if promo else None,
        promo_discount_minor=promo_discount, total_minor=supplied["supplier_cost_minor"] + fee, currency=supplied["currency"],
        status="awaiting_payment", supplier_quote_id=supplied["supplier_quote_id"] or None)
    db.add(order)
    db.commit()
    db.refresh(order)
    return {"id": order.id, "status": order.status, "amount_minor": order.amount_minor,
            "supplier_cost_minor": order.supplier_cost_minor, "commission_minor": order.platform_commission_minor,
            "total_minor": order.total_minor, "currency": order.currency,
            "payment_ready": False,
            "message": "Заказ рассчитан. Для автоматического списания средств и запуска оплаты нужно подключить платёжный провайдер."}


def _verify_steam_payment_signature(raw_body: bytes, signature: str, secret_override: str | None = None) -> bool:
    secret = (secret_override if secret_override is not None else settings.steam_payment_webhook_secret).strip()
    if not secret or not signature:
        return False
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature.strip())


@app.post("/api/webhooks/steam-payment")
async def steam_payment_webhook(request: Request, db: Session = Depends(get_db)):
    raw = await request.body()
    if not _verify_steam_payment_signature(raw, request.headers.get("X-Nexus-Signature", "")):
        raise HTTPException(status_code=401, detail="Неверная подпись платёжного webhook.")
    try:
        data = json.loads(raw.decode("utf-8"))
        order_id = int(data["order_id"])
        payment_reference = str(data["payment_reference"]).strip()[:160]
        paid = str(data["status"]).lower() == "paid"
        paid_amount_minor = int(data["amount_minor"])
        paid_currency = str(data["currency"]).upper()
        if not payment_reference or paid_amount_minor <= 0 or len(paid_currency) != 3:
            raise ValueError("invalid payment fields")
    except (ValueError, KeyError, TypeError, json.JSONDecodeError):
        raise HTTPException(status_code=400, detail="Некорректное тело webhook.")
    order = db.query(SteamTopupOrder).filter_by(id=order_id).with_for_update().first()
    if order is None:
        raise HTTPException(status_code=404, detail="Steam-заказ не найден.")
    if not paid:
        return {"ok": True, "ignored": True}
    if order.status in ("processing", "completed") and order.provider_order_id:
        return {"ok": True, "duplicate": True, "status": order.status}
    if order.status not in ("awaiting_payment", "supplier_error"):
        raise HTTPException(status_code=409, detail="Этот заказ уже нельзя оплачивать.")
    if order.payment_reference and order.payment_reference != payment_reference:
        raise HTTPException(status_code=409, detail="Для заказа уже зарегистрирован другой платёж.")
    if paid_amount_minor != order.total_minor or paid_currency != order.currency:
        raise HTTPException(status_code=409, detail="Сумма или валюта платежа не совпадает с суммой Steam-заказа.")
    if db.query(SteamTopupOrder.id).filter(SteamTopupOrder.payment_reference == payment_reference, SteamTopupOrder.id != order.id).first():
        raise HTTPException(status_code=409, detail="Этот платёж уже связан с другим заказом.")
    order.payment_reference = payment_reference
    order.paid_at = datetime.now(timezone.utc)
    try:
        submitted = SteamSupplier().create_order(order_id=order.id, login=order.steam_login,
            region=order.region, amount_minor=order.amount_minor, currency=order.currency,
            quote_id=order.supplier_quote_id or "")
        if submitted["status"] in ("failed", "error", "rejected"):
            raise HTTPException(status_code=502, detail="Поставщик не принял оплаченный Steam-заказ.")
        order.provider_order_id = submitted["provider_order_id"]
        order.status = "completed" if submitted["status"] in ("completed", "success", "done") else "processing"
        _accrue_commission(db, "steam", str(order.id), order.supplier_cost_minor,
                           order.currency, order.commission_rate_bps, order.platform_commission_minor)
        db.commit()
    except Exception:
        db.rollback()
        order = db.query(SteamTopupOrder).filter_by(id=order_id).with_for_update().first()
        if order:
            order.payment_reference = payment_reference
            order.paid_at = datetime.now(timezone.utc)
            order.status = "supplier_error"
            db.commit()
        raise
    return {"ok": True, "status": order.status, "provider_order_id": order.provider_order_id}


@app.post("/api/webhooks/steam-supplier")
async def steam_supplier_webhook(request: Request, db: Session = Depends(get_db)):
    raw = await request.body()
    if not _verify_steam_payment_signature(raw, request.headers.get("X-Nexus-Signature", ""), settings.steam_supplier_webhook_secret):
        raise HTTPException(status_code=401, detail="Неверная подпись supplier webhook.")
    try:
        data = json.loads(raw.decode("utf-8"))
        order_id = int(data["client_order_id"])
        provider_order_id = str(data["provider_order_id"]).strip()
        if not provider_order_id:
            raise ValueError("empty provider order id")
        status = str(data["status"]).lower()
    except (ValueError, KeyError, TypeError, json.JSONDecodeError):
        raise HTTPException(status_code=400, detail="Некорректное тело webhook поставщика.")
    order = db.query(SteamTopupOrder).filter_by(id=order_id).with_for_update().first()
    if order is None:
        raise HTTPException(status_code=404, detail="Steam-заказ не найден.")
    allowed = {"processing", "completed", "failed", "refunded"}
    if status not in allowed:
        raise HTTPException(status_code=400, detail="Неизвестный статус заказа поставщика.")
    if not order.provider_order_id or order.provider_order_id != provider_order_id:
        raise HTTPException(status_code=409, detail="ID заказа поставщика не совпадает с сохранённым заказом.")
    if order.status == status:
        return {"ok": True, "duplicate": True, "status": order.status}
    if order.status == "completed" and status != "refunded":
        raise HTTPException(status_code=409, detail="Нельзя изменить завершённый заказ на более ранний статус.")
    if order.status == "refunded":
        raise HTTPException(status_code=409, detail="Возвращённый заказ является финальным.")
    if order.status == "failed" and status not in ("refunded",):
        raise HTTPException(status_code=409, detail="Для отменённого заказа допустим только статус возврата.")
    order.status = status
    if status in ("failed", "refunded"):
        ledger = db.query(PlatformCommission).filter_by(source_type="steam", source_id=str(order.id)).first()
        if ledger is not None:
            ledger.status = "reversed"
    db.commit()
    return {"ok": True, "status": order.status}


app.include_router(auth_router)


def _get_or_create_user(db: Session, telegram_user: dict) -> MarketplaceUser:
    user = db.get(MarketplaceUser, telegram_user["id"])
    if user is None:
        user = MarketplaceUser(
            telegram_id=telegram_user["id"],
            username=telegram_user.get("username"),
            first_name=telegram_user.get("first_name") or "",
            last_name=telegram_user.get("last_name"),
        )
        db.add(user)
    else:
        # Once a NEXUS ID nickname is chosen, Telegram profile refreshes must not overwrite it.
        credential = db.get(NexusCredential, user.telegram_id)
        if credential is None:
            user.username = telegram_user.get("username")
        if not user.first_name:
            user.first_name = telegram_user.get("first_name") or ""
        if not user.last_name:
            user.last_name = telegram_user.get("last_name")
    db.commit()
    db.refresh(user)
    return user


def _public_member_name(db: Session, account_id: int) -> str:
    """Return a user's public display name, with safe compatibility fallbacks."""
    user = db.get(MarketplaceUser, account_id)
    if user and user.public_nickname:
        return user.public_nickname
    credential = db.get(NexusCredential, account_id)
    if credential and credential.nickname:
        return credential.nickname
    if user and user.first_name:
        return user.first_name
    return "Пользователь NEXUS"


def _save_image_data_url(data_url: str, category: str, owner_id: int) -> str:
    """Validate and persist one raster image; never accept SVG or arbitrary file data."""
    match = re.fullmatch(r"data:(image/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)", data_url or "")
    if not match:
        raise HTTPException(status_code=422, detail="Загрузи изображение PNG, JPG или WEBP.")
    mime, encoded = match.groups()
    try:
        raw = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status_code=422, detail="Файл изображения повреждён.")
    if not raw or len(raw) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Размер изображения должен быть не более 5 МБ.")
    if mime == "image/png" and raw.startswith(b"\x89PNG\r\n\x1a\n"):
        ext = "png"
    elif mime == "image/jpeg" and raw.startswith(b"\xff\xd8\xff"):
        ext = "jpg"
    elif mime == "image/webp" and raw.startswith(b"RIFF") and raw[8:12] == b"WEBP":
        ext = "webp"
    else:
        raise HTTPException(status_code=422, detail="Формат содержимого не совпадает с типом изображения.")
    filename = f"{category}-{owner_id}-{uuid.uuid4().hex}.{ext}"
    target = UPLOAD_DIR / filename
    target.write_bytes(raw)
    return f"/uploads/{filename}"


def _remove_uploaded_image(image_url: str | None) -> None:
    if not image_url:
        return
    parsed = urlparse(image_url)
    if parsed.path.startswith("/uploads/"):
        filename = Path(parsed.path).name
        candidate = (UPLOAD_DIR / filename).resolve()
        if candidate.parent == UPLOAD_DIR.resolve() and candidate.is_file():
            try:
                candidate.unlink()
            except OSError:
                pass


def _marketplace_product_payload(product: MarketplaceProduct, db: Session | None = None) -> dict:
    rating = None
    review_count = 0
    if db is not None:
        # Public seller rating follows every published marketplace review. The
        # completed-deal condition is retained separately for verified-purchase badges.
        aggregate = db.query(func.avg(MarketplaceReview.rating), func.count(MarketplaceReview.id)).filter(
            MarketplaceReview.seller_telegram_id == product.seller.telegram_id
        ).first()
        if aggregate:
            rating = round(float(aggregate[0]), 2) if aggregate[0] is not None else None
            review_count = int(aggregate[1] or 0)
    return {
        "id": product.id,
        "seller_id": product.seller_id,
        "seller_shop_name": product.seller.shop_name,
        "seller_telegram_id": product.seller.telegram_id,
        "seller_description": product.seller.description,
        "seller_shop_image_url": product.seller.shop_image_url or "",
        "seller_rating": rating,
        "seller_review_count": review_count,
        "title": product.title,
        "category": product.category,
        "description": product.description,
        "purchase_conditions": product.purchase_conditions or "",
        "delivery_method_details": product.delivery_method_details or "",
        "fulfillment_time": product.fulfillment_time or "",
        "seller_guarantees": product.seller_guarantees or "",
        "return_policy": product.return_policy or "",
        "additional_instructions": product.additional_instructions or "",
        "product_type": getattr(product, "product_type", "digital_key") or "digital_key",
        "product_details": getattr(product, "product_details", "{}") or "{}",
        "price_minor": product.price_minor,
        "currency": product.currency,
        "view_count": int(getattr(product, "view_count", 0) or 0),
        "listing_mode": getattr(product, "listing_mode", "fixed") or "fixed",
        "currency_code": getattr(product, "currency_code", "") or "",
        "currency_stock_minor": int(getattr(product, "currency_stock_minor", 0) or 0),
        "currency_min_order_minor": int(getattr(product, "currency_min_order_minor", 0) or 0),
        "currency_rate_micros": int(getattr(product, "currency_rate_micros", 0) or 0),
        "currency_markup_bps": int(getattr(product, "currency_markup_bps", 0) or 0),
        "currency_rate_updated_at": getattr(product, "currency_rate_updated_at", None),
        "image_url": product.image_url,
        "delivery_type": product.delivery_type,
        "stock_quantity": (
            int(db.query(func.count(MarketplaceDeliveryItem.id)).filter_by(product_id=product.id, status="available").scalar() or 0)
            if db is not None and product.delivery_type == "automatic"
            else int(getattr(product, "stock_quantity", 1) or 0)
        ),
        "moderation_status": product.moderation_status,
        "active": product.active,
        "created_at": product.created_at,
        "updated_at": product.updated_at,
    }


def _require_approved_seller(db: Session, telegram_id: int) -> SellerProfile:
    seller = (
        db.query(SellerProfile)
        .filter(SellerProfile.telegram_id == telegram_id)
        .first()
    )
    if seller is None:
        raise HTTPException(status_code=404, detail="Сначала подайте заявку продавца.")
    if seller.status != "approved":
        raise HTTPException(
            status_code=403,
            detail="Кабинет продавца станет доступен после одобрения заявки.",
        )
    return seller



# Public Steam media resolver used by the NEXUSPLAY trailer carousel.
# Steam Store API metadata is fetched server-side to avoid browser CORS restrictions.
_STEAM_GAME_MEDIA_CACHE: dict[int, tuple[float, dict | None]] = {}
_STEAM_GAME_MEDIA_CACHE_LOCK = Lock()
_STEAM_GAME_MEDIA_CACHE_TTL = 6 * 60 * 60


def _normalise_steam_media_url(value: str | None, *, is_video: bool = False) -> str | None:
    if not isinstance(value, str) or not value.startswith(("https://", "http://")):
        return None
    parsed = urlparse(value)
    host = (parsed.netloc or "").lower()
    path = parsed.path or ""

    # Steam moved Store artwork to its shared Fastly CDN in 2026.
    # Keep legacy video CDN URLs intact; only upgrade the dedicated video host.
    if is_video:
        if host == "video.akamai.steamstatic.com":
            host = "video.fastly.steamstatic.com"
    elif host in {"shared.akamai.steamstatic.com", "shared.cloudflare.steamstatic.com", "shared.steamstatic.com"}:
        host = "shared.fastly.steamstatic.com"
    elif host in {"cdn.akamai.steamstatic.com", "cdn.cloudflare.steamstatic.com"} and path.startswith("/steam/apps/"):
        host = "shared.fastly.steamstatic.com"
        path = "/store_item_assets" + path

    query = ("?" + parsed.query) if parsed.query else ""
    return f"{parsed.scheme}://{host}{path}{query}"


def _fetch_steam_game_media(app_id: int) -> dict | None:
    now = time.time()
    with _STEAM_GAME_MEDIA_CACHE_LOCK:
        cached = _STEAM_GAME_MEDIA_CACHE.get(app_id)
        if cached and cached[0] > now:
            return cached[1]

    request_url = f"https://store.steampowered.com/api/appdetails?appids={app_id}&l=english"
    request = urllib.request.Request(
        request_url,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; NEXUSPLAY/1.0)",
            "Accept": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=8) as response:
            payload = json.loads(response.read(2_500_000).decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, ValueError, UnicodeDecodeError):
        with _STEAM_GAME_MEDIA_CACHE_LOCK:
            _STEAM_GAME_MEDIA_CACHE[app_id] = (now + 10 * 60, None)
        return None

    app_record = payload.get(str(app_id)) if isinstance(payload, dict) else None
    data = app_record.get("data") if isinstance(app_record, dict) and app_record.get("success") else None
    if not isinstance(data, dict):
        with _STEAM_GAME_MEDIA_CACHE_LOCK:
            _STEAM_GAME_MEDIA_CACHE[app_id] = (now + 30 * 60, None)
        return None

    header_image = _normalise_steam_media_url(data.get("header_image"))
    movies = data.get("movies") if isinstance(data.get("movies"), list) else []
    movie_candidates = [item for item in movies if isinstance(item, dict)]
    movie = next((item for item in movie_candidates if item.get("highlight")), None)
    if movie is None:
        movie = next((item for item in movie_candidates if isinstance(item.get("mp4"), dict) or isinstance(item.get("webm"), dict)), {})

    mp4 = movie.get("mp4") if isinstance(movie, dict) and isinstance(movie.get("mp4"), dict) else {}
    webm = movie.get("webm") if isinstance(movie, dict) and isinstance(movie.get("webm"), dict) else {}
    video_url = mp4.get("max") or mp4.get("480") or webm.get("max") or webm.get("480")
    video_type = "video/mp4" if (mp4.get("max") or mp4.get("480")) else ("video/webm" if video_url else None)
    thumbnail = _normalise_steam_media_url(movie.get("thumbnail") if isinstance(movie, dict) else None)
    result = {
        "app_id": app_id,
        "name": data.get("name"),
        "image": header_image,
        "background": _normalise_steam_media_url(data.get("background")),
        "video": _normalise_steam_media_url(video_url, is_video=True),
        "video_type": video_type,
        "poster": thumbnail or header_image,
    }
    with _STEAM_GAME_MEDIA_CACHE_LOCK:
        _STEAM_GAME_MEDIA_CACHE[app_id] = (now + _STEAM_GAME_MEDIA_CACHE_TTL, result)
    return result


@app.get("/api/games/media")
def public_game_media(app_ids: str = Query(..., min_length=1, max_length=500)):
    ids: list[int] = []
    for raw_id in app_ids.split(","):
        raw_id = raw_id.strip()
        if not raw_id:
            continue
        if not raw_id.isdigit():
            raise HTTPException(status_code=422, detail="app_ids must be a comma-separated list of Steam app IDs.")
        app_id = int(raw_id)
        if app_id <= 0:
            raise HTTPException(status_code=422, detail="Steam app IDs must be positive integers.")
        if app_id not in ids:
            ids.append(app_id)
    if not ids or len(ids) > 45:
        raise HTTPException(status_code=422, detail="Request between 1 and 45 Steam app IDs.")

    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=5) as executor:
        results = list(executor.map(_fetch_steam_game_media, ids))
    return {"items": {str(item["app_id"]): item for item in results if item}}


@app.get("/health")
def health():
    return {"status": "ok"}


# ---------------------------------------------------------------------------
# Existing owner-managed catalog. Kept in place for the current shop/admin UI.
# ---------------------------------------------------------------------------
@app.get("/api/admin/me")
def admin_me(user: dict = Depends(require_admin)):
    is_owner = int(user["id"]) in settings.owner_account_ids
    return {
        "ok": True,
        "user": user,
        "account_id": str(user["id"]),
        "is_owner": is_owner,
        "role": "owner" if is_owner else "moderator",
    }


@app.get("/api/owner/moderators")
def owner_list_moderators(
    owner: dict = Depends(require_owner),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(AccountRole, MarketplaceUser, NexusCredential)
        .join(MarketplaceUser, MarketplaceUser.telegram_id == AccountRole.account_id)
        .join(NexusCredential, NexusCredential.account_id == AccountRole.account_id)
        .filter(AccountRole.role == "moderator", AccountRole.active.is_(True))
        .order_by(AccountRole.granted_at.desc())
        .all()
    )
    return [
        {
            "account_id": str(role.account_id),
            "nickname": credential.nickname,
            "first_name": account.first_name,
            "username": account.username,
            "granted_by": str(role.granted_by),
            "granted_at": role.granted_at,
        }
        for role, account, credential in rows
    ]


@app.post("/api/owner/moderators", status_code=201)
def owner_grant_moderator(
    payload: ModeratorGrantRequest,
    owner: dict = Depends(require_owner),
    db: Session = Depends(get_db),
):
    target_id = int(payload.account_id)
    if target_id <= 0 or target_id > 9_223_372_036_854_775_807:
        raise HTTPException(status_code=422, detail="ID аккаунта выходит за допустимый диапазон.")
    if target_id in settings.owner_account_ids:
        raise HTTPException(status_code=409, detail="Этот аккаунт уже является главным администратором.")
    target = db.get(MarketplaceUser, target_id)
    if target is None:
        raise HTTPException(status_code=404, detail="Аккаунт не найден. Пользователь должен зарегистрировать NEXUS ID.")
    credential = db.get(NexusCredential, target_id)
    if credential is None:
        raise HTTPException(status_code=409, detail="Сначала пользователь должен завершить регистрацию NEXUS ID.")
    restriction = db.get(UserModeration, target_id)
    if restriction is not None and restriction.is_banned:
        raise HTTPException(status_code=409, detail="Заблокированному аккаунту нельзя выдавать права модератора.")

    grant = db.get(AccountRole, target_id)
    if grant is None:
        grant = AccountRole(account_id=target_id, role="moderator", active=True, granted_by=int(owner["id"]))
        db.add(grant)
    else:
        grant.role = "moderator"
        grant.active = True
        grant.granted_by = int(owner["id"])
        grant.granted_at = datetime.now(timezone.utc)
    _audit(db, int(owner["id"]), "moderator_granted", "account", target_id, f"nickname={credential.nickname}")
    _notify(db, target_id, "security", "Доступ модератора выдан", "Главный администратор NEXUS назначил этому аккаунту права модератора.")
    db.commit()
    return {"ok": True, "account_id": str(target_id), "nickname": credential.nickname, "role": "moderator"}


@app.delete("/api/owner/moderators/{account_id}")
def owner_revoke_moderator(
    account_id: str,
    owner: dict = Depends(require_owner),
    db: Session = Depends(get_db),
):
    if not account_id.isdigit() or len(account_id) > 19:
        raise HTTPException(status_code=422, detail="Некорректный ID аккаунта.")
    target_id = int(account_id)
    if target_id <= 0 or target_id > 9_223_372_036_854_775_807:
        raise HTTPException(status_code=422, detail="ID аккаунта выходит за допустимый диапазон.")
    if target_id in settings.owner_account_ids:
        raise HTTPException(status_code=409, detail="Нельзя отозвать роль главного администратора через панель.")
    grant = db.get(AccountRole, target_id)
    if grant is None or not grant.active:
        raise HTTPException(status_code=404, detail="Активная роль модератора не найдена.")
    db.delete(grant)
    _audit(db, int(owner["id"]), "moderator_revoked", "account", target_id, "Moderator role revoked by owner")
    _notify(db, target_id, "security", "Доступ модератора отозван", "Главный администратор NEXUS отозвал права модератора этого аккаунта.")
    db.commit()
    return {"ok": True, "account_id": str(target_id), "revoked": True}


@app.get("/api/admin/users", dependencies=[Depends(require_admin)])
def admin_list_users(
    q: str | None = Query(default=None, min_length=1, max_length=32),
    db: Session = Depends(get_db),
):
    """List or search accounts by exact numeric NEXUS account ID / partial NEXUS nickname."""
    query = db.query(MarketplaceUser).outerjoin(
        NexusCredential, NexusCredential.account_id == MarketplaceUser.telegram_id
    )
    if q is not None:
        term = q.strip().lstrip("@").lower()
        if not term:
            raise HTTPException(status_code=422, detail="Введи NEXUS ID или никнейм для поиска.")
        if term.isdigit():
            account_id = int(term)
            if account_id <= 0 or account_id > 9_223_372_036_854_775_807:
                raise HTTPException(status_code=422, detail="Некорректный ID аккаунта.")
            if not re.fullmatch(r"[0-9]{1,19}", term):
                raise HTTPException(status_code=422, detail="Некорректный ID аккаунта.")
            query = query.filter(or_(MarketplaceUser.telegram_id == account_id,
                                     NexusCredential.nickname_normalized.contains(term)))
        else:
            if not re.fullmatch(r"[a-zA-Z0-9_]{2,24}", term):
                raise HTTPException(status_code=422, detail="Для поиска по нику используй 2–24 латинских символа, цифры или _.")
            query = query.filter(NexusCredential.nickname_normalized.contains(term))
        users = query.order_by(MarketplaceUser.created_at.desc()).limit(20).all()
    else:
        users = query.order_by(MarketplaceUser.created_at.desc()).limit(500).all()

    now = datetime.now(timezone.utc)
    result = []
    for user in users:
        restriction = db.get(UserModeration, user.telegram_id)
        blocked_until = restriction.blocked_until if restriction else None
        if blocked_until and blocked_until.tzinfo is None:
            blocked_until = blocked_until.replace(tzinfo=timezone.utc)
        credential = db.get(NexusCredential, user.telegram_id)
        funds_control = db.get(AccountFundsControl, user.telegram_id)
        result.append({
            "telegram_id": user.telegram_id,
            "account_id": str(user.telegram_id),
            "nickname": credential.nickname if credential else None,
            "username": user.username,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "created_at": user.created_at,
            "is_banned": bool(restriction and restriction.is_banned),
            "blocked_until": blocked_until if blocked_until and blocked_until > now else None,
            "reason": restriction.reason if restriction else None,
            "funds_frozen": bool(funds_control and funds_control.is_frozen),
            "funds_freeze_reason": funds_control.reason if funds_control and funds_control.is_frozen else None,
            "funds_frozen_at": funds_control.frozen_at if funds_control and funds_control.is_frozen else None,
        })
    return result


@app.patch("/api/admin/users/{account_id}/funds-control")
def admin_control_user_funds(
    account_id: str,
    payload: FundsControlRequest,
    owner: dict = Depends(require_owner),
    db: Session = Depends(get_db),
):
    """Owner-only hold/release for seller payout eligibility. No cash balance is modified."""
    if not account_id.isdigit() or len(account_id) > 19:
        raise HTTPException(status_code=422, detail="Некорректный ID аккаунта.")
    target_id = int(account_id)
    if target_id <= 0 or target_id > 9_223_372_036_854_775_807:
        raise HTTPException(status_code=422, detail="ID аккаунта выходит за допустимый диапазон.")
    if target_id in settings.owner_account_ids:
        raise HTTPException(status_code=400, detail="Нельзя заморозить финансовые операции главного администратора.")
    target = db.get(MarketplaceUser, target_id)
    if target is None:
        raise HTTPException(status_code=404, detail="Пользователь не найден.")

    control = db.get(AccountFundsControl, target_id)
    if payload.action == "freeze":
        reason = payload.reason.strip()
        if len(reason) < 3:
            raise HTTPException(status_code=422, detail="Укажи причину заморозки средств (не менее 3 символов).")
        if control is None:
            control = AccountFundsControl(account_id=target_id)
            db.add(control)
        control.is_frozen = True
        control.reason = reason[:500]
        control.frozen_by = int(owner["id"])
        control.frozen_at = datetime.now(timezone.utc)
        action = "account_funds_frozen"
        notice_title = "Финансовые операции приостановлены"
        notice_body = f"Вывод средств по аккаунту приостановлен администрацией. Причина: {reason[:300]}"
    else:
        if control is None or not control.is_frozen:
            raise HTTPException(status_code=409, detail="Финансовые операции этого аккаунта уже разморожены.")
        old_reason = control.reason or "без указанной причины"
        control.is_frozen = False
        control.reason = None
        control.frozen_by = None
        control.frozen_at = None
        action = "account_funds_unfrozen"
        notice_title = "Финансовые ограничения сняты"
        notice_body = "Администрация NEXUS сняла ограничение на вывод средств."
        audit_reason = old_reason

    if payload.action == "freeze":
        audit_reason = payload.reason.strip()
    _audit(db, int(owner["id"]), action, "account", target_id,
           f"action={payload.action}; reason={audit_reason[:450]}")
    _notify(db, target_id, "security", notice_title, notice_body)
    db.commit()
    db.refresh(control)
    return {
        "ok": True,
        "account_id": str(target_id),
        "funds_frozen": control.is_frozen,
        "reason": control.reason,
        "frozen_at": control.frozen_at,
    }


@app.patch("/api/admin/users/{telegram_id}/moderation")
def admin_moderate_user(
    telegram_id: int,
    payload: UserModerationRequest,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    target_role = db.get(AccountRole, telegram_id)
    if telegram_id in settings.owner_account_ids or (target_role is not None and target_role.active):
        raise HTTPException(status_code=400, detail="Нельзя ограничивать аккаунты главного администратора или модераторов.")
    user = db.get(MarketplaceUser, telegram_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Пользователь не найден. Он должен хотя бы один раз открыть Mini App.")
    restriction = db.get(UserModeration, telegram_id)
    if restriction is None:
        restriction = UserModeration(telegram_id=telegram_id)
        db.add(restriction)
    restriction.reason = payload.reason.strip() or None
    restriction.moderated_by = admin["id"]
    if payload.action == "ban":
        restriction.is_banned = True
        restriction.blocked_until = None
    elif payload.action == "temporary_block":
        if not payload.duration_minutes:
            raise HTTPException(status_code=422, detail="Укажи длительность временной блокировки в минутах.")
        restriction.is_banned = False
        restriction.blocked_until = datetime.now(timezone.utc) + timedelta(minutes=payload.duration_minutes)
    else:
        restriction.is_banned = False
        restriction.blocked_until = None
        restriction.reason = None
    _audit(db, admin["id"], "user_moderation", "user", telegram_id, f"action={payload.action}; reason={payload.reason[:300]}")
    db.commit()
    return {"ok": True, "telegram_id": telegram_id, "is_banned": restriction.is_banned,
            "blocked_until": restriction.blocked_until, "reason": restriction.reason}


@app.get("/api/products", response_model=list[ProductOut])
def list_products(category: str | None = None, db: Session = Depends(get_db)):
    query = db.query(Product).filter(Product.active.is_(True))
    if category:
        query = query.filter(Product.category == category)
    return query.order_by(Product.id.desc()).all()


@app.get("/api/official-store")
def get_official_store_profile(db: Session = Depends(get_db)):
    row = db.execute(text("SELECT shop_name, description, shop_image_url, updated_at FROM nexus_official_store WHERE id = 1")).mappings().first()
    if row is None:
        return {"shop_name": "NEXUS Store", "description": "", "shop_image_url": "", "updated_at": None}
    return dict(row)


@app.get("/api/admin/official-store", dependencies=[Depends(require_admin)])
def admin_get_official_store_profile(db: Session = Depends(get_db)):
    return get_official_store_profile(db)


@app.patch("/api/admin/official-store", dependencies=[Depends(require_admin)])
def admin_update_official_store_profile(
    payload: NexusOfficialStoreUpdate,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    changes = payload.model_dump()
    db.execute(text("""
        UPDATE nexus_official_store
        SET shop_name = :shop_name, description = :description, updated_at = :updated_at
        WHERE id = 1
    """), {**changes, "updated_at": datetime.now(timezone.utc)})
    _audit(db, admin["id"], "official_store_profile_edit", "official_store", 1,
           "Изменены публичное название и описание NEXUS Official")
    db.commit()
    return get_official_store_profile(db)


@app.post("/api/admin/official-store/image", dependencies=[Depends(require_admin)])
def admin_upload_official_store_image(
    payload: ImageDataUpload,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    new_url = _save_image_data_url(payload.data_url, "nexus-official-store", 1)
    old_row = db.execute(text("SELECT shop_image_url FROM nexus_official_store WHERE id = 1")).mappings().first()
    old_url = old_row["shop_image_url"] if old_row else ""
    db.execute(text("UPDATE nexus_official_store SET shop_image_url = :url, updated_at = :updated_at WHERE id = 1"),
               {"url": new_url, "updated_at": datetime.now(timezone.utc)})
    _audit(db, admin["id"], "official_store_image", "official_store", 1, "Логотип NEXUS Official заменён")
    db.commit()
    _remove_uploaded_image(old_url)
    return {"shop_image_url": new_url}


@app.delete("/api/admin/official-store/image", dependencies=[Depends(require_admin)])
def admin_delete_official_store_image(admin: dict = Depends(require_admin), db: Session = Depends(get_db)):
    old_row = db.execute(text("SELECT shop_image_url FROM nexus_official_store WHERE id = 1")).mappings().first()
    old_url = old_row["shop_image_url"] if old_row else ""
    db.execute(text("UPDATE nexus_official_store SET shop_image_url = '', updated_at = :updated_at WHERE id = 1"),
               {"updated_at": datetime.now(timezone.utc)})
    _audit(db, admin["id"], "official_store_image", "official_store", 1, "Логотип NEXUS Official удалён")
    db.commit()
    _remove_uploaded_image(old_url)
    return {"shop_image_url": ""}


@app.get(
    "/api/admin/products",
    response_model=list[ProductOut],
    dependencies=[Depends(require_admin)],
)
def admin_list_products(db: Session = Depends(get_db)):
    return db.query(Product).order_by(Product.id.desc()).all()


@app.post(
    "/api/products",
    response_model=ProductOut,
    dependencies=[Depends(require_admin)],
)
def create_product(payload: ProductCreate, db: Session = Depends(get_db)):
    product = Product(**payload.model_dump(), active=False)
    db.add(product)
    db.commit()
    db.refresh(product)
    return product


@app.patch(
    "/api/products/{product_id}",
    response_model=ProductOut,
    dependencies=[Depends(require_admin)],
)
def update_product(
    product_id: int,
    payload: ProductUpdate,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    product = db.query(Product).filter(Product.id == product_id).first()
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")

    changes = payload.model_dump(exclude_unset=True, exclude_none=True)
    if "stock_quantity" in changes:
        stock = int(changes["stock_quantity"])
        if stock < 0 or stock > 100000:
            raise HTTPException(status_code=422, detail="Остаток должен быть от 0 до 100 000 единиц.")
        changes["stock_quantity"] = stock
    for field, value in changes.items():
        setattr(product, field, value)
    _audit(db, admin["id"], "nexus_product_update", "product", product.id,
           "Изменены поля: " + ", ".join(sorted(changes.keys())))

    db.commit()
    db.refresh(product)
    return product


@app.delete("/api/products/{product_id}", dependencies=[Depends(require_admin)])
def admin_delete_product(product_id: int, admin: dict = Depends(require_admin), db: Session = Depends(get_db)):
    product = db.query(Product).filter(Product.id == product_id).first()
    if product is None:
        raise HTTPException(status_code=404, detail="Товар NEXUS не найден.")
    old_image = product.image_url
    db.delete(product)
    _audit(db, admin["id"], "nexus_product_delete", "product", product_id, "Удалён товар каталога NEXUS")
    db.commit()
    _remove_uploaded_image(old_image)
    return {"ok": True, "deleted_id": product_id}


@app.post("/api/admin/products/{product_id}/image", dependencies=[Depends(require_admin)])
def admin_upload_nexus_product_cover(product_id: int, payload: ImageDataUpload, admin: dict = Depends(require_admin), db: Session = Depends(get_db)):
    product = db.query(Product).filter(Product.id == product_id).first()
    if product is None:
        raise HTTPException(status_code=404, detail="Товар NEXUS не найден.")
    new_url = _save_image_data_url(payload.data_url, "nexus-product", product.id)
    old_url = product.image_url
    product.image_url = new_url
    _audit(db, admin["id"], "nexus_product_image", "product", product.id, "Обложка заменена")
    db.commit()
    _remove_uploaded_image(old_url)
    return {"image_url": new_url}


@app.delete("/api/admin/products/{product_id}/image", dependencies=[Depends(require_admin)])
def admin_delete_nexus_product_cover(product_id: int, admin: dict = Depends(require_admin), db: Session = Depends(get_db)):
    product = db.query(Product).filter(Product.id == product_id).first()
    if product is None:
        raise HTTPException(status_code=404, detail="Товар NEXUS не найден.")
    old_url = product.image_url
    product.image_url = ""
    _audit(db, admin["id"], "nexus_product_image", "product", product.id, "Обложка удалена")
    db.commit()
    _remove_uploaded_image(old_url)
    return {"image_url": ""}


# ---------------------------------------------------------------------------
# Marketplace identity and seller onboarding.
# ---------------------------------------------------------------------------
@app.get("/api/me", response_model=CurrentUserOut)
def current_user(
    telegram_user: dict = Depends(require_onboarding_user),
    db: Session = Depends(get_db),
):
    user = _get_or_create_user(db, telegram_user)
    seller = (
        db.query(SellerProfile)
        .filter(SellerProfile.telegram_id == user.telegram_id)
        .first()
    )
    return {
        "telegram_id": user.telegram_id,
        "account_id": str(user.telegram_id),
        "username": user.username,
        "first_name": user.first_name,
        "avatar_url": user.avatar_url or "",
        "public_nickname": user.public_nickname or None,
        "public_nickname_required": not bool(user.public_nickname),
        "bio": user.bio or "",
        "seller": seller,
    }


@app.post("/api/me/public-nickname")
def set_public_nickname(
    payload: PublicNicknameCreate,
    telegram_user: dict = Depends(require_onboarding_user),
    db: Session = Depends(get_db),
):
    """Assign the one-time public nickname for a pre-existing NEXUS ID account."""
    if db.get(NexusCredential, telegram_user["id"]) is None:
        raise HTTPException(status_code=403, detail="Сначала заверши создание NEXUS ID.")
    user = _get_or_create_user(db, telegram_user)
    if user.public_nickname:
        raise HTTPException(status_code=409, detail="Публичный ник уже закреплён за аккаунтом и не может быть изменён.")
    public_nickname = validate_public_nickname(payload.public_nickname)
    normalized = public_nickname.casefold()
    duplicate = db.query(MarketplaceUser.telegram_id).filter(
        MarketplaceUser.public_nickname_normalized == normalized
    ).first()
    if duplicate is not None:
        raise HTTPException(status_code=409, detail="Этот публичный ник уже занят. Выбери другой.")
    user.public_nickname = public_nickname
    user.public_nickname_normalized = normalized
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Этот публичный ник уже занят. Выбери другой.")
    db.refresh(user)
    return {"ok": True, "public_nickname": user.public_nickname, "public_nickname_required": False}


@app.patch("/api/me/profile")
def update_public_profile(
    payload: PublicProfileUpdate,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    user = _get_or_create_user(db, telegram_user)
    user.bio = payload.bio
    db.commit()
    db.refresh(user)
    return {"public_nickname": user.public_nickname, "bio": user.bio or ""}


@app.post("/api/seller/apply", response_model=SellerProfileOut)
def apply_to_sell(
    payload: SellerApply,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    user = _get_or_create_user(db, telegram_user)
    seller = (
        db.query(SellerProfile)
        .filter(SellerProfile.telegram_id == user.telegram_id)
        .first()
    )

    if seller and seller.status == "approved":
        raise HTTPException(status_code=409, detail="Ваш магазин уже одобрен.")
    if seller and seller.status == "pending":
        raise HTTPException(status_code=409, detail="Заявка уже находится на проверке.")
    if seller and seller.status == "suspended":
        raise HTTPException(status_code=403, detail="Подача заявки временно недоступна.")

    duplicate = (
        db.query(SellerProfile)
        .filter(func.lower(SellerProfile.shop_name) == payload.shop_name.strip().lower())
        .first()
    )
    if duplicate and (seller is None or duplicate.id != seller.id):
        raise HTTPException(status_code=409, detail="Это название магазина уже занято.")

    if seller is None:
        seller = SellerProfile(
            telegram_id=user.telegram_id,
            shop_name=payload.shop_name.strip(),
            description=payload.description.strip(),
            status="pending",
        )
        db.add(seller)
    else:
        seller.shop_name = payload.shop_name.strip()
        seller.description = payload.description.strip()
        seller.status = "pending"
        seller.reviewed_at = None

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Не удалось сохранить заявку. Проверьте название магазина.")
    db.refresh(seller)
    return seller


@app.patch("/api/seller/profile", response_model=SellerProfileOut)
def update_seller_profile(
    payload: SellerProfileUpdate,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    seller = _require_approved_seller(db, telegram_user["id"])
    seller.description = payload.description.strip()
    db.commit()
    db.refresh(seller)
    return seller


@app.post("/api/seller/shop-image")
def upload_shop_image(
    payload: ImageDataUpload,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    seller = _require_approved_seller(db, telegram_user["id"])
    new_url = _save_image_data_url(payload.data_url, "shop", seller.telegram_id)
    old_url = seller.shop_image_url
    seller.shop_image_url = new_url
    db.commit()
    _remove_uploaded_image(old_url)
    return {"shop_image_url": new_url}


@app.delete("/api/seller/shop-image")
def delete_shop_image(
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    seller = _require_approved_seller(db, telegram_user["id"])
    old_url = seller.shop_image_url
    seller.shop_image_url = ""
    db.commit()
    _remove_uploaded_image(old_url)
    return {"shop_image_url": ""}


@app.post("/api/me/avatar")
def upload_profile_avatar(
    payload: ImageDataUpload,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    user = _get_or_create_user(db, telegram_user)
    new_url = _save_image_data_url(payload.data_url, "avatar", user.telegram_id)
    old_url = user.avatar_url
    user.avatar_url = new_url
    db.commit()
    _remove_uploaded_image(old_url)
    return {"avatar_url": new_url}


@app.delete("/api/me/avatar")
def delete_profile_avatar(
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    user = _get_or_create_user(db, telegram_user)
    old_url = user.avatar_url
    user.avatar_url = ""
    db.commit()
    _remove_uploaded_image(old_url)
    return {"avatar_url": ""}


@app.get("/api/seller/me", response_model=SellerProfileOut)
def seller_me(
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    seller = (
        db.query(SellerProfile)
        .filter(SellerProfile.telegram_id == telegram_user["id"])
        .first()
    )
    if seller is None:
        raise HTTPException(status_code=404, detail="Заявка продавца не найдена.")
    return seller


def _fetch_market_rub_rate(currency_code: str) -> tuple[float, datetime]:
    code = currency_code.upper().strip()

    if code == "USDT":
        url = "https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=rub&include_last_updated_at=true"
        request = urllib.request.Request(
            url,
            headers={"User-Agent": "NEXUS-Marketplace/1.0", "accept": "application/json"},
        )
        try:
            with urllib.request.urlopen(request, timeout=10) as response:
                data = json.loads(response.read().decode("utf-8"))
            rate = float(data.get("tether", {}).get("rub", 0))
            if rate <= 0:
                raise ValueError("Missing USDT/RUB price")
            updated = data.get("tether", {}).get("last_updated_at")
            updated_at = datetime.fromtimestamp(updated, timezone.utc) if updated else datetime.now(timezone.utc)
            return rate, updated_at
        except Exception:
            raise HTTPException(status_code=503, detail="?? ??????? ???????? ?????????? ???? USDT/RUB. ???????? ?????.")

    if code not in {"USD", "EUR", "GBP", "KZT", "TRY", "PLN", "UAH", "CNY", "CAD", "AUD", "JPY", "CHF"}:
        raise HTTPException(status_code=422, detail="??? ?????? ???? ?? ??????????????.")

    url = f"https://open.er-api.com/v6/latest/{code}"
    request = urllib.request.Request(url, headers={"User-Agent": "NEXUS-Marketplace/1.0"})
    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            data = json.loads(response.read().decode("utf-8"))
        rate = float(data.get("rates", {}).get("RUB", 0))
        if data.get("result") != "success" or rate <= 0:
            raise ValueError("Missing RUB rate")
        updated_at = parsedate_to_datetime(data["time_last_update_utc"]) if data.get("time_last_update_utc") else datetime.now(timezone.utc)
        return rate, updated_at
    except Exception:
        raise HTTPException(status_code=503, detail="?? ??????? ???????? ?????????? ???????? ????. ???????? ?????; ?????? ???? ?? ??????????.")


@app.get("/api/marketplace/currency-rate")
def marketplace_currency_rate(currency: str = Query(min_length=3, max_length=4)):
    rate, updated_at = _fetch_market_rub_rate(currency)
    return {"currency": currency.upper(), "rub_per_unit": rate, "updated_at": updated_at, "source": "open.er-api.com"}


@app.post("/api/seller/products", response_model=MarketplaceProductOut)
def seller_create_product(
    payload: MarketplaceProductCreate,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    seller = _require_approved_seller(db, telegram_user["id"])
    listing_data = payload.model_dump()
    if listing_data.get("product_type") == "account_topup":
        code = listing_data.get("currency_code", "").upper().strip()
        stock_minor = int(listing_data.get("currency_stock_minor", 0))
        minimum_minor = int(listing_data.get("currency_min_order_minor", 0))
        unit_price_minor = int(listing_data.get("currency_unit_price_minor", 0))
        if (not code or len(code) != 3 or stock_minor <= 0 or minimum_minor <= 0
                or minimum_minor > stock_minor or unit_price_minor <= 0):
            raise HTTPException(status_code=422, detail="Проверь код валюты, цену, запас и минимальную сумму заказа.")
        listing_data.update({
            "listing_mode": "currency_exchange", "currency": "RUB",
            "price_minor": unit_price_minor,
            "currency_code": code, "currency_markup_bps": 0,
            "currency_rate_micros": 0, "currency_rate_updated_at": None,
        })
    elif listing_data.get("product_type") == "currency_topup":
        code = listing_data.get("currency_code", "").upper().strip()
        stock_minor = int(listing_data.get("currency_stock_minor", 0))
        minimum_minor = int(listing_data.get("currency_min_order_minor", 0))
        if not code or stock_minor <= 0 or minimum_minor <= 0 or minimum_minor > stock_minor:
            raise HTTPException(status_code=422, detail="Проверь валюту, запас и минимальную сумму заказа.")
        market_rate, rate_updated_at = _fetch_market_rub_rate(code)
        markup_bps = int(listing_data.get("currency_markup_bps", 0))
        effective_rate = market_rate * (1 + markup_bps / 10000)
        listing_data.update({"listing_mode": "currency_exchange", "currency": "RUB",
            "price_minor": max(1, int(round(minimum_minor / 100 * effective_rate * 100))),
            "currency_rate_micros": int(round(market_rate * 1_000_000)), "currency_rate_updated_at": rate_updated_at})
    product = MarketplaceProduct(
        seller_id=seller.id,
        **listing_data,
        moderation_status="pending",
        active=False,
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    product = (
        db.query(MarketplaceProduct)
        .options(joinedload(MarketplaceProduct.seller))
        .filter(MarketplaceProduct.id == product.id)
        .one()
    )
    return _marketplace_product_payload(product, db)


@app.get("/api/seller/products", response_model=list[MarketplaceProductOut])
def seller_list_products(
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    seller = _require_approved_seller(db, telegram_user["id"])
    products = (
        db.query(MarketplaceProduct)
        .options(joinedload(MarketplaceProduct.seller))
        .filter(MarketplaceProduct.seller_id == seller.id)
        .order_by(MarketplaceProduct.id.desc())
        .all()
    )
    return [_marketplace_product_payload(product, db) for product in products]


@app.patch("/api/seller/products/{product_id}", response_model=MarketplaceProductOut)
def seller_update_product(
    product_id: int,
    payload: MarketplaceProductUpdate,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    seller = _require_approved_seller(db, telegram_user["id"])
    product = (
        db.query(MarketplaceProduct)
        .options(joinedload(MarketplaceProduct.seller))
        .filter(
            MarketplaceProduct.id == product_id,
            MarketplaceProduct.seller_id == seller.id,
        )
        .first()
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Товар не найден в вашем магазине.")

    changes = payload.model_dump(exclude_unset=True, exclude_none=True)
    active_requested = changes.pop("active", None)
    stock_requested = changes.pop("stock_quantity", None)
    effective_delivery_type = changes.get("delivery_type", product.delivery_type)
    if stock_requested is not None:
        if effective_delivery_type == "automatic":
            raise HTTPException(status_code=409, detail="Для автоматической выдачи остаток равен числу доступных кодов в запасе выдачи.")
        product.stock_quantity = int(stock_requested)
    if changes:
        for field, value in changes.items():
            setattr(product, field, value)
        # Listing content changes require moderation; stock-only changes do not.
        product.moderation_status = "pending"
        product.active = False
    elif active_requested is not None:
        if active_requested and product.moderation_status != "approved":
            raise HTTPException(status_code=409, detail="Сначала товар должен пройти модерацию.")
        was_active = product.active
        product.active = active_requested
        if active_requested and not was_active:
            _notify_shop_followers(db, seller.id, "Новый товар в магазине", f"В магазине «{seller.shop_name}» опубликован товар «{product.title}».")

    db.commit()
    db.refresh(product)
    return _marketplace_product_payload(product, db)


@app.post("/api/seller/products/{product_id}/image")
def upload_product_cover(
    product_id: int,
    payload: ImageDataUpload,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    seller = _require_approved_seller(db, telegram_user["id"])
    product = db.query(MarketplaceProduct).filter_by(id=product_id, seller_id=seller.id).first()
    if product is None:
        raise HTTPException(status_code=404, detail="Товар не найден в вашем магазине.")
    new_url = _save_image_data_url(payload.data_url, "product", product.id)
    old_url = product.image_url
    product.image_url = new_url
    # A changed cover is customer-facing listing content and must be reviewed again.
    product.moderation_status = "pending"
    product.active = False
    db.commit()
    _remove_uploaded_image(old_url)
    return {"image_url": new_url, "moderation_status": product.moderation_status, "active": product.active}


@app.delete("/api/seller/products/{product_id}/image")
def delete_product_cover(
    product_id: int,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    seller = _require_approved_seller(db, telegram_user["id"])
    product = db.query(MarketplaceProduct).filter_by(id=product_id, seller_id=seller.id).first()
    if product is None:
        raise HTTPException(status_code=404, detail="Товар не найден в вашем магазине.")
    old_url = product.image_url
    product.image_url = ""
    product.moderation_status = "pending"
    product.active = False
    db.commit()
    _remove_uploaded_image(old_url)
    return {"image_url": "", "moderation_status": product.moderation_status, "active": product.active}


@app.delete("/api/seller/products/{product_id}")
def seller_delete_product(
    product_id: int,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    seller = _require_approved_seller(db, telegram_user["id"])
    product = db.query(MarketplaceProduct).filter(
        MarketplaceProduct.id == product_id,
        MarketplaceProduct.seller_id == seller.id,
    ).first()
    if product is None:
        raise HTTPException(status_code=404, detail="Товар не найден в вашем магазине.")
    db.delete(product)
    db.commit()
    return {"ok": True, "deleted_id": product_id}


# ---------------------------------------------------------------------------
# Public catalog and moderation.
# ---------------------------------------------------------------------------
@app.get("/api/marketplace/products", response_model=list[MarketplaceProductOut])
def public_marketplace_products(
    category: str | None = Query(default=None, max_length=40),
    db: Session = Depends(get_db),
):
    query = (
        db.query(MarketplaceProduct)
        .join(SellerProfile)
        .options(joinedload(MarketplaceProduct.seller))
        .filter(
            MarketplaceProduct.moderation_status == "approved",
            MarketplaceProduct.active.is_(True),
            SellerProfile.status == "approved",
        )
    )
    if category:
        query = query.filter(MarketplaceProduct.category == category)
    products = query.order_by(MarketplaceProduct.id.desc()).all()
    return [_marketplace_product_payload(product, db) for product in products]




# ---------------------------------------------------------------------------
# Product detail and private pre-sale seller chat.
# Only active, moderator-approved marketplace listings can start a new chat.
# Messages are visible exclusively to the buyer and the listing's seller.
# ---------------------------------------------------------------------------
def _product_conversation_payload(conversation: ProductConversation, viewer_id: int, db: Session) -> dict:
    product = db.query(MarketplaceProduct).options(joinedload(MarketplaceProduct.seller)).filter(
        MarketplaceProduct.id == conversation.product_id
    ).first()
    if product is None:
        raise HTTPException(status_code=404, detail="Товар переписки больше не найден.")
    other_id = conversation.seller_telegram_id if viewer_id == conversation.buyer_telegram_id else conversation.buyer_telegram_id
    other_credential = db.get(NexusCredential, other_id)
    other_user = db.get(MarketplaceUser, other_id)
    last_message = db.query(ProductChatMessage).filter(
        ProductChatMessage.conversation_id == conversation.id
    ).order_by(ProductChatMessage.id.desc()).first()
    if viewer_id == conversation.buyer_telegram_id:
        other_label = f"Владелец магазина · {product.seller.shop_name}"
        last_read_message_id = conversation.buyer_last_read_message_id
        incoming_author_id = conversation.seller_telegram_id
    else:
        other_label = f"Покупатель · {_public_member_name(db, other_id)}"
        last_read_message_id = conversation.seller_last_read_message_id
        incoming_author_id = conversation.buyer_telegram_id
    unread_query = db.query(func.count(ProductChatMessage.id)).filter(
        ProductChatMessage.conversation_id == conversation.id,
        ProductChatMessage.author_telegram_id == incoming_author_id,
    )
    if last_read_message_id is not None:
        unread_query = unread_query.filter(ProductChatMessage.id > last_read_message_id)
    unread_count = int(unread_query.scalar() or 0)
    return {
        "id": conversation.id,
        "product_id": product.id,
        "buyer_telegram_id": conversation.buyer_telegram_id,
        "seller_telegram_id": conversation.seller_telegram_id,
        "product_title": product.title,
        "product_image_url": product.image_url,
        "product_price_minor": product.price_minor,
        "currency": product.currency,
        "seller_shop_name": product.seller.shop_name,
        "other_party_label": other_label,
        "last_message_body": last_message.body if last_message else "Начните переписку о товаре.",
        "unread_count": unread_count,
        "updated_at": conversation.updated_at,
    }


def _product_chat_message_payload(message: ProductChatMessage, viewer_id: int, db: Session) -> dict:
    credential = db.get(NexusCredential, message.author_telegram_id)
    user = db.get(MarketplaceUser, message.author_telegram_id)
    label = _public_member_name(db, message.author_telegram_id)
    return {
        "id": message.id,
        "conversation_id": message.conversation_id,
        "author_telegram_id": str(message.author_telegram_id),
        "is_mine": message.author_telegram_id == viewer_id,
        "author_label": "Вы" if message.author_telegram_id == viewer_id else label,
        "author_avatar_url": user.avatar_url if user else "",
        "body": message.body,
        "created_at": message.created_at,
    }


def _require_conversation_participant(conversation_id: int, account_id: int, db: Session) -> ProductConversation:
    conversation = db.query(ProductConversation).filter(
        ProductConversation.id == conversation_id
    ).first()
    if conversation is None:
        raise HTTPException(status_code=404, detail="Переписка не найдена.")
    if account_id not in (conversation.buyer_telegram_id, conversation.seller_telegram_id):
        raise HTTPException(status_code=403, detail="Нет доступа к этой переписке.")
    return conversation


@app.get("/api/marketplace/products/{product_id}/detail")
def marketplace_product_detail(product_id: int, db: Session = Depends(get_db)):
    product = db.query(MarketplaceProduct).options(joinedload(MarketplaceProduct.seller)).filter(
        MarketplaceProduct.id == product_id,
        MarketplaceProduct.active.is_(True),
        MarketplaceProduct.moderation_status == "approved",
    ).first()
    if product is None or product.seller.status != "approved":
        raise HTTPException(status_code=404, detail="Товар не найден или больше не доступен.")
    product.view_count = int(product.view_count or 0) + 1
    db.commit()
    db.refresh(product)
    return _marketplace_product_payload(product, db)




@app.get("/api/seller/products/{product_id}/delivery-stock")
def seller_get_delivery_stock(product_id: int, telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    seller = _require_approved_seller(db, telegram_user["id"])
    product = db.query(MarketplaceProduct).filter_by(id=product_id, seller_id=seller.id).first()
    if product is None:
        raise HTTPException(status_code=404, detail="Товар не найден.")
    available = db.query(func.count(MarketplaceDeliveryItem.id)).filter_by(product_id=product_id, status="available").scalar() or 0
    delivered = db.query(func.count(MarketplaceDeliveryItem.id)).filter_by(product_id=product_id, status="delivered").scalar() or 0
    return {"available": available, "delivered": delivered, "delivery_type": product.delivery_type}


@app.post("/api/seller/products/{product_id}/delivery-stock")
def seller_add_delivery_stock(product_id: int, payload: dict, telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    seller = _require_approved_seller(db, telegram_user["id"])
    product = db.query(MarketplaceProduct).filter_by(id=product_id, seller_id=seller.id).first()
    if product is None:
        raise HTTPException(status_code=404, detail="Товар не найден.")
    if product.delivery_type != "automatic":
        raise HTTPException(status_code=400, detail="Сначала включи автоматическую выдачу для товара.")
    raw_items = payload.get("items", "")
    if not isinstance(raw_items, str):
        raise HTTPException(status_code=422, detail="Ожидается текстовый список кодов или сообщений.")
    items = [line.strip() for line in raw_items.splitlines() if line.strip()]
    if not items:
        raise HTTPException(status_code=400, detail="Добавь хотя бы один код или текст выдачи.")
    if len(items) > 500 or any(len(item) > 8000 for item in items):
        raise HTTPException(status_code=413, detail="До 500 позиций за раз, каждая до 8000 символов.")
    db.add_all([MarketplaceDeliveryItem(product_id=product_id, payload=item, status="available") for item in items])
    db.commit()
    available = db.query(func.count(MarketplaceDeliveryItem.id)).filter_by(product_id=product_id, status="available").scalar() or 0
    return {"added": len(items), "available": available}


@app.post("/api/marketplace/products/{product_id}/conversation")
def open_product_conversation(
    product_id: int,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    buyer_id = telegram_user["id"]
    product = db.query(MarketplaceProduct).options(joinedload(MarketplaceProduct.seller)).filter(
        MarketplaceProduct.id == product_id,
        MarketplaceProduct.active.is_(True),
        MarketplaceProduct.moderation_status == "approved",
    ).first()
    if product is None or product.seller.status != "approved":
        raise HTTPException(status_code=404, detail="Товар не найден или больше не доступен.")
    seller_id = product.seller.telegram_id
    if buyer_id == seller_id:
        raise HTTPException(status_code=400, detail="Нельзя открыть чат с самим собой.")

    # Ensure account rows exist for both participants before adding messages/notifications.
    _get_or_create_user(db, telegram_user)
    existing = db.query(ProductConversation).filter_by(
        product_id=product_id, buyer_telegram_id=buyer_id
    ).first()
    if existing is None:
        existing = ProductConversation(
            product_id=product_id,
            buyer_telegram_id=buyer_id,
            seller_telegram_id=seller_id,
        )
        db.add(existing)
        try:
            db.commit()
        except IntegrityError:
            # A second tab may have created the same conversation concurrently.
            db.rollback()
            existing = db.query(ProductConversation).filter_by(
                product_id=product_id, buyer_telegram_id=buyer_id
            ).first()
            if existing is None:
                raise HTTPException(status_code=409, detail="Не удалось открыть переписку. Попробуй ещё раз.")
    db.refresh(existing)
    return _product_conversation_payload(existing, buyer_id, db)


@app.get("/api/me/conversations")
def list_my_product_conversations(
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    account_id = telegram_user["id"]
    rows = db.query(ProductConversation).filter(
        (ProductConversation.buyer_telegram_id == account_id) |
        (ProductConversation.seller_telegram_id == account_id)
    ).order_by(ProductConversation.updated_at.desc(), ProductConversation.id.desc()).limit(100).all()
    return [_product_conversation_payload(row, account_id, db) for row in rows]


@app.get("/api/conversations/{conversation_id}/messages")
def list_product_chat_messages(
    conversation_id: int,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    account_id = telegram_user["id"]
    conversation = _require_conversation_participant(conversation_id, account_id, db)
    now = datetime.now(timezone.utc)
    last_message_id = db.query(func.max(ProductChatMessage.id)).filter(
        ProductChatMessage.conversation_id == conversation_id
    ).scalar()
    if account_id == conversation.buyer_telegram_id:
        conversation.buyer_last_read_at = now
        conversation.buyer_last_read_message_id = last_message_id
    else:
        conversation.seller_last_read_at = now
        conversation.seller_last_read_message_id = last_message_id
    rows = db.query(ProductChatMessage).filter(
        ProductChatMessage.conversation_id == conversation_id
    ).order_by(ProductChatMessage.id.desc()).limit(200).all()
    rows.reverse()
    db.commit()
    return [_product_chat_message_payload(row, account_id, db) for row in rows]


@app.post("/api/conversations/{conversation_id}/messages")
def send_product_chat_message(
    conversation_id: int,
    payload: ProductChatMessageCreate,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    account_id = telegram_user["id"]
    conversation = _require_conversation_participant(conversation_id, account_id, db)
    clean = payload.body.strip()
    if not clean:
        raise HTTPException(status_code=400, detail="Сообщение не может быть пустым.")

    now = datetime.now(timezone.utc)
    recent_count = db.query(func.count(ProductChatMessage.id)).filter(
        ProductChatMessage.author_telegram_id == account_id,
        ProductChatMessage.created_at >= now - timedelta(minutes=1),
    ).scalar() or 0
    if recent_count >= 10:
        raise HTTPException(status_code=429, detail="Слишком много сообщений. Подожди минуту и попробуй снова.")

    message = ProductChatMessage(
        conversation_id=conversation_id,
        author_telegram_id=account_id,
        body=clean,
    )
    conversation.updated_at = now
    db.add(message)
    recipient_id = conversation.seller_telegram_id if account_id == conversation.buyer_telegram_id else conversation.buyer_telegram_id
    if db.get(MarketplaceUser, recipient_id) is not None:
        product = db.get(MarketplaceProduct, conversation.product_id)
        title = product.title if product else f"товар #{conversation.product_id}"
        _notify(db, recipient_id, "message", "Новое сообщение от покупателя" if account_id == conversation.buyer_telegram_id else "Новое сообщение от продавца",
                f"Новое сообщение по товару «{title}».", "conversation", conversation_id)
    db.commit()
    db.refresh(message)
    return _product_chat_message_payload(message, account_id, db)


# Privacy-controlled staff access to buyer/seller conversations.
def _admin_product_conversation_payload(conversation: ProductConversation, db: Session) -> dict:
    product = db.query(MarketplaceProduct).options(joinedload(MarketplaceProduct.seller)).filter(
        MarketplaceProduct.id == conversation.product_id
    ).first()
    if product is None:
        raise HTTPException(status_code=404, detail="Товар переписки не найден.")
    buyer_credential = db.get(NexusCredential, conversation.buyer_telegram_id)
    seller_credential = db.get(NexusCredential, conversation.seller_telegram_id)
    buyer_user = db.get(MarketplaceUser, conversation.buyer_telegram_id)
    seller_user = db.get(MarketplaceUser, conversation.seller_telegram_id)
    buyer_label = _public_member_name(db, conversation.buyer_telegram_id)
    seller_label = _public_member_name(db, conversation.seller_telegram_id)
    disputed_deal = db.query(SafeDeal).filter(
        SafeDeal.product_id == conversation.product_id,
        SafeDeal.buyer_telegram_id == conversation.buyer_telegram_id,
        SafeDeal.seller_telegram_id == conversation.seller_telegram_id,
        SafeDeal.status == "disputed",
    ).first()
    return {
        "id": conversation.id,
        "product_id": conversation.product_id,
        "product_title": product.title,
        "seller_shop_name": product.seller.shop_name,
        "buyer_account_id": str(conversation.buyer_telegram_id),
        "seller_account_id": str(conversation.seller_telegram_id),
        "buyer_label": buyer_label,
        "seller_label": seller_label,
        "report_status": conversation.report_status,
        "report_reason": conversation.report_reason,
        "reported_at": conversation.reported_at,
        "has_open_dispute": disputed_deal is not None,
        "updated_at": conversation.updated_at,
    }


def _staff_can_view_conversation(conversation: ProductConversation, db: Session) -> tuple[bool, str]:
    if conversation.report_status in ("open", "in_review"):
        return True, f"жалоба: {conversation.report_reason or 'без текста'}"
    disputed = db.query(SafeDeal).filter(
        SafeDeal.product_id == conversation.product_id,
        SafeDeal.buyer_telegram_id == conversation.buyer_telegram_id,
        SafeDeal.seller_telegram_id == conversation.seller_telegram_id,
        SafeDeal.status == "disputed",
    ).first()
    if disputed:
        return True, f"спор по сделке #{disputed.id}: {disputed.dispute_reason or 'без описания'}"
    return False, ""


@app.post("/api/conversations/{conversation_id}/report")
def report_product_conversation(
    conversation_id: int,
    payload: ProductChatReportCreate,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    account_id = int(telegram_user["id"])
    conversation = _require_conversation_participant(conversation_id, account_id, db)
    now = datetime.now(timezone.utc)
    if conversation.report_status in ("open", "in_review"):
        raise HTTPException(status_code=409, detail="Жалоба по этой переписке уже рассматривается.")
    conversation.report_status = "open"
    conversation.report_reason = payload.reason.strip()[:1000]
    conversation.reported_by = account_id
    conversation.reported_at = now
    conversation.report_closed_at = None
    product = db.get(MarketplaceProduct, conversation.product_id)
    product_title = product.title if product else f"товару #{conversation.product_id}"
    _notify(db, conversation.buyer_telegram_id, "dispute", "Жалоба на переписку отправлена", f"Жалоба по переписке о товаре «{product_title}» передана администрации.", "conversation", conversation.id)
    if conversation.seller_telegram_id != conversation.buyer_telegram_id:
        _notify(db, conversation.seller_telegram_id, "dispute", "Получена жалоба на переписку", f"Администрация проверит переписку по товару «{product_title}».", "conversation", conversation.id)
    db.commit()
    return {"ok": True, "report_status": conversation.report_status}


@app.get("/api/admin/conversations/reports", dependencies=[Depends(require_admin)])
def admin_list_conversation_cases(db: Session = Depends(get_db)):
    conversations = db.query(ProductConversation).order_by(ProductConversation.updated_at.desc()).limit(500).all()
    result = []
    for conversation in conversations:
        can_view, basis = _staff_can_view_conversation(conversation, db)
        if can_view:
            item = _admin_product_conversation_payload(conversation, db)
            item["access_basis"] = basis
            result.append(item)
    return result[:200]


@app.get("/api/admin/conversations/{conversation_id}/messages")
def admin_view_reported_conversation(
    conversation_id: int,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    conversation = db.query(ProductConversation).filter(ProductConversation.id == conversation_id).first()
    if conversation is None:
        raise HTTPException(status_code=404, detail="Переписка не найдена.")
    allowed, basis = _staff_can_view_conversation(conversation, db)
    if not allowed:
        raise HTTPException(status_code=403, detail="Модератор может читать переписку только по открытой жалобе или спору.")
    if conversation.report_status == "open":
        conversation.report_status = "in_review"
    _audit(db, int(admin["id"]), "chat_accessed", "product_conversation", conversation_id,
           f"role=moderator; access_basis={basis[:700]}")
    db.commit()
    rows = db.query(ProductChatMessage).filter(
        ProductChatMessage.conversation_id == conversation_id
    ).order_by(ProductChatMessage.id.asc()).limit(500).all()
    return [_product_chat_message_payload(row, int(admin["id"]), db) | {"staff_view": True} for row in rows]


@app.get("/api/owner/conversations/{conversation_id}/messages")
def owner_view_any_conversation(
    conversation_id: int,
    reason: str = Query(min_length=5, max_length=500),
    owner: dict = Depends(require_owner),
    db: Session = Depends(get_db),
):
    conversation = db.query(ProductConversation).filter(ProductConversation.id == conversation_id).first()
    if conversation is None:
        raise HTTPException(status_code=404, detail="Переписка не найдена.")
    _audit(db, int(owner["id"]), "owner_chat_accessed", "product_conversation", conversation_id,
           f"mandatory_reason={reason.strip()[:500]}")
    db.commit()
    rows = db.query(ProductChatMessage).filter(
        ProductChatMessage.conversation_id == conversation_id
    ).order_by(ProductChatMessage.id.asc()).limit(500).all()
    return [_product_chat_message_payload(row, int(owner["id"]), db) | {"staff_view": True} for row in rows]


@app.post("/api/admin/conversations/{conversation_id}/resolve")
def admin_resolve_conversation_report(
    conversation_id: int,
    payload: ProductChatReportResolve,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    conversation = db.query(ProductConversation).filter(ProductConversation.id == conversation_id).first()
    if conversation is None:
        raise HTTPException(status_code=404, detail="Переписка не найдена.")
    if conversation.report_status not in ("open", "in_review"):
        raise HTTPException(status_code=409, detail="Открытая жалоба не найдена.")
    conversation.report_status = "resolved"
    conversation.report_closed_at = datetime.now(timezone.utc)
    _audit(db, int(admin["id"]), "chat_report_resolved", "product_conversation", conversation_id,
           f"resolution={payload.resolution[:900]}")
    _notify(db, conversation.reported_by or conversation.buyer_telegram_id, "dispute", "Жалоба рассмотрена", f"Администрация завершила рассмотрение жалобы по переписке #{conversation_id}.", "conversation", conversation_id)
    db.commit()
    return {"ok": True, "report_status": conversation.report_status, "closed_at": conversation.report_closed_at}


@app.get(
    "/api/admin/sellers",
    response_model=list[SellerProfileOut],
    dependencies=[Depends(require_admin)],
)
def admin_list_sellers(
    status: str | None = Query(default=None, pattern="^(pending|approved|rejected|suspended)$"),
    db: Session = Depends(get_db),
):
    query = db.query(SellerProfile).order_by(SellerProfile.id.desc())
    if status:
        query = query.filter(SellerProfile.status == status)
    return query.all()


@app.patch(
    "/api/admin/sellers/{seller_id}/edit",
    response_model=SellerProfileOut,
    dependencies=[Depends(require_admin)],
)
def admin_edit_seller_profile(
    seller_id: int,
    payload: SellerProfileAdminUpdate,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    seller = db.query(SellerProfile).filter(SellerProfile.id == seller_id).first()
    if seller is None:
        raise HTTPException(status_code=404, detail="Магазин пользователя не найден.")
    changes = payload.model_dump(exclude_unset=True, exclude_none=True)
    if "shop_name" in changes:
        duplicate = db.query(SellerProfile).filter(
            func.lower(SellerProfile.shop_name) == changes["shop_name"].lower(),
            SellerProfile.id != seller.id,
        ).first()
        if duplicate:
            raise HTTPException(status_code=409, detail="Это название магазина уже занято.")
    for field, value in changes.items():
        setattr(seller, field, value)
    _audit(db, admin["id"], "seller_profile_edit", "seller", seller.id,
           "Изменены поля: " + ", ".join(sorted(changes.keys())))
    _notify(db, seller.telegram_id, "seller", "Данные магазина обновлены",
            "Администрация обновила информацию о вашем магазине.", "seller", seller.id)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Не удалось сохранить данные магазина. Проверьте название.")
    db.refresh(seller)
    return seller


@app.post("/api/admin/sellers/{seller_id}/image", dependencies=[Depends(require_admin)])
def admin_upload_seller_shop_image(
    seller_id: int,
    payload: ImageDataUpload,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    seller = db.query(SellerProfile).filter(SellerProfile.id == seller_id).first()
    if seller is None:
        raise HTTPException(status_code=404, detail="Магазин пользователя не найден.")
    new_url = _save_image_data_url(payload.data_url, "shop", seller.telegram_id)
    old_url = seller.shop_image_url
    seller.shop_image_url = new_url
    _audit(db, admin["id"], "seller_shop_image", "seller", seller.id, "Фото магазина заменено модератором")
    _notify(db, seller.telegram_id, "seller", "Фото магазина обновлено",
            "Администрация обновила фотографию вашего магазина.", "seller", seller.id)
    db.commit()
    _remove_uploaded_image(old_url)
    db.refresh(seller)
    return {"shop_image_url": new_url, "seller": seller}


@app.delete("/api/admin/sellers/{seller_id}/image", dependencies=[Depends(require_admin)])
def admin_delete_seller_shop_image(
    seller_id: int,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    seller = db.query(SellerProfile).filter(SellerProfile.id == seller_id).first()
    if seller is None:
        raise HTTPException(status_code=404, detail="Магазин пользователя не найден.")
    old_url = seller.shop_image_url
    seller.shop_image_url = ""
    _audit(db, admin["id"], "seller_shop_image", "seller", seller.id, "Фото магазина удалено модератором")
    _notify(db, seller.telegram_id, "seller", "Фото магазина удалено",
            "Администрация удалила фотографию вашего магазина.", "seller", seller.id)
    db.commit()
    _remove_uploaded_image(old_url)
    db.refresh(seller)
    return {"shop_image_url": "", "seller": seller}


@app.patch(
    "/api/admin/sellers/{seller_id}",
    response_model=SellerProfileOut,
    dependencies=[Depends(require_admin)],
)
def admin_change_seller_status(
    seller_id: int,
    payload: SellerStatusChange,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    seller = db.query(SellerProfile).filter(SellerProfile.id == seller_id).first()
    if seller is None:
        raise HTTPException(status_code=404, detail="Продавец не найден.")
    seller.status = payload.status
    seller.reviewed_at = datetime.now(timezone.utc)
    _audit(db, admin["id"], "seller_status", "seller", seller.id, f"status={payload.status}")
    _notify(db, seller.telegram_id, "seller", "Статус магазина обновлён", f"Новый статус магазина: {payload.status}.", "seller", seller.id)
    if payload.status != "approved":
        db.query(MarketplaceProduct).filter(
            MarketplaceProduct.seller_id == seller.id
        ).update({MarketplaceProduct.active: False})
    db.commit()
    db.refresh(seller)
    return seller


@app.get(
    "/api/admin/marketplace/products",
    response_model=list[MarketplaceProductOut],
    dependencies=[Depends(require_admin)],
)
def admin_list_marketplace_products(db: Session = Depends(get_db)):
    products = (
        db.query(MarketplaceProduct)
        .options(joinedload(MarketplaceProduct.seller))
        .order_by(MarketplaceProduct.id.desc())
        .all()
    )
    return [_marketplace_product_payload(product, db) for product in products]


@app.patch(
    "/api/admin/marketplace/products/{product_id}",
    response_model=MarketplaceProductOut,
    dependencies=[Depends(require_admin)],
)
def admin_review_marketplace_product(
    product_id: int,
    payload: MarketplaceProductReview,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    product = (
        db.query(MarketplaceProduct)
        .options(joinedload(MarketplaceProduct.seller))
        .filter(MarketplaceProduct.id == product_id)
        .first()
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Товар не найден.")
    product.moderation_status = payload.moderation_status
    _audit(db, admin["id"], "product_moderation", "product", product.id, f"status={payload.moderation_status}")
    _notify(db, product.seller.telegram_id, "product", "Статус товара обновлён", f"Товар «{product.title}»: {payload.moderation_status}.", "product", product.id)
    if payload.moderation_status == "rejected":
        product.active = False
    elif payload.moderation_status == "approved" and product.active and product.seller.status == "approved":
        _notify_shop_followers(db, product.seller_id, "Новый товар в магазине", f"В магазине «{product.seller.shop_name}» опубликован товар «{product.title}».")
    db.commit()
    db.refresh(product)
    return _marketplace_product_payload(product, db)


@app.patch(
    "/api/admin/marketplace/products/{product_id}/edit",
    response_model=MarketplaceProductOut,
    dependencies=[Depends(require_admin)],
)
def admin_edit_marketplace_product(
    product_id: int,
    payload: MarketplaceProductUpdate,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    product = (
        db.query(MarketplaceProduct)
        .options(joinedload(MarketplaceProduct.seller))
        .filter(MarketplaceProduct.id == product_id)
        .first()
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Товар продавца не найден.")
    changes = payload.model_dump(exclude_unset=True, exclude_none=True)
    if changes.get("active") is True and product.moderation_status != "approved":
        raise HTTPException(status_code=409, detail="Сначала одобрите объявление перед публикацией.")
    for field, value in changes.items():
        setattr(product, field, value)
    _audit(db, admin["id"], "marketplace_product_edit", "product", product.id,
           "Изменены поля: " + ", ".join(sorted(changes.keys())))
    _notify(db, product.seller.telegram_id, "product", "Объявление обновлено модератором",
            f"Модератор обновил объявление «{product.title}».", "product", product.id)
    db.commit()
    db.refresh(product)
    return _marketplace_product_payload(product, db)


@app.post("/api/admin/marketplace/products/{product_id}/image", dependencies=[Depends(require_admin)])
def admin_upload_marketplace_product_cover(product_id: int, payload: ImageDataUpload, admin: dict = Depends(require_admin), db: Session = Depends(get_db)):
    product = db.query(MarketplaceProduct).options(joinedload(MarketplaceProduct.seller)).filter(MarketplaceProduct.id == product_id).first()
    if product is None:
        raise HTTPException(status_code=404, detail="Товар продавца не найден.")
    new_url = _save_image_data_url(payload.data_url, "marketplace-product", product.id)
    old_url = product.image_url
    product.image_url = new_url
    _audit(db, admin["id"], "marketplace_product_image", "product", product.id, "Обложка заменена модератором")
    _notify(db, product.seller.telegram_id, "product", "Обложка объявления обновлена", f"Модератор обновил фото товара «{product.title}»." , "product", product.id)
    db.commit()
    _remove_uploaded_image(old_url)
    db.refresh(product)
    return {"image_url": new_url, "product": _marketplace_product_payload(product, db)}


@app.delete("/api/admin/marketplace/products/{product_id}/image", dependencies=[Depends(require_admin)])
def admin_delete_marketplace_product_cover(product_id: int, admin: dict = Depends(require_admin), db: Session = Depends(get_db)):
    product = db.query(MarketplaceProduct).options(joinedload(MarketplaceProduct.seller)).filter(MarketplaceProduct.id == product_id).first()
    if product is None:
        raise HTTPException(status_code=404, detail="Товар продавца не найден.")
    old_url = product.image_url
    product.image_url = ""
    _audit(db, admin["id"], "marketplace_product_image", "product", product.id, "Обложка удалена модератором")
    _notify(db, product.seller.telegram_id, "product", "Обложка объявления удалена", f"Модератор удалил фото товара «{product.title}»." , "product", product.id)
    db.commit()
    _remove_uploaded_image(old_url)
    db.refresh(product)
    return {"image_url": "", "product": _marketplace_product_payload(product, db)}


@app.delete("/api/admin/marketplace/products/{product_id}", dependencies=[Depends(require_admin)])
def admin_delete_marketplace_product(product_id: int, admin: dict = Depends(require_admin), db: Session = Depends(get_db)):
    product = db.query(MarketplaceProduct).options(joinedload(MarketplaceProduct.seller)).filter(MarketplaceProduct.id == product_id).first()
    if product is None:
        raise HTTPException(status_code=404, detail="Товар продавца не найден.")
    old_url = product.image_url
    seller_telegram_id = product.seller.telegram_id
    title = product.title
    related_deals = db.query(func.count(SafeDeal.id)).filter(SafeDeal.product_id == product_id).scalar() or 0
    if related_deals:
        # Keep the product row for deal history and foreign-key integrity; remove it from the public catalog.
        product.active = False
        product.moderation_status = "rejected"
        _audit(db, admin["id"], "marketplace_product_archive", "product", product_id,
               f"Архивировано после сделок: {related_deals}; title={title}; seller={seller_telegram_id}")
        _notify(db, seller_telegram_id, "product", "Объявление снято с публикации",
                f"Объявление «{title}» скрыто из каталога модератором. История существующих сделок сохранена.")
        db.commit()
        return {"ok": True, "deleted_id": product_id, "archived": True, "related_deals": related_deals}
    db.delete(product)
    _audit(db, admin["id"], "marketplace_product_delete", "product", product_id, f"Удалено объявление «{title}»; seller={seller_telegram_id}")
    _notify(db, seller_telegram_id, "product", "Объявление удалено модерацией", f"Объявление «{title}» удалено модератором.")
    db.commit()
    _remove_uploaded_image(old_url)
    return {"ok": True, "deleted_id": product_id, "archived": False}




SELLER_PAYOUT_DELAY_HOURS = 24


def _level_threshold(level: int) -> int:
    """XP needed for a level. Legacy first ten milestones stay familiar; later levels scale gradually."""
    if level <= 0:
        return 0
    legacy = [100, 300, 600, 1000, 1500, 2200, 3000, 4000, 4600, 5200]
    if level <= len(legacy):
        return legacy[level - 1]
    step = level - 10
    return 5200 + step * 600 + step * step * 40


def _experience_level(xp: int) -> tuple[int, int, int | None]:
    xp = max(0, int(xp or 0))
    level = 0
    floor = 0
    next_floor = _level_threshold(1)
    for candidate in range(1, 101):
        threshold = _level_threshold(candidate)
        if xp >= threshold:
            level = candidate
            floor = threshold
            next_floor = _level_threshold(candidate + 1) if candidate < 100 else None
        else:
            break
    return level, floor, next_floor


def _level_badge_color(level: int) -> str:
    if level >= 100:
        return "#00E5FF"
    return ["#AEB8C4", "#FF1744", "#FF6D00", "#FFD600", "#00E676",
            "#00B0FF", "#9D00FF", "#FF00C8", "#E5005A", "#00E5D4"][min(9, max(0, level // 10))]


def _ensure_level_badges(db: Session, account_id: int, level: int) -> list[ParticipantLevelBadge]:
    rows = db.query(ParticipantLevelBadge).filter_by(account_id=account_id).all()
    unlocked = {row.level for row in rows}
    missing = [ParticipantLevelBadge(account_id=account_id, level=value)
               for value in range(0, level + 1) if value not in unlocked]
    if missing:
        db.add_all(missing)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
    return db.query(ParticipantLevelBadge).filter_by(account_id=account_id).order_by(
        ParticipantLevelBadge.level.asc()).all()


def _award_experience(db: Session, account_id: int, amount: int, reference_key: str, reason: str, description: str) -> int:
    if amount <= 0 or db.query(ExperienceTransaction.id).filter_by(reference_key=reference_key).first():
        return 0
    profile = db.get(ExperienceProfile, account_id)
    if profile is None:
        profile = ExperienceProfile(account_id=account_id, xp=0)
        db.add(profile)
        db.flush()
    db.add(ExperienceTransaction(account_id=account_id, xp_delta=amount, reason=reason,
                                 reference_key=reference_key, description=description[:240]))
    profile.xp += amount
    return amount

def _reverse_experience_awards(db: Session, deal: SafeDeal) -> None:
    """Reverse deal XP and any review XP when a completed deal is refunded."""
    references: list[tuple[int, str, str]] = [
        (deal.buyer_telegram_id, f"deal:{deal.id}:buyer", f"deal:{deal.id}:buyer:refund"),
        (deal.seller_telegram_id, f"deal:{deal.id}:seller", f"deal:{deal.id}:seller:refund"),
    ]
    review = db.query(MarketplaceReview).filter_by(deal_id=deal.id).first()
    if review is not None:
        references.append((review.buyer_telegram_id, f"review:{review.id}:author", f"review:{review.id}:author:refund"))
    for account_id, reference, reversal_key in references:
        award = db.query(ExperienceTransaction).filter_by(reference_key=reference).first()
        if not award:
            continue
        profile = db.get(ExperienceProfile, account_id)
        if profile and not db.query(ExperienceTransaction.id).filter_by(reference_key=reversal_key).first():
            delta = -award.xp_delta
            db.add(ExperienceTransaction(account_id=account_id, xp_delta=delta, reason="refund",
                                         reference_key=reversal_key, description=f"Отмена XP по возвращённой сделке #{deal.id}"))
            profile.xp = max(0, profile.xp + delta)


def _effective_payout_release_at(deal: SafeDeal) -> datetime | None:
    """Return the globally enforced 24h release time for every completed deal.

    The database timestamp is respected when it is later than the default, but
    can never shorten the required hold. Legacy completed deals without a
    release_at are safely calculated from completed_at.
    """
    if deal.status != "completed" or deal.completed_at is None:
        return None
    completed_at = deal.completed_at
    if completed_at.tzinfo is None:
        completed_at = completed_at.replace(tzinfo=timezone.utc)
    minimum_release = completed_at + timedelta(hours=SELLER_PAYOUT_DELAY_HOURS)
    stored_release = deal.release_at
    if stored_release is None:
        return minimum_release
    if stored_release.tzinfo is None:
        stored_release = stored_release.replace(tzinfo=timezone.utc)
    return max(stored_release, minimum_release)


def _complete_safe_deal(deal: SafeDeal, completed_at: datetime) -> None:
    """Apply the mandatory global payout hold on every completion path."""
    if completed_at.tzinfo is None:
        completed_at = completed_at.replace(tzinfo=timezone.utc)
    deal.status = "completed"
    deal.completed_at = completed_at
    deal.release_at = completed_at + timedelta(hours=SELLER_PAYOUT_DELAY_HOURS)


def _deal_out(deal: SafeDeal, db: Session) -> dict:
    now = datetime.now(timezone.utc)
    funds_control = db.get(AccountFundsControl, deal.seller_telegram_id)
    seller_funds_frozen = bool(funds_control and funds_control.is_frozen)
    release_at = _effective_payout_release_at(deal)
    remaining_seconds = None
    if release_at is not None:
        remaining_seconds = max(0, int((release_at - now).total_seconds()))

    payout_state = "held"
    if deal.status == "disputed":
        payout_state = "frozen_dispute"
    elif deal.status == "refunded":
        payout_state = "refunded"
    elif seller_funds_frozen:
        payout_state = "frozen_account"
    elif deal.status == "completed" and remaining_seconds is not None and remaining_seconds > 0:
        payout_state = "held_24h"
    elif deal.status == "completed" and remaining_seconds == 0:
        payout_state = "available_for_payout"
    elif deal.status == "completed":
        # Fail closed for malformed legacy rows without a completion timestamp.
        payout_state = "held"

    return {
        "id": deal.id, "product_id": deal.product_id,
        "product_title": (db.get(MarketplaceProduct, deal.product_id).title if db.get(MarketplaceProduct, deal.product_id) else "Товар"),
        "buyer_telegram_id": deal.buyer_telegram_id,
        "seller_telegram_id": deal.seller_telegram_id,
        "amount_minor": deal.amount_minor, "currency": deal.currency,
        "currency_amount_minor": int(getattr(deal, "currency_amount_minor", 0) or 0),
        "status": deal.status, "payout_state": payout_state,
        "payout_delay_hours": SELLER_PAYOUT_DELAY_HOURS,
        "payout_available_at": release_at,
        "payout_remaining_seconds": remaining_seconds,
        "seller_funds_frozen": seller_funds_frozen,
        "paid_at": deal.paid_at, "delivered_at": deal.delivered_at,
        "completed_at": deal.completed_at, "release_at": release_at,
        "dispute_reason": deal.dispute_reason, "resolution": deal.resolution,
        "reviewed": db.query(MarketplaceReview.id).filter_by(deal_id=deal.id).first() is not None,
        "created_at": deal.created_at,
    }


@app.post("/api/marketplace/products/{product_id}/currency-quote")
def quote_currency_topup(product_id: int, payload: CurrencyTopupOrderRequest, db: Session = Depends(get_db)):
    product = db.query(MarketplaceProduct).options(joinedload(MarketplaceProduct.seller)).filter(
        MarketplaceProduct.id == product_id, MarketplaceProduct.active.is_(True),
        MarketplaceProduct.moderation_status == "approved",
    ).first()
    if product is None or product.seller.status != "approved" or product.listing_mode != "currency_exchange":
        raise HTTPException(status_code=404, detail="Валютное объявление недоступно.")
    amount = payload.amount_minor
    if product.currency_min_order_minor <= 0:
        raise HTTPException(status_code=422, detail="Продавец не указал минимальную сумму заказа. Заказ временно недоступен.")
    if amount < product.currency_min_order_minor or amount > product.currency_stock_minor:
        raise HTTPException(status_code=422, detail="Сумма должна быть не меньше минимума и не больше доступного остатка.")
    if product.currency_rate_micros == 0:
        # Seller-set unit price is their net amount; buyer pays gross including 5% platform fee.
        seller_net_minor = int(round((amount / 100) * product.price_minor))
        total_minor = (seller_net_minor * 10000) // 9500
        return {"product_id": product.id, "currency": product.currency_code, "amount_minor": amount,
                "seller_net_minor": seller_net_minor, "commission_minor": total_minor - seller_net_minor,
                "effective_rate": product.price_minor / 100, "total_minor": total_minor,
                "pay_currency": "RUB", "commission_rate_percent": 5}
    market_rate, rate_updated_at = _fetch_market_rub_rate(product.currency_code)
    rate = market_rate * (1 + product.currency_markup_bps / 10000)
    total_minor = int(round((amount / 100) * rate * 100))
    return {"product_id": product.id, "currency": product.currency_code, "amount_minor": amount,
            "market_rate": market_rate, "markup_bps": product.currency_markup_bps,
            "effective_rate": rate, "total_minor": total_minor, "pay_currency": "RUB", "rate_updated_at": rate_updated_at}


@app.post("/api/marketplace/products/{product_id}/currency-order", status_code=201)
def create_currency_topup_order(product_id: int, payload: CurrencyTopupOrderRequest,
                                telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    buyer_id = telegram_user["id"]
    product = db.query(MarketplaceProduct).options(joinedload(MarketplaceProduct.seller)).filter(
        MarketplaceProduct.id == product_id, MarketplaceProduct.active.is_(True),
        MarketplaceProduct.moderation_status == "approved",
    ).first()
    if product is None or product.seller.status != "approved" or product.listing_mode != "currency_exchange":
        raise HTTPException(status_code=404, detail="Валютное объявление недоступно.")
    if buyer_id == product.seller.telegram_id:
        raise HTTPException(status_code=400, detail="Нельзя купить собственный товар.")
    funds = db.get(AccountFundsControl, product.seller.telegram_id)
    if funds is not None and funds.is_frozen:
        raise HTTPException(status_code=403, detail="Приём заказов продавцом временно приостановлен.")
    amount = payload.amount_minor
    if product.currency_min_order_minor <= 0:
        raise HTTPException(status_code=422, detail="Продавец не указал минимальную сумму заказа. Заказ временно недоступен.")
    if amount < product.currency_min_order_minor or amount > product.currency_stock_minor:
        raise HTTPException(status_code=422, detail="Сумма должна быть не меньше минимума и не больше доступного остатка.")
    if product.currency_rate_micros == 0:
        seller_net_minor = int(round((amount / 100) * product.price_minor))
        total_minor = (seller_net_minor * 10000) // 9500
        rate_updated_at = None
    else:
        market_rate, rate_updated_at = _fetch_market_rub_rate(product.currency_code)
        rate = market_rate * (1 + product.currency_markup_bps / 10000)
        total_minor = int(round((amount / 100) * rate * 100))
    # Conditional UPDATE makes stock reservation atomic even with concurrent buyers.
    reserved = db.execute(update(MarketplaceProduct).where(
        MarketplaceProduct.id == product_id,
        MarketplaceProduct.currency_stock_minor >= amount,
        MarketplaceProduct.active.is_(True),
        MarketplaceProduct.moderation_status == "approved",
    ).values(currency_stock_minor=MarketplaceProduct.currency_stock_minor - amount))
    if reserved.rowcount != 1:
        db.rollback()
        raise HTTPException(status_code=409, detail="Остаток уже изменился. Обнови объявление и попробуй снова.")
    deal = SafeDeal(product_id=product.id, buyer_telegram_id=buyer_id,
        seller_telegram_id=product.seller.telegram_id, amount_minor=total_minor,
        currency="RUB", currency_amount_minor=amount, status="awaiting_payment")
    db.add(deal)
    db.flush()
    _notify(db, deal.seller_telegram_id, "deal", "Новый заказ на пополнение валюты",
            f"Заказ #{deal.id}: {amount / 100:g} {product.currency_code}.", "deal", deal.id)
    db.commit()
    db.refresh(deal)
    return {**_deal_out(deal, db), "currency_amount_minor": amount,
            "currency_code": product.currency_code, "rate_updated_at": rate_updated_at}


@app.post("/api/deals")
def create_safe_deal(
    product_id: int,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    product = db.query(MarketplaceProduct).options(joinedload(MarketplaceProduct.seller)).filter(
        MarketplaceProduct.id == product_id,
        MarketplaceProduct.active.is_(True),
        MarketplaceProduct.moderation_status == "approved",
    ).first()
    if product is None or product.seller.status != "approved":
        raise HTTPException(status_code=404, detail="Товар недоступен.")
    seller_funds_control = db.get(AccountFundsControl, product.seller.telegram_id)
    if seller_funds_control is not None and seller_funds_control.is_frozen:
        raise HTTPException(status_code=403, detail="Приём новых заказов этим продавцом временно приостановлен администрацией.")
    buyer_id = telegram_user["id"]
    if buyer_id == product.seller.telegram_id:
        raise HTTPException(status_code=400, detail="Нельзя купить собственный товар.")
    if product.delivery_type == "automatic":
        auto_stock = int(db.query(func.count(MarketplaceDeliveryItem.id)).filter_by(
            product_id=product.id, status="available"
        ).scalar() or 0)
        if auto_stock < 1:
            raise HTTPException(status_code=409, detail="Товар закончился. Продавец должен пополнить запас автоматической выдачи.")
    else:
        reservation = db.execute(update(MarketplaceProduct).where(
            MarketplaceProduct.id == product.id,
            MarketplaceProduct.seller_id == product.seller_id,
            MarketplaceProduct.stock_quantity >= 1,
            MarketplaceProduct.active.is_(True),
            MarketplaceProduct.moderation_status == "approved",
        ).values(stock_quantity=MarketplaceProduct.stock_quantity - 1))
        if reservation.rowcount != 1:
            db.rollback()
            raise HTTPException(status_code=409, detail="Товар закончился или остаток уже изменился. Обнови страницу магазина.")
        db.refresh(product)
    deal = SafeDeal(
        product_id=product.id, buyer_telegram_id=buyer_id,
        seller_telegram_id=product.seller.telegram_id,
        amount_minor=product.price_minor, currency=product.currency,
        status="awaiting_payment",
    )
    db.add(deal)
    db.flush()
    conversation = db.query(ProductConversation).filter_by(product_id=product.id, buyer_telegram_id=buyer_id).first()
    if conversation is None:
        _get_or_create_user(db, telegram_user)
        conversation = ProductConversation(product_id=product.id, buyer_telegram_id=buyer_id, seller_telegram_id=product.seller.telegram_id)
        db.add(conversation)
        db.flush()
    conversation.updated_at = datetime.now(timezone.utc)
    db.add(ProductChatMessage(conversation_id=conversation.id, author_telegram_id=product.seller.telegram_id,
        body=f"📦 Заказ #{deal.id} создан: {product.title} · {deal.amount_minor / 100:.2f} {deal.currency}. Статус: ожидает оплаты."))
    _notify(db, deal.seller_telegram_id, "deal", "Новая сделка", f"Поступила сделка #{deal.id}.", "deal", deal.id)
    db.commit()
    db.refresh(deal)
    return _deal_out(deal, db)


@app.get("/api/deals")
def list_my_safe_deals(
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    uid = telegram_user["id"]
    deals = db.query(SafeDeal).filter(
        (SafeDeal.buyer_telegram_id == uid) | (SafeDeal.seller_telegram_id == uid)
    ).order_by(SafeDeal.id.desc()).limit(100).all()
    return [_deal_out(d, db) for d in deals]


@app.post("/api/deals/{deal_id}/provider-confirmation")
def confirm_deal_payment(
    deal_id: int,
    provider: str,
    provider_payment_id: str,
    telegram_user: dict = Depends(require_owner),
    db: Session = Depends(get_db),
):
    """Owner-only manual reconciliation until signed provider webhooks are connected."""
    deal = db.query(SafeDeal).filter(SafeDeal.id == deal_id).with_for_update().first()
    if deal is None:
        raise HTTPException(status_code=404, detail="Сделка не найдена.")
    if deal.status != "awaiting_payment":
        raise HTTPException(status_code=409, detail="Сделка уже обработана.")
    if not provider.strip() or not provider_payment_id.strip():
        raise HTTPException(status_code=400, detail="Нужны данные подтверждённого платежа.")
    deal.payment_provider = provider[:40]
    deal.provider_payment_id = provider_payment_id[:160]
    deal.paid_at = datetime.now(timezone.utc)
    deal.status = "paid"
    product = db.query(MarketplaceProduct).filter_by(id=deal.product_id).first()
    conversation = db.query(ProductConversation).filter_by(product_id=deal.product_id, buyer_telegram_id=deal.buyer_telegram_id).first()
    if conversation is None:
        conversation = ProductConversation(product_id=deal.product_id, buyer_telegram_id=deal.buyer_telegram_id, seller_telegram_id=deal.seller_telegram_id)
        db.add(conversation)
        db.flush()
    conversation.updated_at = datetime.now(timezone.utc)
    auto_delivered = False
    if product is not None and product.delivery_type == "automatic":
        stock_item = db.query(MarketplaceDeliveryItem).filter_by(product_id=product.id, status="available").order_by(
            MarketplaceDeliveryItem.id.asc()).with_for_update(skip_locked=True).first()
        if stock_item is not None:
            stock_item.status = "delivered"
            stock_item.deal_id = deal.id
            stock_item.delivered_at = datetime.now(timezone.utc)
            deal.status = "delivered"
            deal.delivered_at = stock_item.delivered_at
            db.add(ProductChatMessage(conversation_id=conversation.id, author_telegram_id=deal.seller_telegram_id,
                body=f"🤖 NEXUS AUTO DELIVERY · Заказ #{deal.id}\n\n{stock_item.payload}"))
            auto_delivered = True
        else:
            db.add(ProductChatMessage(conversation_id=conversation.id, author_telegram_id=deal.seller_telegram_id,
                body=f"⚠️ Оплата заказа #{deal.id} подтверждена, но запас автоматической выдачи закончился. Продавец выполнит заказ вручную в этом чате."))
    else:
        db.add(ProductChatMessage(conversation_id=conversation.id, author_telegram_id=deal.seller_telegram_id,
            body=f"💳 Оплата заказа #{deal.id} подтверждена. Продавец может выполнить заказ в этом чате."))
    _notify(db, deal.seller_telegram_id, "deal", "Оплата подтверждена",
        f"Сделка #{deal.id} оплачена." + (" Товар выдан автоматически." if auto_delivered else " Можно выполнить заказ."), "deal", deal.id)
    _notify(db, deal.buyer_telegram_id, "deal", "Оплата подтверждена",
        f"Оплата сделки #{deal.id} подтверждена." + (" Цифровой товар отправлен в чат." if auto_delivered else ""), "deal", deal.id)
    db.commit()
    db.refresh(deal)
    return _deal_out(deal, db)


@app.get("/api/deals/{deal_id}/messages")
def list_deal_messages(
    deal_id: int,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    deal = db.query(SafeDeal).filter(SafeDeal.id == deal_id).first()
    if deal is None:
        raise HTTPException(status_code=404, detail="Сделка не найдена.")
    if telegram_user["id"] not in (deal.buyer_telegram_id, deal.seller_telegram_id):
        raise HTTPException(status_code=403, detail="Нет доступа к переписке.")
    rows = db.query(SafeDealMessage).filter(SafeDealMessage.deal_id == deal_id).order_by(SafeDealMessage.id.asc()).all()
    return [{"id": m.id, "author_telegram_id": m.author_telegram_id, "body": m.body, "created_at": m.created_at} for m in rows]


@app.post("/api/deals/{deal_id}/messages")
def send_deal_message(
    deal_id: int,
    body: str,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    deal = db.query(SafeDeal).filter(SafeDeal.id == deal_id).first()
    if deal is None:
        raise HTTPException(status_code=404, detail="Сделка не найдена.")
    if telegram_user["id"] not in (deal.buyer_telegram_id, deal.seller_telegram_id):
        raise HTTPException(status_code=403, detail="Нет доступа к переписке.")
    clean = body.strip()
    if not clean or len(clean) > 4000:
        raise HTTPException(status_code=400, detail="Сообщение должно содержать от 1 до 4000 символов.")
    message = SafeDealMessage(deal_id=deal_id, author_telegram_id=telegram_user["id"], body=clean)
    db.add(message)
    # Mirror post-purchase messages into the same pre-sale product conversation.
    conversation = db.query(ProductConversation).filter_by(
        product_id=deal.product_id, buyer_telegram_id=deal.buyer_telegram_id
    ).first()
    if conversation is None:
        conversation = ProductConversation(
            product_id=deal.product_id, buyer_telegram_id=deal.buyer_telegram_id,
            seller_telegram_id=deal.seller_telegram_id,
        )
        db.add(conversation)
        db.flush()
    conversation.updated_at = datetime.now(timezone.utc)
    db.add(ProductChatMessage(
        conversation_id=conversation.id,
        author_telegram_id=telegram_user["id"],
        body=f"Заказ #{deal.id}: {clean}",
    ))
    recipient_id = deal.seller_telegram_id if telegram_user["id"] == deal.buyer_telegram_id else deal.buyer_telegram_id
    _notify(db, recipient_id, "message", "Новое сообщение по сделке", f"Новое сообщение в сделке #{deal.id}.", "deal", deal.id)
    db.commit()
    db.refresh(message)
    return {"id": message.id, "author_telegram_id": message.author_telegram_id, "body": message.body, "created_at": message.created_at}


@app.get("/api/admin/deals", dependencies=[Depends(require_admin)])
def admin_list_safe_deals(
    status: str | None = Query(default=None, max_length=32),
    db: Session = Depends(get_db),
):
    query = db.query(SafeDeal).order_by(SafeDeal.id.desc())
    if status:
        query = query.filter(SafeDeal.status == status)
    return [_deal_out(d, db) for d in query.limit(300).all()]


@app.post("/api/deals/{deal_id}/deliver")
def deliver_safe_deal(
    deal_id: int,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    deal = db.query(SafeDeal).filter(SafeDeal.id == deal_id).with_for_update().first()
    if deal is None:
        raise HTTPException(status_code=404, detail="Сделка не найдена.")
    if deal.seller_telegram_id != telegram_user["id"]:
        raise HTTPException(status_code=403, detail="Только продавец может отметить отправку.")
    if deal.status != "paid":
        raise HTTPException(status_code=409, detail="Заказ можно отправить только после подтверждения оплаты.")
    deal.status = "delivered"
    deal.delivered_at = datetime.now(timezone.utc)
    _notify(db, deal.buyer_telegram_id, "deal", "Заказ передан", f"Продавец отметил сделку #{deal.id} как выполненную.", "deal", deal.id)
    db.commit()
    db.refresh(deal)
    return _deal_out(deal, db)



def _commission_settings(db: Session):
    settings_row = db.query(PlatformCommissionSettings).filter_by(id=1).first()
    if settings_row is None:
        settings_row = PlatformCommissionSettings(id=1, deal_rate_bps=500, steam_rate_bps=500)
        db.add(settings_row)
        db.flush()
    return settings_row


def _accrue_commission(db: Session, source_type: str, source_id: str,
                       gross_minor: int, currency: str, rate_bps: int, commission_minor: int | None = None):
    existing = db.query(PlatformCommission).filter_by(
        source_type=source_type, source_id=source_id
    ).first()
    if existing:
        return existing
    fee = max(0, int(commission_minor)) if commission_minor is not None else max(0, (int(gross_minor) * int(rate_bps) + 5000) // 10000)
    row = PlatformCommission(source_type=source_type, source_id=source_id,
        gross_minor=int(gross_minor), commission_minor=fee,
        currency=currency.upper(), rate_bps=int(rate_bps), status="accrued")
    # The unique database index is the final idempotency guard. A savepoint lets
    # a concurrent duplicate webhook/request lose cleanly without aborting the
    # whole deal/payment transaction.
    try:
        with db.begin_nested():
            db.add(row)
            db.flush()
        return row
    except IntegrityError:
        duplicate = db.query(PlatformCommission).filter_by(
            source_type=source_type, source_id=source_id
        ).first()
        if duplicate is not None:
            return duplicate
        raise


@app.post("/api/deals/{deal_id}/confirm")
def confirm_safe_deal(
    deal_id: int,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    deal = db.query(SafeDeal).filter(SafeDeal.id == deal_id).with_for_update().first()
    if deal is None:
        raise HTTPException(status_code=404, detail="Сделка не найдена.")
    if deal.buyer_telegram_id != telegram_user["id"]:
        raise HTTPException(status_code=403, detail="Подтвердить получение может только покупатель.")
    if deal.status != "delivered":
        raise HTTPException(status_code=409, detail="Продавец ещё не отметил выполнение заказа.")
    now = datetime.now(timezone.utc)
    _complete_safe_deal(deal, now)
    rates = _commission_settings(db)
    _accrue_commission(db, "deal", str(deal.id), deal.amount_minor, deal.currency, rates.deal_rate_bps)
    _award_experience(db, deal.buyer_telegram_id, 40, f"deal:{deal.id}:buyer", "purchase", f"Покупка по сделке #{deal.id}")
    _award_experience(db, deal.seller_telegram_id, 60, f"deal:{deal.id}:seller", "sale", f"Продажа по сделке #{deal.id}")
    _notify(db, deal.buyer_telegram_id, "deal", "Заказ завершён", f"Сделка #{deal.id} завершена. Можешь оставить отзыв.", "deal", deal.id)
    _notify(db, deal.seller_telegram_id, "deal", "Сделка завершена", f"Покупатель подтвердил получение сделки #{deal.id}.", "deal", deal.id)
    db.commit()
    db.refresh(deal)
    return _deal_out(deal, db)


@app.post("/api/deals/{deal_id}/dispute")
def open_safe_deal_dispute(
    deal_id: int,
    reason: str,
    telegram_user: dict = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    deal = db.query(SafeDeal).filter(SafeDeal.id == deal_id).with_for_update().first()
    if deal is None:
        raise HTTPException(status_code=404, detail="Сделка не найдена.")
    if telegram_user["id"] not in (deal.buyer_telegram_id, deal.seller_telegram_id):
        raise HTTPException(status_code=403, detail="Нет доступа к этой сделке.")
    if deal.status not in ("paid", "delivered", "completed"):
        raise HTTPException(status_code=409, detail="Для этой сделки спор недоступен.")
    if not reason.strip():
        raise HTTPException(status_code=400, detail="Опишите проблему.")
    deal.status = "disputed"
    deal.dispute_reason = reason.strip()[:3000]
    _notify(db, deal.buyer_telegram_id, "dispute", "Открыт спор", f"По сделке #{deal.id} открыт спор.", "deal", deal.id)
    _notify(db, deal.seller_telegram_id, "dispute", "Открыт спор", f"По сделке #{deal.id} открыт спор.", "deal", deal.id)
    db.commit()
    db.refresh(deal)
    return _deal_out(deal, db)


@app.post("/api/admin/deals/{deal_id}/resolve")
def resolve_safe_deal_dispute(
    deal_id: int,
    resolution: str = Query(pattern="^(release|refund)$"),
    telegram_user: dict = Depends(require_owner),
    db: Session = Depends(get_db),
):
    deal = db.query(SafeDeal).filter(SafeDeal.id == deal_id).with_for_update().first()
    if deal is None:
        raise HTTPException(status_code=404, detail="Сделка не найдена.")
    if deal.status != "disputed":
        raise HTTPException(status_code=409, detail="Сделка не находится на рассмотрении.")
    if resolution == "release":
        seller_funds_control = db.get(AccountFundsControl, deal.seller_telegram_id)
        if seller_funds_control is not None and seller_funds_control.is_frozen:
            raise HTTPException(status_code=409, detail="Вывод средств продавца заморожен. Сначала главный администратор должен снять финансовое ограничение.")
    deal.resolution = resolution
    _audit(db, telegram_user["id"], "deal_resolution", "deal", deal.id, f"resolution={resolution}")
    _notify(db, deal.buyer_telegram_id, "dispute", "Спор рассмотрен", f"Решение по сделке #{deal.id}: {resolution}.", "deal", deal.id)
    _notify(db, deal.seller_telegram_id, "dispute", "Спор рассмотрен", f"Решение по сделке #{deal.id}: {resolution}.", "deal", deal.id)
    if resolution == "refund":
        deal.status = "refunded"
        if int(getattr(deal, "currency_amount_minor", 0) or 0) > 0:
            currency_product = db.query(MarketplaceProduct).filter(MarketplaceProduct.id == deal.product_id).with_for_update().first()
            if currency_product is not None:
                currency_product.currency_stock_minor = int(currency_product.currency_stock_minor or 0) + int(deal.currency_amount_minor)
        fee_entry = db.query(PlatformCommission).filter_by(source_type="deal", source_id=str(deal.id)).first()
        if fee_entry is not None:
            fee_entry.status = "reversed"
        _reverse_experience_awards(db, deal)
    else:
        now = datetime.now(timezone.utc)
        _complete_safe_deal(deal, now)
        rates = _commission_settings(db)
        _accrue_commission(db, "deal", str(deal.id), deal.amount_minor, deal.currency, rates.deal_rate_bps)
        _award_experience(db, deal.buyer_telegram_id, 40, f"deal:{deal.id}:buyer", "purchase", f"Покупка по сделке #{deal.id}")
        _award_experience(db, deal.seller_telegram_id, 60, f"deal:{deal.id}:seller", "sale", f"Продажа по сделке #{deal.id}")
    db.commit()
    db.refresh(deal)
    return _deal_out(deal, db)


@app.get("/api/loyalty/me")
def loyalty_removed():
    raise HTTPException(status_code=410, detail="NEXUS Rewards отключён. NEXUS Levels продолжает работать.")


@app.get("/api/loyalty/quote")
def loyalty_redemption_removed():
    raise HTTPException(status_code=410, detail="Бонусные баллы NEXUS Rewards больше не используются.")



# ---------------------------------------------------------------------------
# Marketplace Evolution: favorites, post-completion reviews, notifications,
# and a read-only privileged-action audit trail.
# ---------------------------------------------------------------------------
@app.get("/api/me/favorites")
def list_favorites(telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    rows = db.query(WishlistItem).filter_by(account_id=telegram_user["id"]).order_by(WishlistItem.id.desc()).all()
    result = []
    for row in rows:
        if row.source == "marketplace":
            product = db.query(MarketplaceProduct).options(joinedload(MarketplaceProduct.seller)).filter(
                MarketplaceProduct.id == row.product_id,
                MarketplaceProduct.active.is_(True), MarketplaceProduct.moderation_status == "approved").first()
            if product:
                result.append({"source": "marketplace", **_marketplace_product_payload(product, db)})
        else:
            product = db.query(Product).filter(Product.id == row.product_id, Product.active.is_(True)).first()
            if product:
                result.append({"source": "store", "id": product.id, "title": product.title, "category": product.category,
                               "description": product.description, "price_minor": product.price_minor, "currency": product.currency,
                               "image_url": product.image_url, "delivery_type": product.delivery_type, "active": product.active})
    return result


@app.post("/api/me/favorites")
def add_favorite(payload: FavoriteCreate, telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    uid = telegram_user["id"]
    if payload.source == "marketplace":
        exists = db.query(MarketplaceProduct.id).filter_by(id=payload.product_id, active=True, moderation_status="approved").first()
    else:
        exists = db.query(Product.id).filter_by(id=payload.product_id, active=True).first()
    if not exists:
        raise HTTPException(status_code=404, detail="Товар недоступен.")
    row = db.query(WishlistItem).filter_by(account_id=uid, source=payload.source, product_id=payload.product_id).first()
    if row is None:
        db.add(WishlistItem(account_id=uid, source=payload.source, product_id=payload.product_id))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
    return {"ok": True, "saved": True}


@app.delete("/api/me/favorites/{source}/{product_id}")
def remove_favorite(source: str, product_id: int, telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    if source not in ("store", "marketplace"):
        raise HTTPException(status_code=400, detail="Некорректный источник товара.")
    db.query(WishlistItem).filter_by(account_id=telegram_user["id"], source=source, product_id=product_id).delete()
    db.commit()
    return {"ok": True, "saved": False}


@app.post("/api/deals/{deal_id}/review")
def create_deal_review(deal_id: int, payload: ReviewCreate, telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    deal = db.query(SafeDeal).filter(SafeDeal.id == deal_id).with_for_update().first()
    if deal is None:
        raise HTTPException(status_code=404, detail="Сделка не найдена.")
    if deal.buyer_telegram_id != telegram_user["id"]:
        raise HTTPException(status_code=403, detail="Отзыв может оставить только покупатель.")
    # Serialize review creation per account on databases that support row locks.
    db.query(MarketplaceUser).filter_by(telegram_id=deal.buyer_telegram_id).with_for_update().first()
    if deal.status != "completed":
        raise HTTPException(status_code=409, detail="Отзыв доступен после завершения сделки.")
    if db.query(MarketplaceReview.id).filter_by(deal_id=deal.id).first():
        raise HTTPException(status_code=409, detail="Отзыв по этой сделке уже оставлен.")
    review_cutoff = datetime.now(timezone.utc) - timedelta(hours=24)
    recent_shop_review = db.query(MarketplaceReview.id).filter(
        MarketplaceReview.buyer_telegram_id == deal.buyer_telegram_id,
        MarketplaceReview.seller_telegram_id == deal.seller_telegram_id,
        MarketplaceReview.created_at >= review_cutoff,
    ).first()
    if recent_shop_review:
        raise HTTPException(status_code=429, detail="Можно оставлять не более одного отзыва одному магазину за 24 часа.")
    review = MarketplaceReview(deal_id=deal.id, buyer_telegram_id=deal.buyer_telegram_id,
                               seller_telegram_id=deal.seller_telegram_id, rating=payload.rating,
                               comment=payload.comment.strip())
    db.add(review)
    db.flush()
    _award_experience(db, deal.buyer_telegram_id, 10, f"review:{review.id}:author", "review", f"Отзыв по сделке #{deal.id}")
    _notify(db, deal.seller_telegram_id, "review", "Новый отзыв", f"Покупатель оценил сделку #{deal.id} на {payload.rating}/5.", "deal", deal.id)
    try:
        db.commit()
    except IntegrityError:
        # The unique deal_id index is the final guard against concurrent duplicate reviews.
        db.rollback()
        raise HTTPException(status_code=409, detail="Отзыв по этой покупке уже оставлен.")
    db.refresh(review)
    return {"id": review.id, "deal_id": review.deal_id, "rating": review.rating, "comment": review.comment, "created_at": review.created_at}


def _seller_ranking_rows(db: Session) -> list[dict]:
    sellers = db.query(SellerProfile).filter_by(status="approved").all()
    if not sellers:
        return []
    ids = [seller.telegram_id for seller in sellers]
    xp_rows = db.query(ExperienceProfile.account_id, ExperienceProfile.xp).filter(
        ExperienceProfile.account_id.in_(ids)
    ).all()
    xp_map = {int(account_id): int(xp or 0) for account_id, xp in xp_rows}
    sales_rows = db.query(SafeDeal.seller_telegram_id, func.count(SafeDeal.id)).filter(
        SafeDeal.seller_telegram_id.in_(ids), SafeDeal.status == "completed"
    ).group_by(SafeDeal.seller_telegram_id).all()
    sales_map = {int(account_id): int(count or 0) for account_id, count in sales_rows}
    review_rows = db.query(
        MarketplaceReview.seller_telegram_id,
        func.avg(MarketplaceReview.rating),
        func.count(MarketplaceReview.id),
    ).filter(MarketplaceReview.seller_telegram_id.in_(ids)).group_by(MarketplaceReview.seller_telegram_id).all()
    review_map = {int(uid): {"rating": round(float(avg), 2) if avg is not None else None, "review_count": int(count or 0)}
                  for uid, avg, count in review_rows}
    ranked = sorted(sellers, key=lambda seller: (
        -xp_map.get(seller.telegram_id, 0),
        -sales_map.get(seller.telegram_id, 0),
        -review_map.get(seller.telegram_id, {}).get("rating", 0) or 0,
        seller.shop_name.casefold(),
    ))
    return [{
        "id": seller.id,
        "telegram_id": seller.telegram_id,
        "shop_name": seller.shop_name,
        "shop_image_url": seller.shop_image_url or "",
        "xp": xp_map.get(seller.telegram_id, 0),
        "completed_sales": sales_map.get(seller.telegram_id, 0),
        "rating": review_map.get(seller.telegram_id, {}).get("rating"),
        "review_count": review_map.get(seller.telegram_id, {}).get("review_count", 0),
        "rank": index,
        "award": "crown_gold" if index == 1 else "trophy_silver" if index == 2 else "trophy_bronze" if index == 3 else None,
    } for index, seller in enumerate(ranked, start=1)]


def _public_seller_profile_payload(seller: SellerProfile, db: Session) -> dict:
    seller_telegram_id = seller.telegram_id
    # Count and display the same review collection everywhere. A review can be
    # visible even when its linked deal is legacy, missing, or not marked completed.
    aggregate = db.query(
        func.avg(MarketplaceReview.rating),
        func.count(MarketplaceReview.id),
    ).filter(MarketplaceReview.seller_telegram_id == seller_telegram_id).first()
    verified_aggregate = db.query(
        func.count(MarketplaceReview.id),
        func.count(func.distinct(MarketplaceReview.buyer_telegram_id)),
    ).join(SafeDeal, SafeDeal.id == MarketplaceReview.deal_id).filter(
        MarketplaceReview.seller_telegram_id == seller_telegram_id,
        SafeDeal.status == "completed",
    ).first()
    rows = db.query(MarketplaceReview, SafeDeal.status).outerjoin(
        SafeDeal, SafeDeal.id == MarketplaceReview.deal_id
    ).filter(
        MarketplaceReview.seller_telegram_id == seller_telegram_id,
    ).order_by(MarketplaceReview.id.desc()).limit(100).all()
    reviews = []
    for review, deal_status in rows:
        buyer_user = db.get(MarketplaceUser, review.buyer_telegram_id)
        buyer_label = _public_member_name(db, review.buyer_telegram_id)
        reviews.append({
            "id": review.id, "deal_id": review.deal_id, "rating": review.rating,
            "comment": review.comment, "buyer_label": buyer_label,
            "buyer_avatar_url": buyer_user.avatar_url if buyer_user else "",
            "created_at": review.created_at,
            "verified_purchase": deal_status == "completed",
        })
    rank_rows = _seller_ranking_rows(db)
    rank_row = next((item for item in rank_rows if item["telegram_id"] == seller_telegram_id), None)
    experience_profile = db.get(ExperienceProfile, seller_telegram_id)
    xp = int(experience_profile.xp if experience_profile else 0)
    level, _, _ = _experience_level(xp)
    pinned_level = experience_profile.pinned_level if experience_profile else None
    avg_rating = float(aggregate[0]) if aggregate and aggregate[0] is not None else None
    unique_reviewers = int(verified_aggregate[1] or 0) if verified_aggregate else 0
    return {
        "id": seller.id, "telegram_id": seller.telegram_id,
        "shop_name": seller.shop_name, "description": seller.description or "",
        "shop_image_url": seller.shop_image_url or "", "status": seller.status,
        "rating": round(avg_rating, 2) if avg_rating is not None else None,
        "review_count": int(aggregate[1] or 0) if aggregate else 0,
        "unique_verified_reviewers": unique_reviewers,
        "verified_shop": bool(unique_reviewers >= 100 and avg_rating == 5.0),
        "follower_count": db.query(func.count(ShopSubscription.id)).filter(ShopSubscription.seller_id == seller.id).scalar() or 0,
        "xp": xp, "level": level, "level_color": _level_badge_color(level),
        "pinned_level": pinned_level,
        "pinned_level_color": _level_badge_color(pinned_level) if pinned_level is not None else None,
        "rank": rank_row["rank"] if rank_row else None,
        "rank_award": rank_row["award"] if rank_row else None,
        "completed_sales": rank_row["completed_sales"] if rank_row else 0,
        "reviews": reviews,
    }


@app.get("/api/sellers/ranking")
def public_seller_ranking(db: Session = Depends(get_db)):
    rows = _seller_ranking_rows(db)
    return {"items": rows[:100], "updated_at": datetime.now(timezone.utc)}


@app.get("/api/seller-profiles/{seller_profile_id}/public")
def public_seller_profile_by_id(seller_profile_id: int, db: Session = Depends(get_db)):
    seller = db.query(SellerProfile).filter_by(id=seller_profile_id, status="approved").first()
    if seller is None:
        raise HTTPException(status_code=404, detail="Магазин не найден или ещё не одобрен.")
    return _public_seller_profile_payload(seller, db)


@app.get("/api/sellers/{seller_telegram_id}")
def public_seller_profile(seller_telegram_id: int, db: Session = Depends(get_db)):
    seller = db.query(SellerProfile).filter_by(telegram_id=seller_telegram_id, status="approved").first()
    if seller is None:
        raise HTTPException(status_code=404, detail="Магазин не найден.")
    return _public_seller_profile_payload(seller, db)


@app.get("/api/sellers/{seller_telegram_id}/reviews")
def seller_reviews(seller_telegram_id: int, db: Session = Depends(get_db)):
    rows = db.query(MarketplaceReview, SafeDeal.status).outerjoin(
        SafeDeal, SafeDeal.id == MarketplaceReview.deal_id
    ).filter(MarketplaceReview.seller_telegram_id == seller_telegram_id).order_by(
        MarketplaceReview.id.desc()
    ).limit(100).all()
    aggregate = db.query(func.count(MarketplaceReview.id), func.avg(MarketplaceReview.rating)).filter(
        MarketplaceReview.seller_telegram_id == seller_telegram_id
    ).first()
    total = int(aggregate[0] or 0) if aggregate else 0
    reviews = []
    for review, deal_status in rows:
        buyer_credential = db.get(NexusCredential, review.buyer_telegram_id)
        buyer_user = db.get(MarketplaceUser, review.buyer_telegram_id)
        buyer_label = _public_member_name(db, review.buyer_telegram_id)
        reviews.append({"id": review.id, "deal_id": review.deal_id, "rating": review.rating,
                        "comment": review.comment, "buyer_label": buyer_label,
                        "buyer_avatar_url": buyer_user.avatar_url if buyer_user else "",
                        "created_at": review.created_at,
                        "verified_purchase": deal_status == "completed"})
    return {"seller_telegram_id": seller_telegram_id, "count": total,
            "average_rating": round(float(aggregate[1]), 2) if aggregate and aggregate[1] is not None else None,
            "reviews": reviews}


@app.get("/api/me/notifications")
def list_notifications(telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    rows = db.query(UserNotification).filter_by(account_id=telegram_user["id"]).order_by(UserNotification.id.desc()).limit(100).all()
    return {"unread": sum(1 for row in rows if row.read_at is None),
            "items": [{"id": n.id, "kind": n.kind, "title": n.title, "body": n.body,
                       "reference_type": n.reference_type, "reference_id": n.reference_id,
                       "read_at": n.read_at, "created_at": n.created_at} for n in rows]}


@app.post("/api/me/notifications/read-all")
def mark_all_notifications_read(telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    changed = db.query(UserNotification).filter_by(account_id=telegram_user["id"], read_at=None).update(
        {UserNotification.read_at: now}, synchronize_session=False)
    db.commit()
    return {"ok": True, "updated": int(changed)}


@app.post("/api/me/notifications/{notification_id}/read")
def mark_notification_read(notification_id: int, telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    row = db.query(UserNotification).filter_by(id=notification_id, account_id=telegram_user["id"]).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Уведомление не найдено.")
    if row.read_at is None:
        row.read_at = datetime.now(timezone.utc)
        db.commit()
    return {"ok": True}


@app.get("/api/admin/audit", dependencies=[Depends(require_admin)])
def admin_audit_logs(limit: int = Query(default=100, ge=1, le=300), db: Session = Depends(get_db)):
    rows = db.query(AdminAuditLog).order_by(AdminAuditLog.id.desc()).limit(limit).all()
    return [{"id": r.id, "admin_telegram_id": r.admin_telegram_id, "action": r.action,
             "target_type": r.target_type, "target_id": r.target_id, "details": r.details, "created_at": r.created_at} for r in rows]


# ---------------------------------------------------------------------------
# Payments intentionally remain disabled until a suitable provider is approved
# and a legally reviewed settlement/hold/payout flow is implemented.
# ---------------------------------------------------------------------------
@app.post("/api/payments/stars/invoice")
def create_stars_invoice():
    raise HTTPException(
        status_code=501,
        detail="Telegram Stars invoice integration is not configured yet.",
    )


@app.post("/api/payments/external/checkout")
def create_external_checkout():
    raise HTTPException(
        status_code=501,
        detail="External payment provider is not configured yet.",
    )


# ---------------------------------------------------------------------------
# NEXUSPLAY v11.0 additive features: levels, shop subscriptions, seller
# analytics and platform-wide promo-code quote previews.
# ---------------------------------------------------------------------------
@app.get("/api/users/{telegram_id}/public")
def public_member_profile(telegram_id: int, db: Session = Depends(get_db)):
    """Public participant card for chat identity links; never returns credentials or private contact data."""
    user = db.get(MarketplaceUser, telegram_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Профиль пользователя не найден.")
    credential = db.get(NexusCredential, telegram_id)
    nickname = credential.nickname if credential else (user.username or "")
    display_name = user.public_nickname or (user.first_name or "Пользователь NEXUS")
    role = db.query(AccountRole).filter_by(account_id=telegram_id, active=True).first()
    role_label = "АДМИН" if telegram_id in settings.owner_account_ids else ("МОДЕРАТОР" if role and role.role == "moderator" else None)
    rewards = [{"key": row.reward_key, "source": row.source, "granted_at": row.granted_at}
               for row in db.query(UserReward).filter_by(account_id=telegram_id).order_by(UserReward.granted_at.asc()).all()]
    experience = db.get(ExperienceProfile, telegram_id)
    xp = int(experience.xp if experience else 0)
    level, _, _ = _experience_level(xp)
    purchases = int(db.query(func.count(SafeDeal.id)).filter(
        SafeDeal.buyer_telegram_id == telegram_id, SafeDeal.status == "completed"
    ).scalar() or 0)
    sales = int(db.query(func.count(SafeDeal.id)).filter(
        SafeDeal.seller_telegram_id == telegram_id, SafeDeal.status == "completed"
    ).scalar() or 0)
    reviews_written = int(db.query(func.count(MarketplaceReview.id)).join(
        SafeDeal, SafeDeal.id == MarketplaceReview.deal_id
    ).filter(
        MarketplaceReview.buyer_telegram_id == telegram_id, SafeDeal.status == "completed"
    ).scalar() or 0)
    seller = db.query(SellerProfile).filter_by(telegram_id=telegram_id, status="approved").first()
    seller_summary = None
    if seller is not None:
        aggregate = db.query(
            func.avg(MarketplaceReview.rating),
            func.count(MarketplaceReview.id),
            func.count(func.distinct(MarketplaceReview.buyer_telegram_id)),
        ).join(SafeDeal, SafeDeal.id == MarketplaceReview.deal_id).filter(
            MarketplaceReview.seller_telegram_id == telegram_id, SafeDeal.status == "completed"
        ).first()
        average = float(aggregate[0]) if aggregate and aggregate[0] is not None else None
        review_count = int(aggregate[1] or 0) if aggregate else 0
        unique_reviewers = int(aggregate[2] or 0) if aggregate else 0
        rank = next((row for row in _seller_ranking_rows(db) if row["telegram_id"] == telegram_id), None)
        seller_summary = {
            "id": seller.id,
            "shop_name": seller.shop_name,
            "shop_image_url": seller.shop_image_url or "",
            "rating": round(average, 2) if average is not None else None,
            "review_count": review_count,
            "verified_shop": bool(unique_reviewers >= 100 and average == 5.0),
            "rank": rank["rank"] if rank else None,
        }
    return {
        "account_id": str(telegram_id),
        "nickname": nickname,
        "display_name": display_name,
        "bio": user.bio or "",
        "public_nickname": user.public_nickname or None,
        "role_label": role_label,
        "rewards": rewards,
        "avatar_url": user.avatar_url or "",
        "xp": xp,
        "level": level,
        "level_color": _level_badge_color(level),
        "completed_purchases": purchases,
        "completed_sales": sales,
        "reviews_written": reviews_written,
        "joined_at": user.created_at,
        "seller": seller_summary,
    }


@app.get("/api/experience/me")
def my_nexus_experience(telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    uid = telegram_user["id"]
    profile = db.get(ExperienceProfile, uid)
    xp = int(profile.xp if profile else 0)
    level, floor, next_floor = _experience_level(xp)
    badges = _ensure_level_badges(db, uid, level)
    purchases = db.query(func.count(SafeDeal.id)).filter(
        SafeDeal.buyer_telegram_id == uid, SafeDeal.status == "completed"
    ).scalar() or 0
    sales = db.query(func.count(SafeDeal.id)).filter(
        SafeDeal.seller_telegram_id == uid, SafeDeal.status == "completed"
    ).scalar() or 0
    review_count = db.query(func.count(MarketplaceReview.id)).join(
        SafeDeal, SafeDeal.id == MarketplaceReview.deal_id
    ).filter(MarketplaceReview.buyer_telegram_id == uid, SafeDeal.status == "completed").scalar() or 0
    achievements = []
    if purchases >= 1:
        achievements.append({"id": "first_purchase", "title": "Первая покупка", "description": "Завершена первая сделка как покупатель."})
    if sales >= 1:
        achievements.append({"id": "first_sale", "title": "Первая продажа", "description": "Завершена первая сделка как продавец."})
    if purchases >= 10:
        achievements.append({"id": "regular_buyer", "title": "Постоянный покупатель", "description": "Завершено 10 покупок."})
    if sales >= 10:
        achievements.append({"id": "trusted_seller", "title": "Опытный продавец", "description": "Завершено 10 продаж."})
    history = db.query(ExperienceTransaction).filter_by(account_id=uid).order_by(
        ExperienceTransaction.id.desc()
    ).limit(20).all()
    return {
        "xp": xp, "level": level, "level_floor": floor, "next_level_xp": next_floor,
        "progress_percent": 100 if next_floor is None else round((xp - floor) / max(1, next_floor - floor) * 100),
        "level_color": _level_badge_color(level), "pinned_level": profile.pinned_level if profile else None,
        "level_badges": [{"level": row.level, "color": _level_badge_color(row.level),
                          "title": "Королевский бриллиант" if row.level == 100 else f"Уровень {row.level}",
                          "icon": "💎" if row.level == 100 else "◆"} for row in badges],
        "completed_purchases": purchases, "completed_sales": sales, "reviews_written": review_count,
        "achievements": achievements,
        "history": [{"id": row.id, "xp_delta": row.xp_delta, "reason": row.reason,
                     "description": row.description, "created_at": row.created_at} for row in history],
    }


@app.post("/api/experience/me/pinned-badge")
def pin_nexus_level_badge(payload: dict, telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    level = payload.get("level")
    if not isinstance(level, int) or isinstance(level, bool) or not 0 <= level <= 100:
        raise HTTPException(status_code=422, detail="Выбери достигнутый уровень от 0 до 100.")
    uid = telegram_user["id"]
    profile = db.get(ExperienceProfile, uid)
    xp = int(profile.xp if profile else 0)
    current_level, _, _ = _experience_level(xp)
    _ensure_level_badges(db, uid, current_level)
    badge = db.query(ParticipantLevelBadge.id).filter_by(account_id=uid, level=level).first()
    if badge is None:
        raise HTTPException(status_code=403, detail="Можно закрепить только уже открытый значок уровня.")
    if profile is None:
        profile = ExperienceProfile(account_id=uid, xp=0)
        db.add(profile)
    profile.pinned_level = level
    db.commit()
    return {"ok": True, "pinned_level": level, "level_color": _level_badge_color(level)}


@app.get("/api/me/following")
def my_followed_shops(telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    rows = (db.query(ShopSubscription, SellerProfile)
            .join(SellerProfile, SellerProfile.id == ShopSubscription.seller_id)
            .filter(ShopSubscription.subscriber_id == telegram_user["id"], SellerProfile.status == "approved")
            .order_by(ShopSubscription.id.desc()).all())
    return [{"seller_id": seller.id, "shop_name": seller.shop_name, "description": seller.description or "",
             "shop_image_url": seller.shop_image_url or "",
             "follower_count": db.query(func.count(ShopSubscription.id)).filter(ShopSubscription.seller_id == seller.id).scalar() or 0}
            for _, seller in rows]


@app.post("/api/seller-profiles/{seller_profile_id}/subscribe")
def subscribe_to_shop(seller_profile_id: int, telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    seller = db.query(SellerProfile).filter_by(id=seller_profile_id, status="approved").first()
    if seller is None:
        raise HTTPException(status_code=404, detail="Магазин не найден или недоступен.")
    uid = telegram_user["id"]
    if uid == seller.telegram_id:
        raise HTTPException(status_code=400, detail="Нельзя подписаться на собственный магазин.")
    existing = db.query(ShopSubscription).filter_by(subscriber_id=uid, seller_id=seller.id).first()
    if existing is None:
        db.add(ShopSubscription(subscriber_id=uid, seller_id=seller.id))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
    count = db.query(func.count(ShopSubscription.id)).filter_by(seller_id=seller.id).scalar() or 0
    return {"subscribed": True, "follower_count": count}


@app.delete("/api/seller-profiles/{seller_profile_id}/subscribe")
def unsubscribe_from_shop(seller_profile_id: int, telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    seller = db.query(SellerProfile).filter_by(id=seller_profile_id, status="approved").first()
    if seller is None:
        raise HTTPException(status_code=404, detail="Магазин не найден или недоступен.")
    db.query(ShopSubscription).filter_by(subscriber_id=telegram_user["id"], seller_id=seller.id).delete()
    db.commit()
    count = db.query(func.count(ShopSubscription.id)).filter_by(seller_id=seller.id).scalar() or 0
    return {"subscribed": False, "follower_count": count}


@app.get("/api/seller/analytics")
def seller_analytics(days: int = Query(default=30, ge=7, le=90), telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    seller = _require_approved_seller(db, telegram_user["id"])
    since = datetime.now(timezone.utc) - timedelta(days=days)
    products = db.query(MarketplaceProduct).filter_by(seller_id=seller.id).order_by(MarketplaceProduct.view_count.desc()).all()
    product_ids = [p.id for p in products]
    base_deals = db.query(SafeDeal).filter(
        SafeDeal.seller_telegram_id == seller.telegram_id,
        SafeDeal.status == "completed",
        SafeDeal.created_at >= since,
    )
    completed_sales = base_deals.count()
    revenue_by_currency: dict[str, int] = {}
    for currency, amount in db.query(SafeDeal.currency, func.coalesce(func.sum(SafeDeal.amount_minor), 0)).filter(
        SafeDeal.seller_telegram_id == seller.telegram_id, SafeDeal.status == "completed", SafeDeal.created_at >= since
    ).group_by(SafeDeal.currency).all():
        revenue_by_currency[currency] = int(amount or 0)
    sales_by_product = dict(db.query(SafeDeal.product_id, func.count(SafeDeal.id)).filter(
        SafeDeal.seller_telegram_id == seller.telegram_id, SafeDeal.status == "completed", SafeDeal.created_at >= since
    ).group_by(SafeDeal.product_id).all()) if product_ids else {}
    views_total = sum(int(p.view_count or 0) for p in products)
    sales_total = sum(sales_by_product.values())
    product_stats = [{"id": p.id, "title": p.title, "views": int(p.view_count or 0),
                      "completed_sales": int(sales_by_product.get(p.id, 0)),
                      "active": bool(p.active), "moderation_status": p.moderation_status}
                     for p in products[:15]]
    return {"period_days": days, "products_count": len(products), "active_products_count": sum(1 for p in products if p.active),
            "completed_sales": completed_sales, "revenue_by_currency": revenue_by_currency,
            "total_product_views": views_total,
            "products": product_stats,
            "note": "Просмотры карточек накопительные за всё время; продажи и выручка ограничены выбранным периодом."}


class PlatformPromoCodeCreate(BaseModel):
    code: str = Field(min_length=3, max_length=24, pattern=r"^[A-Za-z0-9_-]+$")
    discount_percent: int = Field(ge=1, le=90)
    max_uses: int | None = Field(default=None, ge=1, le=1000000)
    expires_at: datetime | None = None

    @field_validator("code")
    @classmethod
    def normalize_platform_promo(cls, value: str) -> str:
        return value.strip().upper()


@app.get("/api/admin/promo-codes", dependencies=[Depends(require_owner)])
def list_platform_promo_codes(db: Session = Depends(get_db)):
    rows = db.query(PlatformPromoCode).order_by(PlatformPromoCode.id.desc()).all()
    return [{"id": row.id, "code": row.code, "discount_percent": row.discount_percent,
             "max_uses": row.max_uses, "uses_count": row.uses_count, "expires_at": row.expires_at,
             "is_active": row.is_active, "created_at": row.created_at} for row in rows]


@app.post("/api/admin/promo-codes", status_code=201, dependencies=[Depends(require_owner)])
def create_platform_promo_code(payload: PlatformPromoCodeCreate, db: Session = Depends(get_db)):
    expiry = payload.expires_at
    if expiry and expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=timezone.utc)
    if expiry and expiry <= datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Срок действия должен быть в будущем.")
    if db.query(PlatformPromoCode.id).filter_by(code=payload.code).first():
        raise HTTPException(status_code=409, detail="Такой промокод уже существует.")
    row = PlatformPromoCode(code=payload.code, discount_percent=payload.discount_percent,
                            max_uses=payload.max_uses, expires_at=expiry, is_active=True)
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Такой промокод уже существует.")
    db.refresh(row)
    return {"id": row.id, "code": row.code, "discount_percent": row.discount_percent,
            "max_uses": row.max_uses, "uses_count": row.uses_count, "expires_at": row.expires_at,
            "is_active": row.is_active, "created_at": row.created_at}


@app.delete("/api/admin/promo-codes/{promo_id}", dependencies=[Depends(require_owner)])
def disable_platform_promo_code(promo_id: int, db: Session = Depends(get_db)):
    row = db.get(PlatformPromoCode, promo_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Промокод не найден.")
    row.is_active = False
    db.commit()
    return {"ok": True, "is_active": False}


@app.post("/api/promo-codes/quote")
def quote_promo_code(payload: PromoQuoteRequest, telegram_user: dict = Depends(require_active_user), db: Session = Depends(get_db)):
    promo = db.query(PlatformPromoCode).filter_by(code=payload.code, is_active=True).first()
    if promo is None:
        raise HTTPException(status_code=404, detail="Промокод NEXUSPLAY не найден или отключён.")
    now = datetime.now(timezone.utc)
    expiry = promo.expires_at
    if expiry and expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=timezone.utc)
    if expiry and expiry <= now:
        raise HTTPException(status_code=409, detail="Срок действия промокода истёк.")
    if promo.max_uses is not None and promo.uses_count >= promo.max_uses:
        raise HTTPException(status_code=409, detail="Лимит использований промокода исчерпан.")
    subtotal = 0
    currency = None
    for item in payload.items:
        if item.source == "marketplace":
            product = db.query(MarketplaceProduct).options(joinedload(MarketplaceProduct.seller)).filter(
                MarketplaceProduct.id == item.product_id, MarketplaceProduct.active.is_(True),
                MarketplaceProduct.moderation_status == "approved").first()
            if product is None or product.seller.status != "approved":
                raise HTTPException(status_code=404, detail="Один из товаров больше недоступен.")
            if product.delivery_type == "automatic":
                available_stock = int(db.query(func.count(MarketplaceDeliveryItem.id)).filter_by(
                    product_id=product.id, status="available"
                ).scalar() or 0)
            else:
                available_stock = int(product.stock_quantity or 0)
            if item.quantity > available_stock:
                raise HTTPException(status_code=409, detail=f"Недостаточно остатка товара «{product.title}». Доступно: {available_stock} шт.")
            price, item_currency = product.price_minor, product.currency
        else:
            product = db.query(Product).filter_by(id=item.product_id, active=True).first()
            if product is None:
                raise HTTPException(status_code=404, detail="Один из официальных товаров больше недоступен.")
            available_stock = int(getattr(product, "stock_quantity", 1) or 0)
            if item.quantity > available_stock:
                raise HTTPException(status_code=409, detail=f"Недостаточно остатка официального товара «{product.title}». Доступно: {available_stock} шт.")
            price, item_currency = product.price_minor, product.currency
        if currency is not None and currency != item_currency:
            raise HTTPException(status_code=400, detail="Для одного промокода товары должны быть в одной валюте.")
        currency = item_currency
        subtotal += price * item.quantity
    discount = subtotal * promo.discount_percent // 100
    return {"code": promo.code, "discount_percent": promo.discount_percent, "currency": currency,
            "subtotal_minor": subtotal, "discount_minor": discount, "total_minor": subtotal - discount,
            "redemption_enabled": False,
            "message": "Промокод NEXUSPLAY проверен. Его списание будет окончательно подтверждено в платёжном оформлении."}
