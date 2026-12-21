"""Validate the handoff and run reproducible reminder stress tests."""
import csv
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def read(name):
    with (ROOT / name).open(encoding="utf-8", newline="") as stream:
        rows = list(csv.DictReader(stream, strict=True))
    assert all(None not in row and None not in row.values() for row in rows), name
    return rows


def by_id(rows, key):
    indexed = {row[key]: row for row in rows}
    assert len(rows) == len(indexed), key
    return indexed


def plan_reminder(fallback_day, observed_date=None, opening_deadline=None,
                  review_required=False, minimum_lead_days=0):
    """Illustrative scheduling prototype. Returns an action, never a safety limit."""
    if review_required:
        return "review_now", 0
    known_deadlines = [
        day for day in (observed_date, opening_deadline) if day is not None
    ]
    if not known_deadlines:
        return "check", fallback_day
    earliest_deadline = min(known_deadlines)
    if earliest_deadline < 0:
        return "review_now", 0
    return "check", min(fallback_day, max(0, earliest_deadline - minimum_lead_days))


def opening_limit_status(earliest_open, latest_open, meal_step, limit_hours):
    """Assess one confirmed 'within N hours' instruction, separately from eligibility."""
    times = (earliest_open, latest_open, meal_step)
    if any(t.utcoffset() is None for t in times):
        raise ValueError("An elapsed-hour check needs timezone-aware times")
    earliest, latest, step = (t.astimezone(timezone.utc) for t in times)
    if not earliest <= latest <= step or limit_hours <= 0:
        raise ValueError("Invalid opening interval or duration")
    limit = timedelta(hours=limit_hours)
    if step - earliest <= limit:
        return "within_opening_limit"
    if step - latest > limit:
        return "past_opening_limit"
    return "clarify_opening_time"


def check_hour_limits():
    cases = [
        ("24-hour ricotta at 35 hours", "09:00", "09:00", "20:00", 24, "past_opening_limit"),
        ("48-hour ricotta at 35 hours", "09:00", "09:00", "20:00", 48, "within_opening_limit"),
        ("unknown hour straddles dinner", "08:00", "22:00", "20:00", 24, "clarify_opening_time"),
        ("all possible openings too early", "07:00", "10:00", "20:00", 24, "past_opening_limit"),
        ("all possible openings late enough", "21:00", "23:00", "20:00", 24, "within_opening_limit"),
        ("exactly 24 hours within instruction", "20:00", "20:00", "20:00", 24, "within_opening_limit"),
    ]
    for label, first, last, step, hours, expected in cases:
        times = [datetime.fromisoformat(f"2026-12-{day}T{value}+01:00")
                 for day, value in [(20, first), (20, last), (21, step)]]
        assert opening_limit_status(*times, hours) == expected, label
    before_clock_change = datetime.fromisoformat("2026-10-24T20:00+02:00")
    after_clock_change = datetime.fromisoformat("2026-10-25T20:00+01:00")
    assert opening_limit_status(before_clock_change, before_clock_change, after_clock_change, 24) == "past_opening_limit"
    print(f"Elapsed opening limits: {len(cases) + 1} reference cases passed")


