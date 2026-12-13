#!/usr/bin/env python3
"""Vérifie les fiches et les associations fiche ↔ chapitre (voir app/verification.py).

    python scripts/verifier.py [--strict]
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app.verification import main  # noqa: E402

if __name__ == "__main__":
    main(strict="--strict" in sys.argv)
