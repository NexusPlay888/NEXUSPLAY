"""Idempotent reward-granting service for future quest/achievement workflows.

The public reward catalogue and quests are intentionally not implemented in v11.3.3.
Callers own the surrounding SQLAlchemy transaction and must commit it explicitly.
"""
from __future__ import annotations

import re
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .models import UserReward

_REWARD_KEY = re.compile(r"^[a-z0-9][a-z0-9_-]{1,63}$")
_REWARD_SOURCE = re.compile(r"^[a-z][a-z0-9_-]{1,31}$")


def grant_user_reward(
    db: Session,
    *,
    account_id: int,
    reward_key: str,
    source: str = "quest",
) -> tuple[UserReward, bool]:
    """Grant a reward once per account/key; return (row, created_now).

    The `(account_id, reward_key)` unique index is the final concurrency guard,
    so retrying an achievement event cannot duplicate the same entitlement.
    """
    if not isinstance(account_id, int) or account_id <= 0:
        raise ValueError("account_id must be a positive integer")
    normalized_key = str(reward_key or "").strip().casefold()
    normalized_source = str(source or "").strip().casefold()
    if not _REWARD_KEY.fullmatch(normalized_key):
        raise ValueError("reward_key must be 2–64 lowercase ASCII letters, digits, _ or -")
    if not _REWARD_SOURCE.fullmatch(normalized_source):
        raise ValueError("source must be 2–32 lowercase ASCII letters, digits, _ or -")

    existing = db.scalar(
        select(UserReward).where(
            UserReward.account_id == account_id,
            UserReward.reward_key == normalized_key,
        )
    )
    if existing is not None:
        return existing, False

    reward = UserReward(
        account_id=account_id,
        reward_key=normalized_key,
        source=normalized_source,
    )
    try:
        with db.begin_nested():
            db.add(reward)
            db.flush()
        return reward, True
    except IntegrityError:
        # A concurrent worker may have won the same unique-key race.
        existing = db.scalar(
            select(UserReward).where(
                UserReward.account_id == account_id,
                UserReward.reward_key == normalized_key,
            )
        )
        if existing is None:
            raise
        return existing, False