def main():
    rows = read("shelf_life.csv")
    ids = by_id(rows, "row_id")
    sources = by_id(read("sources.csv"), "source_id")
    fallback = read("fallback_rules.csv")
    decisions = by_id(read("grade_audit.csv"), "row_id")
    anchors = read("delivery_floor_stress_inputs.csv")
    targeted = by_id(read("targeted_grade_audit.csv"), "row_id")

    assert list(map(int, ids)) == list(range(1, 664))
    assert len(fallback) == 197
    assert len({tuple(row[k] for k in ("category", "sold_as", "storage", "state"))
                for row in fallback}) == 197
    assert set(decisions) <= set(ids)
    assert all(ids[key]["confidence"] == item["final_grade"] for key, item in decisions.items())
    grade_changes = Counter((item["checkpoint_06_grade"], item["final_grade"])
                            for item in decisions.values()
                            if item["checkpoint_06_grade"] != item["final_grade"])
    assert len(targeted) == 12
    for key, decision in targeted.items():
        row = ids[key]
        assert row["confidence"] == decision["proposed_grade"], key
        assert set(decision["catalog_source_ids"].split(";")) <= set(row["source_ids"].split(";")), key
    assert [key for key, decision in targeted.items()
            if decision["expected_grade"] != decision["proposed_grade"]] == ["80"]
    print(f"Targeted Italian evidence: {len(targeted)} row decisions checked")
    for row in rows:
        day, low, high = map(int, (row["days_estimate"], row["days_low"], row["days_high"]))
        assert 0 <= low <= day <= high, row["row_id"]
        warm = row["warm_season_days"]
        if warm:
            assert 0 <= int(warm) <= day, row["row_id"]
        assert set(row["source_ids"].split(";")) <= set(sources), row["row_id"]
    for row in fallback:
        day, low, high = map(int, (row["days_estimate"], row["days_low"], row["days_high"]))
        assert 0 <= low <= day <= high
    for anchor in anchors:
        assert anchor["row_id"] in ids and anchor["source_id"] in sources

    precision = by_id(read("estimate_audit.csv"), "row_id")
    assert set(precision) == set(ids)
    lookup_counts = Counter(
        tuple(row[key] for key in ("key", "sold_as", "state", "storage")) for row in rows
    )
    for key, row in ids.items():
        review = precision[key]
        for field in ("name_en", "storage", "state", "risk", "source_ids"):
            assert review[field] == row[field], key
        assert review["grade"] == row["confidence"], key
        assert review["reminder"] == row["days_estimate"], key
        assert review["planning_high"] == row["days_high"], key
        assert review["catalog_note"] == row["note"], key
        assert review["warm_reminder"] == row["warm_season_days"], key
        assert review["ripening_days"] == row["ripen_days_counter"], key
        assert set(review["evidence_types"].split(";")) == {
            sources[sid]["type"] for sid in row["source_ids"].split(";")
        }, key
        group = tuple(row[field] for field in ("key", "sold_as", "state", "storage"))
        related = set(filter(None, review["other_matching_key_rows"].split(";")))
        assert key not in related and len(related) == lookup_counts[group] - 1, key
        for other in related:
            comparison = ids[other]
            assert tuple(comparison[field] for field in ("key", "sold_as", "state", "storage")) == group
        if row["storage"] == "freezer":
            assert row["risk"] == "quality", key
        assert row["storage"] != "fridge" or int(row["days_estimate"]) <= 10, key
        assert not row["ripen_days_counter"] or 0 <= int(row["ripen_days_counter"]) <= int(row["days_high"])
    print(f"Precision audit: {len(precision)} rows reconciled")
    print(f"Lookup groups needing variant resolution: {sum(count > 1 for count in lookup_counts.values())}")
    print(f"Precision audit grade changes: {sum(r['prior_grade'] != r['grade'] for r in precision.values())}")

    grades = Counter(row["confidence"] for row in rows)
    print(f"Catalog: {len(rows)} rows, {len(sources)} sources, {len(fallback)} fallback rules")
    print("Grades:", dict(sorted(grades.items())))
    print("Remaining C:", dict(Counter(row["risk"] for row in rows if row["confidence"] == "C")))
    print("Audit decisions:", len(decisions), "Grade changes:", dict(grade_changes))

    # Invented label intervals for test coverage only. No retail frequency inferred.
    labelled = [row for row in rows if row["date_label"] in {"use_by", "best_before"}]
    print(f"Catalog label expectations: {len(labelled)} rows, including "
          f"{sum(row['date_label'] == 'use_by' for row in labelled)} use-by rows")
    for dates in [(0,), (1,), (2,), (0, 1, 2, 7)]:
        fixed_late = capped_late = 0
        for row in labelled:
            fallback_day = int(row["days_estimate"])
            for date in dates:
                fixed_late += fallback_day > date
                capped_late += plan_reminder(fallback_day, date)[1] > date
        assert capped_late == 0
        print(f"Synthetic label days {dates}: raw reminders later than label "
              f"{fixed_late}/{len(labelled) * len(dates)}, capped {capped_late}")

    for delay in (0, 1, 2, 7):
        exposures = [a for a in anchors if int(a["floor_days"]) >= delay]
        late = 0
        for a in exposures:
            residual = int(a["floor_days"]) - delay
            reminder = int(ids[a["row_id"]]["days_estimate"])
            late += reminder > residual
            assert plan_reminder(reminder, residual)[1] <= residual
        print(f"Published delivery floor minus hypothetical {delay} days: "
              f"raw reminder later in {late}/{len(exposures)} stress cases, capped 0")

    samples = [
        ("unopened short label", (8, 2), {}, ("check", 2)),
        ("day-zero label", (3, 0), {"minimum_lead_days": 1}, ("check", 0)),
        ("already past label", (3, -1), {}, ("review_now", 0)),
        ("original opening clock expires first", (7, 5, 1), {}, ("check", 1)),
        ("earlier printed date remains binding", (7, 1, 3), {}, ("check", 1)),
        ("later label does not postpone early stock check", (1, 14), {}, ("check", 1)),
        ("unknown deli opening with a risk-sensitive scenario", (3,), {"review_required": True}, ("review_now", 0)),
        ("unreadable date requiring confirmation", (4,), {"review_required": True}, ("review_now", 0)),
        ("known date with temperature excursion", (5, 2), {"review_required": True}, ("review_now", 0)),
        ("ordinary stock review when label absent", (3,), {}, ("check", 3)),
        ("one day of lead time for a confirmed label", (5, 3), {"minimum_lead_days": 1}, ("check", 2)),
        ("repackaging preserves earlier opening deadline", (7, 4, 0), {}, ("check", 0)),
    ]
    for name, args, kwargs, expected in samples:
        assert plan_reminder(*args, **kwargs) == expected, name
    print(f"Clock and label policy: {len(samples)} cases passed")
    assert (ids["333"]["confidence"], ids["333"]["days_estimate"], ids["333"]["days_high"]) == ("C", "0", "1")
    assert {"S267", "S268"} <= set(ids["333"]["source_ids"].split(";"))
    assert "S205" in ids["281"]["source_ids"].split(";")
    deli_slices = [row for row in rows if row["sold_as"] == "deli_counter"
                   and row["name_en"].endswith("sliced at deli") and row["storage"] == "fridge"]
    assert len(deli_slices) == 14
    assert all("sliced to order" in precision[row["row_id"]]["clock"] for row in deli_slices)
    check_hour_limits()
    print("PASS")


if __name__ == "__main__":
    main()
