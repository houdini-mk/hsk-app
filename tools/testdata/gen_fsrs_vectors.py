"""Erzeugt Testfälle für FSRS aus der Referenz py-fsrs (ohne Lernschritte, ohne Streuung).

Aufruf: <venv>/python tools/testdata/gen_fsrs_vectors.py
"""
import json
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fsrs import Card, Rating, Scheduler

OUT = Path(__file__).with_name("fsrs_vectors.json")

random.seed(42)
sched = Scheduler(learning_steps=(), relearning_steps=(), enable_fuzzing=False)
start = datetime(2026, 12, 1, 8, 0, tzinfo=timezone.utc)
cases = []
for n in range(60):
    card = Card()
    now = start + timedelta(minutes=random.randint(0, 600))
    steps = []
    for k in range(random.randint(2, 10)):
        rating = random.choices([1, 2, 3, 4], weights=[2, 1, 6, 1])[0]
        card, _ = sched.review_card(card, Rating(rating), now)
        steps.append({
            "rating": rating,
            "now": int(now.timestamp() * 1000),
            "s": card.stability,
            "d": card.difficulty,
            "due": int(card.due.timestamp() * 1000),
        })
        gap = random.choice([0.01, 0.4, 1.2, 2, 5, 9, 20, 45, 120])
        now = now + timedelta(days=gap)
    cases.append(steps)
OUT.write_text(json.dumps(cases), encoding="utf-8")
print(len(cases), "cases", sum(map(len, cases)), "reviews")
