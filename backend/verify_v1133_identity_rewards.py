"""Isolated smoke checks for v11.3.3 identity, profile and reward foundations."""
import os
import sys
import tempfile
from pathlib import Path

work = Path(tempfile.mkdtemp(prefix="nexusplay-v1133-identity-"))
os.environ["DATABASE_URL"] = f"sqlite:///{work / 'identity.db'}"
os.environ.setdefault("AUTH_SECRET_KEY", "test-only-secret-for-nexusplay-v1133-tests")
sys.path.insert(0, str(Path(__file__).resolve().parent))

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from app import main as m
from app.db import Base, engine
from app.models import MarketplaceUser, NexusCredential, AccountRole, UserReward, AuthIdentity
from app.auth_routes import _issue_flow_token
from app.rewards import grant_user_reward
from app.brand_guard import validate_public_nickname

Base.metadata.drop_all(bind=engine)
Base.metadata.create_all(bind=engine)
client = TestClient(m.app)

# Nickname syntax is strict ASCII Latin; reserved and NEXUS lookalikes are rejected.
assert validate_public_nickname("Egor_Play7") == "Egor_Play7"
for invalid in ("Егор", "ab", "admin", "NEXUS_User", "nick name", "user!"):
    try:
        validate_public_nickname(invalid)
    except ValueError:
        pass
    else:
        raise AssertionError(f"invalid public nickname accepted: {invalid}")

# New registration requires a distinct public nickname and consumes its setup token once.
new_uid = 880010
with Session(engine) as db:
    db.add(MarketplaceUser(telegram_id=new_uid, username=None, first_name="New User"))
    db.add(AuthIdentity(
        provider="google", provider_subject="test-google-subject", account_id=new_uid,
        email="new@example.test", email_verified=True, display_name="New User",
    ))
    db.commit()
registration_token = _issue_flow_token(new_uid, "nexus_registration", "google")
registration_payload = {
    "registration_token": registration_token,
    "nickname": "Player_77",
    "public_nickname": "NewPublic7",
    "password": "SafeTestPassword123",
    "password_confirm": "SafeTestPassword123",
}
r = client.post("/api/auth/register/complete", json=registration_payload)
assert r.status_code == 200, r.text
with Session(engine) as db:
    registered = db.get(MarketplaceUser, new_uid)
    assert registered.public_nickname == "NewPublic7"
    assert registered.username == "Player_77"
    assert db.get(NexusCredential, new_uid).nickname == "Player_77"
r = client.post("/api/auth/register/complete", json=registration_payload)
assert r.status_code == 409, r.text

uid = 880001
with Session(engine) as db:
    user = MarketplaceUser(telegram_id=uid, username="Egor_Nexus", first_name="Egor")
    db.add(user)
    db.add(NexusCredential(
        account_id=uid, nickname="Egor_Nexus", nickname_normalized="egor_nexus",
        password_hash="test-hash", session_version=1,
    ))
    db.commit()

# Existing-account nickname setup is available once and only once.
m.app.dependency_overrides[m.require_onboarding_user] = lambda: {"id": uid, "username": "Egor_Nexus", "first_name": "Egor"}
r = client.post("/api/me/public-nickname", json={"public_nickname": "EgorPlay"})
assert r.status_code == 200, r.text
assert r.json()["public_nickname"] == "EgorPlay"
r = client.post("/api/me/public-nickname", json={"public_nickname": "EgorPlay2"})
assert r.status_code == 409, r.text

# Case-insensitive uniqueness prevents visually duplicate identities.
with Session(engine) as db:
    db.add(MarketplaceUser(telegram_id=uid + 1, username="other", first_name="Other"))
    db.add(NexusCredential(
        account_id=uid + 1, nickname="other", nickname_normalized="other",
        password_hash="test-hash", session_version=1,
    ))
    db.commit()
m.app.dependency_overrides[m.require_onboarding_user] = lambda: {"id": uid + 1, "username": "other", "first_name": "Other"}
r = client.post("/api/me/public-nickname", json={"public_nickname": "egorplay"})
assert r.status_code == 409, r.text

# Profile bio is editable, bounded and shown in the public profile; identity remains fixed.
m.app.dependency_overrides[m.require_active_user] = lambda: {"id": uid, "username": "Egor_Nexus", "first_name": "Egor"}
r = client.patch("/api/me/profile", json={"bio": "Digital marketplace enthusiast"})
assert r.status_code == 200 and r.json()["public_nickname"] == "EgorPlay", r.text
assert client.patch("/api/me/profile", json={"bio": "Changed", "public_nickname": "NewNick"}).status_code == 422
assert client.patch("/api/me/profile", json={"bio": "x" * 501}).status_code == 422
profile = client.get(f"/api/users/{uid}/public")
assert profile.status_code == 200, profile.text
assert profile.json()["display_name"] == "EgorPlay"
assert profile.json()["bio"] == "Digital marketplace enthusiast"
assert profile.json()["nickname"] == "Egor_Nexus"

# Missing profile/nickname must not bypass the active-account gate.
with Session(engine) as db:
    db.add(MarketplaceUser(telegram_id=uid + 2, username="incomplete", first_name="Incomplete"))
    db.add(NexusCredential(
        account_id=uid + 2, nickname="Incomplete", nickname_normalized="incomplete",
        password_hash="test-hash", session_version=1,
    ))
    db.commit()
try:
    m.require_active_user(telegram_user={"id": uid + 2}, db=Session(engine))
except Exception as exc:
    assert getattr(exc, "status_code", None) == 403, exc
else:
    raise AssertionError("account without public nickname passed require_active_user")

# Moderator label is derived from the active database role, not client input.
with Session(engine) as db:
    db.add(AccountRole(account_id=uid, role="moderator", active=True, granted_by=uid + 10))
    db.commit()
profile = client.get(f"/api/users/{uid}/public").json()
assert profile["role_label"] == "МОДЕРАТОР", profile

# Reward entitlement is idempotent and appears in public profile without adding tasks/catalog UI.
with Session(engine) as db:
    first, created = grant_user_reward(db, account_id=uid, reward_key="first_trade", source="quest")
    assert created is True
    second, created_again = grant_user_reward(db, account_id=uid, reward_key="FIRST_TRADE", source="quest")
    assert created_again is False and second.id == first.id
    db.commit()
profile = client.get(f"/api/users/{uid}/public").json()
assert len(profile["rewards"]) == 1 and profile["rewards"][0]["key"] == "first_trade"

print("NEXUSPLAY v11.3.3 IDENTITY/PROFILE/REWARDS: PASS")
