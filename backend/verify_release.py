"""Run isolated NEXUSPLAY backend regression smoke checks; does not use the live project database."""
import os, sys, tempfile
from pathlib import Path
from datetime import datetime, timezone

work = Path(tempfile.mkdtemp(prefix='nexusplay-regression-'))
os.environ['DATABASE_URL'] = f"sqlite:///{work/'smoke.db'}"
os.environ.setdefault('AUTH_SECRET_KEY','test-only-secret')
sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.config import settings
from sqlalchemy.engine import make_url

_test_db_url = make_url(settings.database_url)
if (
    _test_db_url.get_backend_name() != "sqlite"
    or "nexusplay-regression-" not in (_test_db_url.database or "")
):
    raise RuntimeError(
        "SAFETY STOP: refusing to run against a non-temporary test database"
    )

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from app import main as m
from app.db import engine, Base
from app.models import (MarketplaceUser, SellerProfile, MarketplaceProduct, ProductConversation,
                        ProductChatMessage, SafeDeal, MarketplaceReview, ExperienceProfile,
                        ExperienceTransaction, Product, PlatformPromoCode)
from app.brand_guard import contains_reserved_nexus, validate_public_name

# Fresh disposable test database only.
Base.metadata.drop_all(bind=engine)
Base.metadata.create_all(bind=engine)
client = TestClient(m.app)

def add_user(db, uid, name):
    row = MarketplaceUser(telegram_id=uid, username=name.lower(), first_name=name)
    db.add(row); db.flush(); return row

def add_seller(db, uid, shop):
    add_user(db, uid, shop)
    row = SellerProfile(telegram_id=uid, shop_name=shop, description='Test shop', status='approved')
    db.add(row); db.flush(); return row

def add_product(db, seller, **kwargs):
    data = dict(seller_id=seller.id, title='Test listing', category='digital', description='test',
                price_minor=500, currency='RUB', product_type='digital_key', active=True,
                moderation_status='approved')
    data.update(kwargs)
    row = MarketplaceProduct(**data); db.add(row); db.flush(); return row

def add_deal(db, product, buyer, seller, status='completed'):
    row = SafeDeal(product_id=product.id, buyer_telegram_id=buyer, seller_telegram_id=seller,
                   amount_minor=500, currency='RUB', status=status,
                   completed_at=datetime.now(timezone.utc) if status == 'completed' else None)
    db.add(row); db.flush(); return row

with Session(engine) as db:
    seller = add_seller(db, 100, 'SellerOne')
    buyer = add_user(db, 200, 'BuyerOne')
    other_seller = add_seller(db, 300, 'SellerTwo')
    third_seller = add_seller(db, 400, 'SellerThree')
    topup = add_product(db, seller, title='Currency offer', product_type='account_topup',
        listing_mode='currency_exchange', currency_code='USD', currency_stock_minor=5000,
        currency_unit_price_minor=125, currency_min_order_minor=1000, price_minor=125)
    normal = add_product(db, seller, title='Regular digital key')
    unique_stock = add_product(db, seller, title='Unique account', stock_quantity=1)
    official_product = Product(title='NEXUS Official unique account', category='digital', description='Official stock test',
        price_minor=900, currency='RUB', image_url='', delivery_type='manual', stock_quantity=1, active=True)
    official_promo = PlatformPromoCode(code='OFFICIAL-STOCK', discount_percent=10, max_uses=None, uses_count=0, is_active=True)
    db.add(official_product); db.add(official_promo); db.flush()
    other_product = add_product(db, other_seller, title='Another shop item')
    deal1 = add_deal(db, normal, 200, 100, 'completed')
    deal2 = add_deal(db, normal, 200, 100, 'completed')
    deal3 = add_deal(db, other_product, 200, 300, 'completed')
    deal_pending = add_deal(db, other_product, 200, 300, 'delivered')
    convo = ProductConversation(product_id=normal.id, buyer_telegram_id=200, seller_telegram_id=100)
    db.add(convo); db.flush()
    first_msg = ProductChatMessage(conversation_id=convo.id, author_telegram_id=100, body='hello')
    db.add(first_msg); db.commit()
    ids = {'topup':topup.id, 'normal':normal.id, 'unique_stock':unique_stock.id, 'official_product':official_product.id, 'conversation':convo.id,
           'deal1':deal1.id, 'deal2':deal2.id, 'deal3':deal3.id, 'pending':deal_pending.id}

