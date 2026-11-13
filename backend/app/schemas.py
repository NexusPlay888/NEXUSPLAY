from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .brand_guard import validate_public_name


class ProductOut(BaseModel):
    id: int
    title: str
    category: str
    description: str
    purchase_conditions: str = ""
    delivery_method_details: str = ""
    fulfillment_time: str = ""
    seller_guarantees: str = ""
    return_policy: str = ""
    additional_instructions: str = ""
    product_type: str = "digital_key"
    product_details: str = "{}"
    price_minor: int
    currency: str
    image_url: str
    delivery_type: str
    stock_quantity: int = 1
    active: bool

    model_config = ConfigDict(from_attributes=True)


class ProductCreate(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    category: str = Field(min_length=2, max_length=40)
    description: str = Field(default="", max_length=5000)
    purchase_conditions: str = Field(default="", max_length=5000)
    delivery_method_details: str = Field(default="", max_length=3000)
    fulfillment_time: str = Field(default="", max_length=2000)
    seller_guarantees: str = Field(default="", max_length=3000)
    return_policy: str = Field(default="", max_length=3000)
    additional_instructions: str = Field(default="", max_length=3000)
    product_type: Literal["account", "account_topup", "digital_key", "gift_card", "service", "other"] = "digital_key"
    product_details: str = Field(default="{}", max_length=6000)
    price_minor: int = Field(ge=0)
    currency: str = Field(default="EUR", min_length=3, max_length=3)
    image_url: str = Field(default="", max_length=500)
    delivery_type: Literal["manual", "automatic"] = "manual"
    stock_quantity: int = Field(default=1, ge=0, le=100000)


class ProductUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=160)
    category: str | None = Field(default=None, min_length=2, max_length=40)
    description: str | None = Field(default=None, max_length=5000)
    purchase_conditions: str | None = Field(default=None, max_length=5000)
    delivery_method_details: str | None = Field(default=None, max_length=3000)
    fulfillment_time: str | None = Field(default=None, max_length=2000)
    seller_guarantees: str | None = Field(default=None, max_length=3000)
    return_policy: str | None = Field(default=None, max_length=3000)
    additional_instructions: str | None = Field(default=None, max_length=3000)
    product_type: Literal["account", "account_topup", "digital_key", "gift_card", "service", "other"] | None = None
    product_details: str | None = Field(default=None, max_length=6000)
    price_minor: int | None = Field(default=None, ge=0)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    image_url: str | None = Field(default=None, max_length=500)
    delivery_type: Literal["manual", "automatic"] | None = None
    stock_quantity: int | None = Field(default=None, ge=0, le=100000)
    active: bool | None = None


class SellerApply(BaseModel):
    shop_name: str = Field(min_length=2, max_length=80)
    description: str = Field(default="", max_length=2000)

    @field_validator("shop_name")
    @classmethod
    def validate_shop_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Название магазина должно содержать минимум 2 символа.")
        return validate_public_name(cleaned, "Название магазина")


class SellerProfileOut(BaseModel):
    id: int
    telegram_id: int
    shop_name: str
    description: str
    shop_image_url: str = ""
    status: Literal["pending", "approved", "rejected", "suspended"]
    created_at: datetime | None = None
    reviewed_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class CurrentUserOut(BaseModel):
    telegram_id: int
    account_id: str
    username: str | None = None
    first_name: str = ""
    avatar_url: str = ""
    public_nickname: str | None = None
    public_nickname_required: bool = False
    bio: str = ""
    seller: SellerProfileOut | None = None


class SellerStatusChange(BaseModel):
    status: Literal["approved", "rejected", "suspended"]


class SellerProfileAdminUpdate(BaseModel):
    shop_name: str | None = Field(default=None, min_length=2, max_length=80)
    description: str | None = Field(default=None, max_length=2000)

    @field_validator("shop_name")
    @classmethod
    def validate_admin_shop_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Название магазина должно содержать минимум 2 символа.")
        return validate_public_name(cleaned, "Название магазина")

    @field_validator("description")
    @classmethod
    def clean_admin_shop_description(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None


class MarketplaceProductCreate(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    category: str = Field(min_length=2, max_length=40)
    description: str = Field(default="", max_length=5000)
    purchase_conditions: str = Field(default="", max_length=5000)
    delivery_method_details: str = Field(default="", max_length=3000)
    fulfillment_time: str = Field(default="", max_length=2000)
    seller_guarantees: str = Field(default="", max_length=3000)
    return_policy: str = Field(default="", max_length=3000)
    additional_instructions: str = Field(default="", max_length=3000)
    product_type: Literal["account", "account_topup", "currency_topup", "digital_key", "gift_card", "service", "other"] = "digital_key"
    product_details: str = Field(default="{}", max_length=6000)
    price_minor: int = Field(gt=0)
    currency: str = Field(default="RUB", min_length=3, max_length=3)
    image_url: str = Field(default="", max_length=500)
    delivery_type: Literal["manual", "automatic"] = "manual"
    stock_quantity: int = Field(default=1, ge=1, le=100000)
    currency_code: str = Field(default="", max_length=3)
    currency_stock_minor: int = Field(default=0, ge=0, le=1000000000)
    currency_min_order_minor: int = Field(default=0, ge=0, le=1000000000)
    currency_markup_bps: int = Field(default=0, ge=0, le=10000)
    currency_unit_price_minor: int = Field(default=0, ge=0, le=1000000000)


class MarketplaceProductUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=160)
    category: str | None = Field(default=None, min_length=2, max_length=40)
    description: str | None = Field(default=None, max_length=5000)
    purchase_conditions: str | None = Field(default=None, max_length=5000)
    delivery_method_details: str | None = Field(default=None, max_length=3000)
    fulfillment_time: str | None = Field(default=None, max_length=2000)
    seller_guarantees: str | None = Field(default=None, max_length=3000)
    return_policy: str | None = Field(default=None, max_length=3000)
    additional_instructions: str | None = Field(default=None, max_length=3000)
    product_type: Literal["account", "account_topup", "digital_key", "gift_card", "service", "other"] | None = None
    product_details: str | None = Field(default=None, max_length=6000)
    price_minor: int | None = Field(default=None, gt=0)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    image_url: str | None = Field(default=None, max_length=500)
    delivery_type: Literal["manual", "automatic"] | None = None
    stock_quantity: int | None = Field(default=None, ge=0, le=100000)
    active: bool | None = None


class MarketplaceProductReview(BaseModel):
    moderation_status: Literal["approved", "rejected"]


class MarketplaceProductOut(BaseModel):
    id: int
    seller_id: int
    seller_shop_name: str
    seller_telegram_id: int | None = None
    seller_description: str = ""
    seller_shop_image_url: str = ""
    seller_rating: float | None = None
    seller_review_count: int = 0
    title: str
    category: str
    description: str
    purchase_conditions: str = ""
    delivery_method_details: str = ""
    fulfillment_time: str = ""
    seller_guarantees: str = ""
    return_policy: str = ""
    additional_instructions: str = ""
    product_type: str = "digital_key"
    product_details: str = "{}"
    price_minor: int
    currency: str
    image_url: str
    delivery_type: str
    stock_quantity: int = 1
    moderation_status: str
    active: bool
    created_at: datetime | None = None
    updated_at: datetime | None = None

    listing_mode: str = "fixed"
    currency_code: str = ""
    currency_stock_minor: int = 0
    currency_min_order_minor: int = 0
    currency_rate_micros: int = 0
    currency_markup_bps: int = 0
    currency_rate_updated_at: datetime | None = None
