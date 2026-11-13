"""Conservative NEXUS brand-name protection for public nicknames and shops."""
from __future__ import annotations
import re
import unicodedata

# Common Cyrillic/Greek homoglyphs that can disguise NEXUS in otherwise Latin text.
_LOOKALIKE_MAP = str.maketrans({
    "А": "A", "а": "a", "В": "B", "Е": "E", "е": "e", "И": "N", "и": "n", "К": "K", "к": "k",
    "М": "M", "м": "m", "Н": "H", "н": "h", "О": "O", "о": "o", "Р": "P",
    "р": "p", "С": "C", "с": "c", "Т": "T", "т": "t", "Х": "X", "х": "x",
    "У": "Y", "у": "y", "І": "I", "і": "i", "Ј": "J", "ј": "j",
    "Ν": "N", "ν": "n", "Ε": "E", "ε": "e", "Χ": "X", "χ": "x",
    "Ѕ": "S", "ѕ": "s", "Ս": "S", "ս": "s",
    "3": "e", "5": "s", "$": "s",
})


def normalized_brand_scan(value: str) -> str:
    value = unicodedata.normalize("NFKD", value).translate(_LOOKALIKE_MAP).casefold()
    # Ignore punctuation, separators, whitespace, combining marks and symbols.
    return "".join(ch for ch in value if ch.isalnum() and unicodedata.category(ch) != "Mn")


def contains_reserved_nexus(value: str) -> bool:
    return "nexus" in normalized_brand_scan(value)


def validate_public_name(value: str, field: str = "Название") -> str:
    cleaned = value.strip()
    if contains_reserved_nexus(cleaned):
        raise ValueError(f"{field} не может содержать название NEXUS или его маскировку.")
    return cleaned


_PUBLIC_NICKNAME_RE = re.compile(r"^[A-Za-z0-9_-]{3,20}$")
_RESERVED_PUBLIC_NICKNAMES = {
    "admin", "administrator", "moderator", "mod", "support",
    "official", "owner", "staff", "system", "security", "helpdesk",
}

def validate_public_nickname(value: str) -> str:
    """Validate a one-time public display nickname (ASCII Latin only)."""
    cleaned = (value or "").strip()
    if not _PUBLIC_NICKNAME_RE.fullmatch(cleaned):
        raise ValueError("Публичный ник: 3–20 символов, только английские буквы, цифры, _ и -.")
    normalized = cleaned.casefold()
    if normalized in _RESERVED_PUBLIC_NICKNAMES:
        raise ValueError("Этот публичный ник зарезервирован системой.")
    return validate_public_name(cleaned, "Публичный ник")