# Public profile API: public values present, secrets absent.
r = client.get('/api/users/200/public')
assert r.status_code == 200, r.text
profile = r.json()
assert profile['account_id'] == '200' and profile['completed_purchases'] == 3
assert 'password_hash' not in profile and 'email' not in profile
assert client.get('/api/users/999999/public').status_code == 404

# Currency minimum enforced for both quote and order.
r = client.post(f"/api/marketplace/products/{ids['topup']}/currency-quote", json={'amount_minor':999})
assert r.status_code == 422, r.text
r = client.post(f"/api/marketplace/products/{ids['topup']}/currency-quote", json={'amount_minor':1000})
assert r.status_code == 200, r.text
assert r.json()['amount_minor'] == 1000
with Session(engine) as db:
    topup_product = db.get(MarketplaceProduct, ids['topup'])
    topup_product.currency_min_order_minor = 0
    db.commit()
r = client.post(f"/api/marketplace/products/{ids['topup']}/currency-quote", json={'amount_minor':1000})
assert r.status_code == 422, r.text
with Session(engine) as db:
    topup_product = db.get(MarketplaceProduct, ids['topup'])
    topup_product.currency_min_order_minor = 1000
    db.commit()
m.app.dependency_overrides[m.require_active_user] = lambda: {'id':200, 'username':'buyerone', 'first_name':'BuyerOne'}
r = client.post(f"/api/marketplace/products/{ids['topup']}/currency-order", json={'amount_minor':999})
assert r.status_code == 422, r.text
r = client.post(f"/api/marketplace/products/{ids['topup']}/currency-order", json={'amount_minor':1000})
assert r.status_code == 201, r.text

# Chat read markers and message-author identity.
r = client.get('/api/me/conversations')
assert r.status_code == 200, r.text
convo = next(row for row in r.json() if row['id'] == ids['conversation'])
assert convo['unread_count'] == 1, convo
r = client.get(f"/api/conversations/{ids['conversation']}/messages")
assert r.status_code == 200 and r.json()[0]['author_telegram_id'] == '100', r.text
r = client.get('/api/me/conversations')
convo = next(row for row in r.json() if row['id'] == ids['conversation'])
assert convo['unread_count'] == 0, convo
with Session(engine) as db:
    db.add(ProductChatMessage(conversation_id=ids['conversation'], author_telegram_id=100, body='second'))
    db.commit()
r = client.get('/api/me/conversations')
convo = next(row for row in r.json() if row['id'] == ids['conversation'])
assert convo['unread_count'] == 1, convo

# A seller cannot create a chat with their own listing.
m.app.dependency_overrides[m.require_active_user] = lambda: {'id':100, 'username':'sellerone', 'first_name':'SellerOne'}
r = client.post(f"/api/marketplace/products/{ids['normal']}/conversation")
assert r.status_code == 400 and 'самим собой' in r.text, r.text


# Manual inventory: the last unit can be reserved once, a second buyer/order is rejected,
# and a seller can replenish stock without sending an otherwise approved listing back to moderation.
m.app.dependency_overrides[m.require_active_user] = lambda: {'id':200, 'username':'buyerone', 'first_name':'BuyerOne'}
r = client.post(f"/api/deals?product_id={ids['unique_stock']}")
assert r.status_code == 200, r.text
with Session(engine) as db:
    unique = db.get(MarketplaceProduct, ids['unique_stock'])
    assert unique.stock_quantity == 0
