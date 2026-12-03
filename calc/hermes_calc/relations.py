"""行星關係（規格書第三節）：以星座判斷的相位、視線與不合意、入相與出相、接納、主宰、圍攻。"""

from __future__ import annotations

from itertools import combinations

from .tables import CLASSICAL, DOMICILE, EXALTATION

PLANETS = CLASSICAL + ["uranus", "neptune", "pluto"]
MALEFICS = ("mars", "saturn")
BENEFICS = ("venus", "jupiter")

# 星座距離 → (相位, 精確角度)
SIGN_ASPECTS = {0: ("conjunction", 0), 2: ("sextile", 60), 3: ("square", 90), 4: ("trine", 120), 6: ("opposition", 180)}
TIGHT_ORB = 3.0  # 規格書：3° 內為緊密
ENCLOSURE_ORB = 7.0  # 圍攻：凶星的星體或光線須在 7° 內
RAY_ANGLES = (0, 60, -60, 90, -90, 120, -120, 180)


def sign_distance(sign_a: int, sign_b: int) -> int:
    d = (sign_b - sign_a) % 12
    return min(d, 12 - d)


def _separation(lon_a: float, lon_b: float) -> float:
    d = abs(lon_a - lon_b) % 360.0
    return 360.0 - d if d > 180.0 else d


def aspect_between(a, b) -> dict:
    """a、b 為 chart.points 中的 Point。"""
    dist = sign_distance(a.sign, b.sign)
    if dist not in SIGN_ASPECTS:
        return {"aspect": "aversion", "witnessing": False}
    name, exact = SIGN_ASPECTS[dist]
    orb = abs(_separation(a.longitude, b.longitude) - exact)
    applying = None
    if a.speed is not None and b.speed is not None:
        step = 0.01  # 日
        later = abs(_separation(a.longitude + a.speed * step, b.longitude + b.speed * step) - exact)
        applying = bool(later < orb)
    return {
        "aspect": name,
        "witnessing": True,
        "orb": round(float(orb), 4),
        "tight": orb <= TIGHT_ORB,
        "applying": applying,
    }


def receives(chart, host: str, guest: str) -> str | None:
    """host 是否接納 guest：guest 所在星座的廟主（或旺主）是 host，且兩者有相位。"""
    g = chart.points[guest]
    h = chart.points[host]
    if sign_distance(g.sign, h.sign) not in SIGN_ASPECTS:
        return None
    if DOMICILE[g.sign] == host:
        return "domicile"
    if EXALTATION.get(host, (None,))[0] == g.sign:
        return "exaltation"
    return None


def overcomes(chart, a: str, b: str) -> str | None:
    """a 是否主宰 b：a 位於 b 往後數第 10 個星座（上位四分）或第 11 個（上位六分）。"""
    d = (chart.points[a].sign - chart.points[b].sign) % 12
    return {9: "superior_square", 10: "superior_sextile"}.get(d)


def enclosure(chart, planet: str) -> dict | None:
    """前後兩側最近的星體或光線都屬於凶星，且在 7° 內，中間沒有其他行星的星體或光線。"""
    target = chart.points[planet].longitude
    contacts = []  # (帶正負的距離, 行星, 光線角度)
    for other in CLASSICAL:
        if other == planet:
            continue
        lon = chart.points[other].longitude
        for angle in RAY_ANGLES:
            d = ((lon + angle) - target + 180.0) % 360.0 - 180.0
            if d != 0:
                contacts.append((d, other, angle))
    before = max((c for c in contacts if c[0] < 0), key=lambda c: c[0], default=None)
    after = min((c for c in contacts if c[0] > 0), key=lambda c: c[0], default=None)
    if not before or not after:
        return None
    if before[1] in MALEFICS and after[1] in MALEFICS and before[1] != after[1]:
        if abs(before[0]) <= ENCLOSURE_ORB and after[0] <= ENCLOSURE_ORB:
            return {
                "before": {"planet": before[1], "ray": before[2], "distance": round(-before[0], 4)},
                "after": {"planet": after[1], "ray": after[2], "distance": round(after[0], 4)},
            }
    return None


def compute_relations(chart) -> dict:
    pairs = {}
    for a, b in combinations(PLANETS, 2):
        info = aspect_between(chart.points[a], chart.points[b])
        if a in CLASSICAL and b in CLASSICAL:
            info["reception"] = {
                f"{a}_receives_{b}": receives(chart, a, b),
                f"{b}_receives_{a}": receives(chart, b, a),
            }
            info["overcoming"] = {
                f"{a}_over_{b}": overcomes(chart, a, b),
                f"{b}_over_{a}": overcomes(chart, b, a),
            }
        pairs[f"{a}-{b}"] = info

    per_planet = {}
    for p in CLASSICAL:
        lord = DOMICILE[chart.points[p].sign]
        per_planet[p] = {
            "received_by_domicile_lord": lord != p and receives(chart, lord, p) == "domicile",
            "overcome_by": [m for m in CLASSICAL if m != p and overcomes(chart, m, p)],
            "enclosure": enclosure(chart, p),
        }
    return {"pairs": pairs, "planets": per_planet}
