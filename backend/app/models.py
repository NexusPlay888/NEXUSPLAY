from datetime import datetime, timezone

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


class Product(Base):
    """Legacy owner-managed catalog kept for backward compatibility."""

    __tablename__ = "products"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(160))
    category: Mapped[str] = mapped_column(String(40))
    description: Mapped[str] = mapped_column(Text, default="")
    purchase_conditions: Mapped[str] = mapped_column(Text, default="", nullable=False)
    delivery_method_details: Mapped[str] = mapped_column(Text, default="", nullable=False)
    fulfillment_time: Mapped[str] = mapped_column(Text, default="", nullable=False)
    seller_guarantees: Mapped[str] = mapped_column(Text, default="", nullable=False)
    return_policy: Mapped[str] = mapped_column(Text, default="", nullable=False)
    additional_instructions: Mapped[str] = mapped_column(Text, default="", nullable=False)
    product_type: Mapped[str] = mapped_column(String(32), default="digital_key", nullable=False)
    product_details: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    price_minor: Mapped[int] = mapped_column(Integer)  # kopecks/cents
    currency: Mapped[str] = mapped_column(String(3), default="EUR")
    image_url: Mapped[str] = mapped_column(String(500), default="")
    delivery_type: Mapped[str] = mapped_column(String(20), default="manual")
    # NEXUS Official inventory. Existing products are migrated conservatively to one unit.
    stock_quantity: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class MarketplaceUser(Base):
    """A NEXUS account profile with a separate immutable public display nickname."""

    __tablename__ = "marketplace_users"
    __table_args__ = (Index("uq_marketplace_users_public_nickname_normalized", "public_nickname_normalized", unique=True),)

    telegram_id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    username: Mapped[str | None] = mapped_column(String(64), nullable=True)
    first_name: Mapped[str] = mapped_column(String(128), default="")
    last_name: Mapped[str | None] = mapped_column(String(128), nullable=True)
    avatar_url: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    public_nickname: Mapped[str | None] = mapped_column(String(20), nullable=True)
    public_nickname_normalized: Mapped[str | None] = mapped_column(String(20), nullable=True)
    bio: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    seller_profile: Mapped["SellerProfile | None"] = relationship(
        back_populates="user", uselist=False
    )


class SellerProfile(Base):
    """Seller application and public shop profile."""

    __tablename__ = "seller_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    telegram_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("marketplace_users.telegram_id", ondelete="CASCADE"),
        unique=True,
        index=True,
    )
    shop_name: Mapped[str] = mapped_column(String(80), unique=True, index=True)
    description: Mapped[str] = mapped_column(Text, default="")
    shop_image_url: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), default="pending", index=True
    )  # pending, approved, rejected, suspended
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    user: Mapped[MarketplaceUser] = relationship(back_populates="seller_profile")
    products: Mapped[list["MarketplaceProduct"]] = relationship(
        back_populates="seller", cascade="all, delete-orphan"
    )