r = client.post(f"/api/deals?product_id={ids['unique_stock']}")
assert r.status_code == 409, r.text
m.app.dependency_overrides[m.require_active_user] = lambda: {'id':100, 'username':'sellerone', 'first_name':'SellerOne'}
r = client.patch(f"/api/seller/products/{ids['unique_stock']}", json={'stock_quantity':1})
assert r.status_code == 200, r.text
assert r.json()['stock_quantity'] == 1 and r.json()['active'] is True and r.json()['moderation_status'] == 'approved', r.text
m.app.dependency_overrides[m.require_active_user] = lambda: {'id':200, 'username':'buyerone', 'first_name':'BuyerOne'}
r = client.post(f"/api/deals?product_id={ids['unique_stock']}")
assert r.status_code == 200, r.text
with Session(engine) as db:
    unique = db.get(MarketplaceProduct, ids['unique_stock'])
    assert unique.stock_quantity == 0

# NEXUS Official inventory is editable by an administrator and enforced by the server quote API.
m.app.dependency_overrides[m.require_admin] = lambda: {'id':999, 'username':'nexusowner', 'first_name':'NEXUS Owner'}
r = client.patch(f"/api/products/{ids['official_product']}", json={'stock_quantity':0})
assert r.status_code == 200 and r.json()['stock_quantity'] == 0, r.text
r = client.patch(f"/api/products/{ids['official_product']}", json={'stock_quantity':1})
assert r.status_code == 200 and r.json()['stock_quantity'] == 1, r.text
r = client.get('/api/products')
assert r.status_code == 200, r.text
official_listed = next(row for row in r.json() if row['id'] == ids['official_product'])
assert official_listed['stock_quantity'] == 1, official_listed
m.app.dependency_overrides[m.require_active_user] = lambda: {'id':200, 'username':'buyerone', 'first_name':'BuyerOne'}
r = client.post('/api/promo-codes/quote', json={'code':'OFFICIAL-STOCK', 'items':[{'source':'store', 'product_id':ids['official_product'], 'quantity':2}]})
assert r.status_code == 409, r.text
m.app.dependency_overrides[m.require_admin] = lambda: {'id':999, 'username':'nexusowner', 'first_name':'NEXUS Owner'}
r = client.patch(f"/api/products/{ids['official_product']}", json={'stock_quantity':2})
assert r.status_code == 200 and r.json()['stock_quantity'] == 2, r.text
m.app.dependency_overrides[m.require_active_user] = lambda: {'id':200, 'username':'buyerone', 'first_name':'BuyerOne'}
r = client.post('/api/promo-codes/quote', json={'code':'OFFICIAL-STOCK', 'items':[{'source':'store', 'product_id':ids['official_product'], 'quantity':2}]})
assert r.status_code == 200 and r.json()['subtotal_minor'] == 1800, r.text

# Reviews: completed deal only, one per deal, 24h cooldown per buyer/store; another store remains reviewable.
m.app.dependency_overrides[m.require_active_user] = lambda: {'id':200, 'username':'buyerone', 'first_name':'BuyerOne'}
r = client.post(f"/api/deals/{ids['deal1']}/review", json={'rating':5,'comment':''})
assert r.status_code == 200 and r.json()['comment'] == '', r.text
assert client.post(f"/api/deals/{ids['deal1']}/review", json={'rating':5,'comment':'duplicate'}).status_code == 409
assert client.post(f"/api/deals/{ids['deal2']}/review", json={'rating':5,'comment':'too soon'}).status_code == 429
r = client.post(f"/api/deals/{ids['deal3']}/review", json={'rating':4,'comment':'different store'})
assert r.status_code == 200, r.text
assert client.post(f"/api/deals/{ids['pending']}/review", json={'rating':5,'comment':'not done'}).status_code == 409

