"""七個赫密斯點（規格書第四節）。

公式一律為 Lot = ASC + B − A（從 A 量到 B，從上升點投射）。
已定案：只有幸運點與精神點在夜生盤對調，其餘五點日夜同一公式。
"""

from __future__ import annotations

from .chart import make_point
from .dignity import angular_distance
from .tables import DOMICILE

# 名稱 → (A, B)，日生盤公式；"fortune"、"spirit" 指已算出的點
LOT_FORMULAS = {
    "fortune": ("sun", "moon"),
    "spirit": ("moon", "sun"),
    "eros": ("spirit", "venus"),
    "necessity": ("mercury", "fortune"),
    "courage": ("mars", "fortune"),
    "victory": ("spirit", "jupiter"),
    "nemesis": ("saturn", "fortune"),
}
REVERSED_AT_NIGHT = {"fortune", "spirit"}

ASPECT_SIGN_DISTANCES = {0: "conjunction", 2: "sextile", 3: "square", 4: "trine", 6: "opposition"}


def sign_relation(sign_a: int, sign_b: int) -> str:
    """以星座計的相位關係；相隔 1 或 5 座為不合意（aversion）。"""
    d = (sign_b - sign_a) % 12
    d = min(d, 12 - d)
    return ASPECT_SIGN_DISTANCES.get(d, "aversion")


def compute_lots(chart) -> dict:
    asc = chart.ascendant.longitude
    asc_sign = chart.ascendant.sign
    longitudes = {name: p.longitude for name, p in chart.points.items()}
    result: dict[str, dict] = {}

    for name, (a, b) in LOT_FORMULAS.items():
        if not chart.is_day and name in REVERSED_AT_NIGHT:
            a, b = b, a
        lon = (asc + longitudes[b] - longitudes[a]) % 360.0
        longitudes[name] = lon
        point = make_point(name, lon, asc_sign)
        ruler = DOMICILE[point.sign]
        ruler_point = chart.points[ruler]
        result[name] = {
            "longitude": point.longitude,
            "sign": point.sign,
            "degree": point.degree,
            "house": point.house,
            "formula": f"ASC + {b} − {a}",
            "ruler": ruler,
            "ruler_house": ruler_point.house,
            "ruler_relation": sign_relation(ruler_point.sign, point.sign),
            "ruler_witnesses": sign_relation(ruler_point.sign, point.sign) != "aversion",
            "ruler_total_score": chart.dignities.get(ruler, {}).get("total_score"),
        }

    f, s = result["fortune"], result["spirit"]
    result["fortune_spirit_relation"] = sign_relation(f["sign"], s["sign"])
    result["fortune_spirit_distance"] = round(angular_distance(f["longitude"], s["longitude"]), 4)
    return result