class MarketplaceProduct(Base):
    """A seller listing which must pass moderator review before publication."""

    __tablename__ = "marketplace_products"
    __table_args__ = (
        Index("ix_marketplace_products_public", "moderation_status", "active"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    seller_id: Mapped[int] = mapped_column(
        ForeignKey("seller_profiles.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(160))
    category: Mapped[str] = mapped_column(String(40))
    description: Mapped[str] = mapped_column(Text, default="")
    purchase_conditions: Mapped[str] = mapped_column(Text, default="", nullable=False)
    delivery_method_details: Mapped[str] = mapped_column(Text, default="", nullable=False)
    fulfillment_time: Mapped[str] = mapped_column(Text, default="", nullable=False)
    seller_guarantees: Mapped[str] = mapped_column(Text, default="", nullable=False)
    return_policy: Mapped[str] = mapped_column(Text, default="", nullable=False)
    additional_instructions: Mapped[str] = mapped_column(Text, default="", nullable=False)
    product_type: Mapped[str] = mapped_column(String(32), default="digital_key", nullable=False)
    product_details: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    price_minor: Mapped[int] = mapped_column(Integer)
    currency: Mapped[str] = mapped_column(String(3), default="RUB")
    image_url: Mapped[str] = mapped_column(String(500), default="")
    delivery_type: Mapped[str] = mapped_column(String(20), default="manual")
    # Available manual units. Automatic delivery stock is counted from MarketplaceDeliveryItem.
    stock_quantity: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    moderation_status: Mapped[str] = mapped_column(
        String(20), default="pending", index=True
    )  # pending, approved, rejected
    active: Mapped[bool] = mapped_column(Boolean, default=False)
    view_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    listing_mode: Mapped[str] = mapped_column(String(24), default="fixed", nullable=False)
    currency_code: Mapped[str] = mapped_column(String(3), default="", nullable=False)
    currency_stock_minor: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    currency_unit_price_minor: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    currency_min_order_minor: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    currency_rate_micros: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    currency_markup_bps: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    currency_rate_updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    seller: Mapped[SellerProfile] = relationship(back_populates="products")


class ProductConversation(Base):
    """Private pre-sale conversation between one buyer and a marketplace seller."""
    __tablename__ = "product_conversations"
    __table_args__ = (
        Index("uq_product_conversation_buyer_product", "buyer_telegram_id", "product_id", unique=True),
        Index("ix_product_conversations_seller_updated", "seller_telegram_id", "updated_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="CASCADE"), nullable=False, index=True
    )
    buyer_telegram_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("marketplace_users.telegram_id", ondelete="CASCADE"), nullable=False, index=True
    )
    seller_telegram_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("marketplace_users.telegram_id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )
    buyer_last_read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    seller_last_read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    buyer_last_read_message_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    seller_last_read_message_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    report_status: Mapped[str] = mapped_column(String(20), default="none", nullable=False, index=True)
    report_reason: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    reported_by: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    reported_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    report_closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    product: Mapped["MarketplaceProduct"] = relationship()
    messages: Mapped[list["ProductChatMessage"]] = relationship(
        back_populates="conversation", cascade="all, delete-orphan", order_by="ProductChatMessage.id"
    )


class ProductChatMessage(Base):
    """Text message in a private buyer/seller product conversation."""
    __tablename__ = "product_chat_messages"
    __table_args__ = (
        Index("ix_product_chat_messages_conversation_created", "conversation_id", "created_at"),
        Index("ix_product_chat_messages_author_created", "author_telegram_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    conversation_id: Mapped[int] = mapped_column(
        ForeignKey("product_conversations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    author_telegram_id: Mapped[int] = mapped_column(BigInteger, nullable=False, index=True)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    conversation: Mapped[ProductConversation] = relationship(back_populates="messages")


class SafeDeal(Base):
    """Safe-deal workflow. Payment is considered paid only after trusted provider confirmation."""

    __tablename__ = "safe_deals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("marketplace_products.id"), index=True)
    buyer_telegram_id: Mapped[int] = mapped_column(BigInteger, index=True)
    seller_telegram_id: Mapped[int] = mapped_column(BigInteger, index=True)
    amount_minor: Mapped[int] = mapped_column(Integer)
    currency: Mapped[str] = mapped_column(String(3), default="RUB")
    currency_amount_minor: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="awaiting_payment", index=True)
    # awaiting_payment, paid, delivered, completed, disputed, refunded
    payment_provider: Mapped[str | None] = mapped_column(String(40), nullable=True)
    provider_payment_id: Mapped[str | None] = mapped_column(String(160), nullable=True, unique=True)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    release_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    dispute_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    resolution: Mapped[str | None] = mapped_column(String(20), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SafeDealMessage(Base):
    __tablename__ = "safe_deal_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    deal_id: Mapped[int] = mapped_column(ForeignKey("safe_deals.id", ondelete="CASCADE"), index=True)
    author_telegram_id: Mapped[int] = mapped_column(BigInteger, index=True)
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())




class MarketplaceDeliveryItem(Base):
    """One seller-provided digital payload, available for exactly one paid order."""
    __tablename__ = "marketplace_delivery_items"
    __table_args__ = (Index("ix_delivery_items_product_status", "product_id", "status"),
                      Index("uq_delivery_items_deal", "deal_id", unique=True))
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("marketplace_products.id", ondelete="CASCADE"), nullable=False, index=True)
    payload: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="available", nullable=False, index=True)
    deal_id: Mapped[int | None] = mapped_column(ForeignKey("safe_deals.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class UserModeration(Base):
    """Administrative restrictions for a Telegram marketplace account."""

    __tablename__ = "user_moderation"

    telegram_id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    is_banned: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    blocked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reason: Mapped[str | None] = mapped_column(String(500), nullable=True)
    moderated_by: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class AccountFundsControl(Base):
    """Owner-controlled payout hold for an account. Does not alter or confiscate balances."""
    __tablename__ = "account_funds_control"

    account_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("marketplace_users.telegram_id", ondelete="CASCADE"),
        primary_key=True,
    )
    is_frozen: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    reason: Mapped[str | None] = mapped_column(String(500), nullable=True)
    frozen_by: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    frozen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class AuthIdentity(Base):
    """A verified external identity manually linked to a NEXUS account."""

    __tablename__ = "auth_identities"
    __table_args__ = (
        Index("uq_auth_identity_provider_subject", "provider", "provider_subject", unique=True),
        Index("ix_auth_identity_account_id", "account_id"),
        Index("uq_auth_identity_telegram_user_id", "telegram_user_id", unique=True),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    provider: Mapped[str] = mapped_column(String(20), nullable=False)
    provider_subject: Mapped[str] = mapped_column(String(255), nullable=False)
    account_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("marketplace_users.telegram_id", ondelete="CASCADE"),
        nullable=False,
    )
    telegram_user_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    email: Mapped[str | None] = mapped_column(String(320), nullable=True)
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    display_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class OAuthLoginState(Base):
    """Short-lived, one-use OAuth state and PKCE verifier."""

    __tablename__ = "oauth_login_states"

    state: Mapped[str] = mapped_column(String(128), primary_key=True)
    provider: Mapped[str] = mapped_column(String(20), nullable=False)
    code_verifier: Mapped[str] = mapped_column(String(128), nullable=False)
    nonce: Mapped[str] = mapped_column(String(128), nullable=False)
    account_id: Mapped[int | None] = mapped_column(
        BigInteger,
        ForeignKey("marketplace_users.telegram_id", ondelete="CASCADE"),
        nullable=True,
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class NexusCredential(Base):
    """NEXUS ID credentials. A provider identity must be verified before this row can be created."""

    __tablename__ = "nexus_credentials"
    __table_args__ = (
        Index("uq_nexus_credentials_nickname_normalized", "nickname_normalized", unique=True),
    )

    account_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("marketplace_users.telegram_id", ondelete="CASCADE"), primary_key=True
    )
    nickname: Mapped[str] = mapped_column(String(24), nullable=False)
    nickname_normalized: Mapped[str] = mapped_column(String(24), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(256), nullable=False)
    session_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    email_2fa_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    password_changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class AuthRateLimit(Base):
    """Persistent rate-limit bucket for password sign-in and recovery endpoints."""

    __tablename__ = "auth_rate_limits"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    window_started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    blocked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ConsumedAuthToken(Base):
    """One-time onboarding/reset JWT use registry to prevent replay."""

    __tablename__ = "consumed_auth_tokens"

    jti: Mapped[str] = mapped_column(String(64), primary_key=True)
    purpose: Mapped[str] = mapped_column(String(40), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    consumed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class GoogleAuthNonce(Base):
    """Server-issued, single-use nonce bound to a specific Google auth action."""

    __tablename__ = "google_auth_nonces"

    nonce: Mapped[str] = mapped_column(String(128), primary_key=True)
    purpose: Mapped[str] = mapped_column(String(20), nullable=False)
    account_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class EmailTwoFactorChallenge(Base):
    """One-use email OTP challenge for NEXUS ID password sign-in."""
    __tablename__ = "email_two_factor_challenges"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    account_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("marketplace_users.telegram_id", ondelete="CASCADE"), nullable=False, index=True)
    code_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class MarketplaceReview(Base):
    """One buyer review per completed Safe Deal."""
    __tablename__ = "marketplace_reviews"
    __table_args__ = (
        Index("uq_marketplace_review_deal", "deal_id", unique=True),
        Index("ix_marketplace_review_seller_created", "seller_telegram_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    deal_id: Mapped[int] = mapped_column(ForeignKey("safe_deals.id", ondelete="CASCADE"), nullable=False)
    buyer_telegram_id: Mapped[int] = mapped_column(BigInteger, nullable=False, index=True)
    seller_telegram_id: Mapped[int] = mapped_column(BigInteger, nullable=False, index=True)
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    comment: Mapped[str] = mapped_column(String(1200), default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class WishlistItem(Base):
    """Account-owned favorite item, namespaced by catalog source."""
    __tablename__ = "wishlist_items"
    __table_args__ = (Index("uq_wishlist_account_product", "account_id", "source", "product_id", unique=True),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("marketplace_users.telegram_id", ondelete="CASCADE"), index=True)
    source: Mapped[str] = mapped_column(String(20), nullable=False)
    product_id: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class UserNotification(Base):
    """In-app notification owned by a single NEXUS account."""
    __tablename__ = "user_notifications"
    __table_args__ = (Index("ix_user_notifications_account_created", "account_id", "created_at"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("marketplace_users.telegram_id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(32), default="system", nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    body: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    reference_type: Mapped[str | None] = mapped_column(String(32), nullable=True)
    reference_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class AdminAuditLog(Base):
    """Append-only record of privileged actions for investigation."""
    __tablename__ = "admin_audit_logs"
    __table_args__ = (Index("ix_admin_audit_created", "created_at"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    admin_telegram_id: Mapped[int] = mapped_column(BigInteger, nullable=False, index=True)
    action: Mapped[str] = mapped_column(String(64), nullable=False)
    target_type: Mapped[str] = mapped_column(String(40), nullable=False)
    target_id: Mapped[str] = mapped_column(String(120), nullable=False)
    details: Mapped[str] = mapped_column(String(1000), default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class AccountRole(Base):
    """Database-backed moderator grant. Owner status is never stored here."""
    __tablename__ = "account_roles"

    account_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("marketplace_users.telegram_id", ondelete="CASCADE"), primary_key=True
    )
    role: Mapped[str] = mapped_column(String(20), default="moderator", nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)
    granted_by: Mapped[int] = mapped_column(BigInteger, nullable=False)
    granted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

class ExperienceProfile(Base):
    """Persistent NEXUS Levels experience total and the participant's pinned level badge."""
    __tablename__ = "experience_profiles"

    account_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("marketplace_users.telegram_id", ondelete="CASCADE"), primary_key=True
    )
    xp: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    pinned_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class ExperienceTransaction(Base):
    """Append-only XP ledger. Unique reference keys prevent duplicate awards."""
    __tablename__ = "experience_transactions"
    __table_args__ = (
        Index("uq_experience_transaction_reference", "reference_key", unique=True),
        Index("ix_experience_transaction_account_created", "account_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("marketplace_users.telegram_id", ondelete="CASCADE"), index=True
    )
    xp_delta: Mapped[int] = mapped_column(Integer, nullable=False)
    reason: Mapped[str] = mapped_column(String(40), nullable=False)
    reference_key: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(String(240), default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class ParticipantLevelBadge(Base):
    """A permanent public achievement unlocked for each reached NEXUS level."""
    __tablename__ = "participant_level_badges"
    __table_args__ = (Index("uq_participant_level_badge", "account_id", "level", unique=True),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("marketplace_users.telegram_id", ondelete="CASCADE"), nullable=False, index=True
    )
    level: Mapped[int] = mapped_column(Integer, nullable=False)
    unlocked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class ShopSubscription(Base):
    """A marketplace account following an approved seller shop."""
    __tablename__ = "shop_subscriptions"
    __table_args__ = (
        Index("uq_shop_subscription_subscriber_seller", "subscriber_id", "seller_id", unique=True),
        Index("ix_shop_subscription_seller", "seller_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    subscriber_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("marketplace_users.telegram_id", ondelete="CASCADE"), nullable=False, index=True
    )
    seller_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("seller_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class PlatformPromoCode(Base):
    """Platform-wide promo code managed only by the NEXUS owner."""
    __tablename__ = "platform_promo_codes"
    __table_args__ = (Index("uq_platform_promo_code", "code", unique=True),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    code: Mapped[str] = mapped_column(String(24), nullable=False)
    discount_percent: Mapped[int] = mapped_column(Integer, nullable=False)
    max_uses: Mapped[int | None] = mapped_column(Integer, nullable=True)
    uses_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)




class PlatformCommissionSettings(Base):
    """Owner-managed commission rates, stored as basis points."""
    __tablename__ = "platform_commission_settings"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    deal_rate_bps: Mapped[int] = mapped_column(Integer, default=500, nullable=False)
    steam_rate_bps: Mapped[int] = mapped_column(Integer, default=500, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class PlatformCommission(Base):
    """Immutable idempotent ledger entry; unique source prevents duplicate accrual."""
    __tablename__ = "platform_commissions"
    __table_args__ = (Index("uq_platform_commission_source", "source_type", "source_id", unique=True),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    source_type: Mapped[str] = mapped_column(String(24), nullable=False)
    source_id: Mapped[str] = mapped_column(String(80), nullable=False)
    gross_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    commission_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    rate_bps: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="accrued", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class SteamTopupOrder(Base):
    """Steam top-up order record. Fulfilment requires a configured external supplier."""
    __tablename__ = "steam_topup_orders"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    buyer_telegram_id: Mapped[int] = mapped_column(BigInteger, index=True, nullable=False)
    steam_login: Mapped[str] = mapped_column(String(128), nullable=False)
    region: Mapped[str] = mapped_column(String(32), nullable=False)
    amount_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    supplier_cost_minor: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    platform_commission_minor: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    commission_rate_bps: Mapped[int] = mapped_column(Integer, nullable=False, default=500)
    promo_code_id: Mapped[int | None] = mapped_column(ForeignKey("platform_promo_codes.id"), nullable=True)
    promo_discount_minor: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), default="RUB", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="awaiting_payment", nullable=False)
    provider_order_id: Mapped[str | None] = mapped_column(String(160), unique=True, nullable=True)
    payment_reference: Mapped[str | None] = mapped_column(String(160), unique=True, nullable=True)
    supplier_quote_id: Mapped[str | None] = mapped_column(String(160), nullable=True)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class UserReward(Base):
    """Reward entitlement scaffold; concrete quests and visual reward catalog are intentionally future work."""
    __tablename__ = "user_rewards"
    __table_args__ = (Index("uq_user_reward_account_key", "account_id", "reward_key", unique=True),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("marketplace_users.telegram_id", ondelete="CASCADE"), nullable=False, index=True
    )
    reward_key: Mapped[str] = mapped_column(String(64), nullable=False)
    source: Mapped[str] = mapped_column(String(32), default="achievement", nullable=False)
    granted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