# XP award idempotency and refund reversal (purchase, sale, and review XP).
with Session(engine) as db:
    deal = db.get(SafeDeal, ids['deal1'])
    m._award_experience(db, 200, 40, f"deal:{deal.id}:buyer", 'purchase', 'buyer xp')
    m._award_experience(db, 100, 60, f"deal:{deal.id}:seller", 'sale', 'seller xp')
    review = db.query(MarketplaceReview).filter_by(deal_id=deal.id).first()
    assert review is not None
    # The review route already awarded 10 XP. Repeating the same reference is idempotent.
    assert m._award_experience(db, 200, 10, f"review:{review.id}:author", 'review', 'review xp') == 0
    db.commit()
    before_buyer = db.get(ExperienceProfile, 200).xp
    before_seller = db.get(ExperienceProfile, 100).xp
    m._reverse_experience_awards(db, deal)
    db.commit()
    assert db.get(ExperienceProfile, 200).xp == before_buyer - 50
    assert db.get(ExperienceProfile, 100).xp == before_seller - 60
    m._reverse_experience_awards(db, deal)
    db.commit()
    assert db.get(ExperienceProfile, 200).xp == before_buyer - 50

# Level thresholds and cyan special tier.
assert m._experience_level(m._level_threshold(100))[0] == 100
assert m._level_badge_color(100) == '#00E5FF'
assert all(m._level_threshold(i) < m._level_threshold(i+1) for i in range(1,100))

# Brand guard normalization.
assert contains_reserved_nexus('N3XU5 Shop')
assert contains_reserved_nexus('N.E.X.U.S')
assert not contains_reserved_nexus('Nexa Shop')
try:
    validate_public_name('N3XU5 Shop','Название магазина')
except ValueError:
    pass
else:
    raise AssertionError('reserved NEXUS-like name was not rejected')

# Seller ranking: XP first, completed sales as a tiebreaker, distinct top-three awards.
with Session(engine) as db:
    for uid, xp in ((100, 300), (300, 200), (400, 100)):
        m._award_experience(db, uid, xp, f'rank:{uid}', 'test', 'ranking smoke')
    db.commit()
    ranked = m._seller_ranking_rows(db)
    assert [(row['telegram_id'], row['rank']) for row in ranked[:3]] == [(100, 1), (300, 2), (400, 3)]
    assert [row['award'] for row in ranked[:3]] == ['crown_gold', 'trophy_silver', 'trophy_bronze']

# Verified-shop threshold: 100 different buyers, all completed-deal reviews at 5 stars.
with Session(engine) as db:
    seller = db.query(SellerProfile).filter_by(telegram_id=100).one()
    product = db.get(MarketplaceProduct, ids['normal'])
    # Existing buyer 200 already has one 5-star review for this shop.
    for n in range(1,100):
        uid = 1000+n
        add_user(db, uid, f'Buyer{uid}')
        d = SafeDeal(product_id=product.id, buyer_telegram_id=uid, seller_telegram_id=100,
                     amount_minor=500, currency='RUB', status='completed', completed_at=datetime.now(timezone.utc))
        db.add(d); db.flush()
        db.add(MarketplaceReview(deal_id=d.id, buyer_telegram_id=uid, seller_telegram_id=100, rating=5, comment=''))
    db.commit()
    public_shop = m._public_seller_profile_payload(seller, db)
    assert public_shop['unique_verified_reviewers'] == 100, public_shop['unique_verified_reviewers']
    assert public_shop['verified_shop'] is True
    # A lower rating revokes the 5.0 badge.
    one = db.query(MarketplaceReview).filter_by(seller_telegram_id=100).first()
    one.rating = 4; db.commit()
    public_shop = m._public_seller_profile_payload(seller, db)
    assert public_shop['verified_shop'] is False

print('BACKEND REGRESSION SMOKE: PASS')
print('profile API, currency minimum/zero-minimum, unread/read, chat identity IDs, self-chat, reviews/cooldown, XP/refund, level-100, name guard, seller top-three ranking, verified threshold, seller inventory, NEXUS Official stock editing and stock quote guard')
