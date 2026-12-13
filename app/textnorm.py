"""Normalisation du texte : minuscules, sans accents, ponctuation réduite.

Utilisée à l'indexation ET à la recherche, pour que « securite » trouve
« Sécurité » et « ad » trouve « AD ».
"""
import re
import unicodedata

_NON_ALNUM = re.compile(r"[^a-z0-9]+")


def strip_accents(text: str) -> str:
    text = unicodedata.normalize("NFKD", text or "")
    return "".join(c for c in text if not unicodedata.combining(c))


def norm(text: str) -> str:
    """'Accès Réseau (NAT)' -> 'acces reseau nat'"""
    t = strip_accents(text).lower().replace("œ", "oe").replace("æ", "ae")
    return _NON_ALNUM.sub(" ", t).strip()


def tokens(text: str) -> list[str]:
    return [t for t in norm(text).split(" ") if t]


def slugify(text: str) -> str:
    return norm(text).replace(" ", "-") or "terme"


def letter_of(name: str) -> str:
    n = norm(name)
    if not n:
        return "#"
    c = n[0]
    return c.upper() if "a" <= c <= "z" else "#"
