"""行星狀態：本質尊貴、日夜陣營、偶然狀態與分數（規格書第二節、第六節）。

分數依規格書「評分規則（數字分數）」。接納、被主宰與圍攻取自 relations 模組的結果。
"""

from __future__ import annotations

from .tables import (
    CLASSICAL, DOMICILE, EXALTATION, TRIPLICITY, face_ruler, term_ruler,
)

SCORES = {
    "domicile": 5, "exaltation": 4, "triplicity": 3, "term": 2, "face": 1,
    "detriment": -5, "fall": -4, "peregrine": -5,
    "house": {1: 5, 10: 5, 4: 4, 7: 4, 11: 4, 2: 3, 5: 3, 9: 2, 3: 1, 6: -2, 8: -2, 12: -5},
    "direct": 4, "retrograde": -5,
    "fast": 2, "slow": -2,
    "under_beams": -4,
    "in_sect": 2, "malefic_contrary_to_sect": -2,
    "received": 2, "afflicted_by_contrary_malefic": -3,
}

UNDER_BEAMS_DEG = 15.0

# 平均每日黃經運動（度）
MEAN_SPEED = {
    "sun": 0.9856, "moon": 13.1764, "mercury": 0.9856, "venus": 0.9856,
    "mars": 0.5240, "jupiter": 0.0831, "saturn": 0.0335,
}

ANGULAR, SUCCEDENT, CADENT = (1, 4, 7, 10), (2, 5, 8, 11), (3, 6, 9, 12)
AVERSION_TO_ASC = (2, 6, 8, 12)


def angular_distance(a: float, b: float) -> float:
    d = abs(a - b) % 360.0
    return 360.0 - d if d > 180.0 else d


def mercury_is_diurnal(sun_lon: float, mercury_lon: float) -> bool:
    """水星為晨星（黃經落後太陽、比太陽早升起）時屬日間陣營。"""
    return 0.0 < (sun_lon - mercury_lon) % 360.0 < 180.0


def sect_members(is_day: bool, sun_lon: float, mercury_lon: float) -> set[str]:
    members = {"sun", "jupiter", "saturn"} if is_day else {"moon", "venus", "mars"}
    if mercury_is_diurnal(sun_lon, mercury_lon) == is_day:
        members.add("mercury")
    return members


def essential(planet: str, sign: int, degree: float, is_day: bool) -> dict:
    day_ruler, night_ruler, participating = TRIPLICITY[sign % 4]
    exalt_sign = EXALTATION.get(planet, (None,))[0]
    info = {
        "domicile": DOMICILE[sign] == planet,
        "exaltation": exalt_sign == sign,
        "triplicity": planet == (day_ruler if is_day else night_ruler),
        "triplicity_participating": planet == participating,
        "term": term_ruler(sign, degree) == planet,
        "face": face_ruler(sign, degree) == planet,
        "detriment": DOMICILE[(sign + 6) % 12] == planet,
        "fall": exalt_sign is not None and (exalt_sign + 6) % 12 == sign,
    }
    info["peregrine"] = not any(
        info[k] for k in ("domicile", "exaltation", "triplicity", "triplicity_participating", "term", "face")
    )
    info["domicile_lord"] = DOMICILE[sign]
    info["term_lord"] = term_ruler(sign, degree)
    return info


def assess_planet(chart, planet: str, members: set[str]) -> dict:
    p = chart.points[planet]
    sun = chart.points["sun"]
    ess = essential(planet, p.sign, p.degree, chart.is_day)

    breakdown: list[tuple[str, int]] = []
    for key in ("domicile", "exaltation", "triplicity", "term", "face", "detriment", "fall", "peregrine"):
        if ess[key]:
            breakdown.append((key, SCORES[key]))
    essential_score = sum(v for _, v in breakdown)

    acc: list[tuple[str, int]] = []
    acc.append((f"house_{p.house}", SCORES["house"][p.house]))
    if planet not in ("sun", "moon"):
        acc.append(("retrograde", SCORES["retrograde"]) if p.retrograde else ("direct", SCORES["direct"]))
    if abs(p.speed) > MEAN_SPEED[planet]:
        acc.append(("fast", SCORES["fast"]))
    elif abs(p.speed) < MEAN_SPEED[planet]:
        acc.append(("slow", SCORES["slow"]))
    beams = planet != "sun" and angular_distance(p.longitude, sun.longitude) < UNDER_BEAMS_DEG
    if beams:
        acc.append(("under_beams", SCORES["under_beams"]))
    in_sect = planet in members
    if in_sect:
        acc.append(("in_sect", SCORES["in_sect"]))
    malefic_contrary = (planet == "mars" and chart.is_day) or (planet == "saturn" and not chart.is_day)
    if malefic_contrary:
        acc.append(("malefic_contrary_to_sect", SCORES["malefic_contrary_to_sect"]))
    rel = chart.relations.get("planets", {}).get(planet, {})
    received = bool(rel.get("received_by_domicile_lord"))
    if received:
        acc.append(("received", SCORES["received"]))
    contrary = "mars" if chart.is_day else "saturn"
    enc = rel.get("enclosure")
    afflicted = contrary in rel.get("overcome_by", []) or bool(
        enc and contrary in (enc["before"]["planet"], enc["after"]["planet"])
    )
    if planet != contrary and afflicted:
        acc.append(("afflicted_by_contrary_malefic", SCORES["afflicted_by_contrary_malefic"]))
    accidental_score = sum(v for _, v in acc)

    if p.house in ANGULAR:
        strength = "angular"
    elif p.house in SUCCEDENT:
        strength = "succedent"
    else:
        strength = "cadent"

    return {
        "essential": ess,
        "in_sect": in_sect,
        "malefic_contrary_to_sect": malefic_contrary,
        "house_strength": strength,
        "aversion_to_ascendant": p.house in AVERSION_TO_ASC,
        "under_beams": beams,
        "retrograde": p.retrograde,
        "received_by_domicile_lord": received,
        "afflicted_by_contrary_malefic": afflicted and planet != contrary,
        "essential_score": essential_score,
        "accidental_score": accidental_score,
        "total_score": essential_score + accidental_score,
        "score_breakdown": breakdown + acc,
    }


def assess_chart(chart) -> dict:
    members = sect_members(chart.is_day, chart.points["sun"].longitude, chart.points["mercury"].longitude)
    return {planet: assess_planet(chart, planet, members) for planet in CLASSICAL}
