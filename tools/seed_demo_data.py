#!/usr/bin/env python3
"""Загружает ДЕМО-товары в ЛОКАЛЬНУЮ базу, чтобы увидеть сайт с наполнением.

Только для разработки. Запускать из любой папки: python tools/seed_demo_data.py --yes
Если в базе уже есть товары, скрипт ничего не делает.
"""
import os
import pathlib
import sys

if "--yes" not in sys.argv:
    print("Это добавит демо-товары в локальную базу. Повторите с флагом --yes, если уверены.")
    raise SystemExit(1)

backend = pathlib.Path(__file__).resolve().parent.parent / "backend"
os.chdir(backend)              # sqlite:///./dark-market.db указывает на backend/
sys.path.insert(0, str(backend))

from app.db import SessionLocal, engine  # noqa: E402
from app.models import Base, MarketplaceProduct, MarketplaceUser, SellerProfile  # noqa: E402

Base.metadata.create_all(bind=engine)
db = SessionLocal()
if db.query(MarketplaceProduct).count():
    print("В базе уже есть товары — демо-данные не добавлены.")
    raise SystemExit(0)

sellers = []
for i, (nick, shop) in enumerate([("alex", "GameVault"), ("nika", "KeyStore 24"), ("mark", "SteamHub Pro")]):
    user = MarketplaceUser(telegram_id=910000 + i, username=nick, first_name=nick.title(),
                           public_nickname=nick.title() + "Demo", public_nickname_normalized=nick + "demo")
    db.add(user)
    db.flush()
    profile = SellerProfile(telegram_id=user.telegram_id, shop_name=shop,
                            description="Быстрая выдача, гарантия на все товары", status="approved")
    db.add(profile)
    db.flush()
    sellers.append(profile)

items = [
    ("Cyberpunk 2077 — Steam ключ", "gaming", "digital_key", 129900, "Лицензионный ключ активации для Steam."),
    ("Elden Ring — Steam ключ", "gaming", "digital_key", 249900, "Ключ активации Steam, мгновенная выдача."),
    ("Robux 1000 — пополнение", "gaming", "currency_topup", 89000, "Пополнение Robux на ваш аккаунт Roblox."),
    ("V-Bucks 2800 Fortnite", "gaming", "currency_topup", 159000, "Пополнение V-Bucks без входа в аккаунт."),
    ("CS2 Prime Status", "gaming", "account", 99000, "Аккаунт Steam с Prime-статусом."),
    ("Spotify Premium 12 мес.", "subscriptions", "digital_key", 219000, "Подписка на 12 месяцев на ваш аккаунт."),
    ("Windows 11 Pro — ключ", "software", "digital_key", 69000, "Цифровой ключ, бессрочная лицензия."),
    ("Discord Nitro 1 мес.", "subscriptions", "digital_key", 54900, "Подарочная ссылка Nitro на 1 месяц."),
]
for n, (title, cat, ptype, price, descr) in enumerate(items):
    db.add(MarketplaceProduct(seller_id=sellers[n % 3].id, title=title, category=cat, product_type=ptype,
                              price_minor=price, description=descr, stock_quantity=5 + n,
                              moderation_status="approved", active=True, delivery_type="manual"))
db.commit()
print(f"Готово: добавлено демо-товаров — {len(items)}.")
