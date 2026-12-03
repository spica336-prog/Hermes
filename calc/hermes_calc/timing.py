"""時間預測（規格書第五節）：年度小限法、黃道釋放。

已定案：黃道釋放以回歸年計，第一層 1 單位 = 1 回歸年，第二層 = 1/12 回歸年，第三層 = 1/144 回歸年。
"""

from __future__ import annotations

from datetime import date, datetime, timedelta

from .tables import DOMICILE

TROPICAL_YEAR_DAYS = 365.2422

# 各星座的小年（依廟主）
MINOR_YEARS = [15, 8, 20, 25, 19, 20, 8, 15, 12, 27, 30, 12]


def _birth_date(chart) -> datetime:
    return datetime.fromisoformat(chart.birth_local)


def age_on(chart, on: date) -> int:
    born = _birth_date(chart).date()
    years = on.year - born.year
    if (on.month, on.day) < (born.month, born.day):
        years -= 1
    return years


def profection(chart, on: date) -> dict:
    age = age_on(chart, on)
    sign = (chart.ascendant.sign + age) % 12
    lord = DOMICILE[sign]
    return {
        "age": age,
        "house": age % 12 + 1,
        "sign": sign,
        "lord_of_year": lord,
        "lord_house": chart.points[lord].house,
        "lord_total_score": chart.dignities.get(lord, {}).get("total_score"),
        "planets_in_sign": [n for n, p in chart.points.items() if p.sign == sign],
    }


def _fortune_position(sign: int, fortune_sign: int) -> str | None:
    place = (sign - fortune_sign) % 12 + 1
    return {10: "peak_strongest", 1: "peak", 4: "peak", 7: "peak"}.get(place)


def _periods(start_sign: int, start: datetime, end: datetime, unit_days: float, fortune_sign: int, level: int):
    """從 start_sign 起，依序產生期間，直到 end。子層級走完 12 個星座仍未結束時「解結」：
    跳到原本要回到的起始星座的對宮繼續。"""
    out = []
    sign = start_sign
    cursor = start
    steps = 0
    while cursor < end:
        loosing = steps == 12 and level > 1
        if loosing:
            sign = (start_sign + 6) % 12
        length = timedelta(days=MINOR_YEARS[sign] * unit_days)
        period_end = min(cursor + length, end) if level > 1 else cursor + length
        out.append({
            "level": level,
            "sign": sign,
            "start": cursor.date().isoformat(),
            "end": period_end.date().isoformat(),
            "loosing_of_bond": loosing,
            "fortune_angle": _fortune_position(sign, fortune_sign),
            "_start": cursor,
            "_end": period_end,
        })
        cursor = period_end
        sign = (sign + 1) % 12
        steps += 1
    return out


def zodiacal_releasing(chart, lot: str = "spirit", until_age: int = 90, on: date | None = None) -> dict:
    """從 lot（"fortune" 或 "spirit"）所在星座釋放。
    回傳第一層到 until_age 歲的全部期間、每個第一層之下的第二層，以及 on 當天所在的第三層。"""
    birth = _birth_date(chart)
    end = birth + timedelta(days=until_age * TROPICAL_YEAR_DAYS)
    fortune_sign = chart.lots["fortune"]["sign"]
    start_sign = chart.lots[lot]["sign"]

    level1 = _periods(start_sign, birth, end, TROPICAL_YEAR_DAYS, fortune_sign, 1)
    for p1 in level1:
        p1["sub"] = _periods(p1["sign"], p1["_start"], p1["_end"], TROPICAL_YEAR_DAYS / 12, fortune_sign, 2)

    current = None
    if on is not None:
        moment = datetime(on.year, on.month, on.day, 12)
        for p1 in level1:
            if p1["_start"] <= moment < p1["_end"]:
                for p2 in p1["sub"]:
                    if p2["_start"] <= moment < p2["_end"]:
                        level3 = _periods(p2["sign"], p2["_start"], p2["_end"], TROPICAL_YEAR_DAYS / 144, fortune_sign, 3)
                        p3 = next(p for p in level3 if p["_start"] <= moment < p["_end"])
                        current = {"level1": _clean(p1), "level2": _clean(p2), "level3": _clean(p3)}
    return {"lot": lot, "periods": [_clean(p, keep_sub=True) for p in level1], "current": current}


def _clean(p: dict, keep_sub: bool = False) -> dict:
    out = {k: v for k, v in p.items() if not k.startswith("_") and k != "sub"}
    if keep_sub and "sub" in p:
        out["sub"] = [_clean(s) for s in p["sub"]]
    return out
