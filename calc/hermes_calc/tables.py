"""本質尊貴查表。來源見規格書「來源」一節。

星座以 0–11 表示：0 白羊、1 金牛 … 11 雙魚。
"""

SIGNS = [
    "aries", "taurus", "gemini", "cancer", "leo", "virgo",
    "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces",
]
SIGNS_ZH = ["白羊", "金牛", "雙子", "巨蟹", "獅子", "處女", "天秤", "天蠍", "射手", "摩羯", "水瓶", "雙魚"]

CLASSICAL = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"]
PLANETS_ZH = {
    "sun": "太陽", "moon": "月亮", "mercury": "水星", "venus": "金星", "mars": "火星",
    "jupiter": "木星", "saturn": "土星", "uranus": "天王星", "neptune": "海王星",
    "pluto": "冥王星", "node": "北交點",
}

# 廟主（托勒密《四書》I.17）
DOMICILE = ["mars", "venus", "mercury", "moon", "sun", "mercury",
            "venus", "mars", "jupiter", "saturn", "saturn", "jupiter"]

# 入旺：行星 → (星座, 度數)（I.19）；入弱為對宮同度
EXALTATION = {
    "sun": (0, 19), "moon": (1, 3), "mercury": (5, 15), "venus": (11, 27),
    "mars": (9, 28), "jupiter": (3, 15), "saturn": (6, 21),
}

# 三分性（多羅修斯）：元素 → (日間主星, 夜間主星, 協同主星)
# 元素依星座 mod 4：0 火、1 土、2 風、3 水
TRIPLICITY = {
    0: ("sun", "jupiter", "saturn"),
    1: ("venus", "moon", "mars"),
    2: ("saturn", "mercury", "jupiter"),
    3: ("venus", "mars", "moon"),
}

# 埃及界（I.20）：每個星座五段 (界主, 結束度數)
EGYPTIAN_TERMS = [
    [("jupiter", 6), ("venus", 12), ("mercury", 20), ("mars", 25), ("saturn", 30)],
    [("venus", 8), ("mercury", 14), ("jupiter", 22), ("saturn", 27), ("mars", 30)],
    [("mercury", 6), ("jupiter", 12), ("venus", 17), ("mars", 24), ("saturn", 30)],
    [("mars", 7), ("venus", 13), ("mercury", 19), ("jupiter", 26), ("saturn", 30)],
    [("jupiter", 6), ("venus", 11), ("saturn", 18), ("mercury", 24), ("mars", 30)],
    [("mercury", 7), ("venus", 17), ("jupiter", 21), ("mars", 28), ("saturn", 30)],
    [("saturn", 6), ("mercury", 14), ("jupiter", 21), ("venus", 28), ("mars", 30)],
    [("mars", 7), ("venus", 11), ("mercury", 19), ("jupiter", 24), ("saturn", 30)],
    [("jupiter", 12), ("venus", 17), ("mercury", 21), ("saturn", 26), ("mars", 30)],
    [("mercury", 7), ("jupiter", 14), ("venus", 22), ("saturn", 26), ("mars", 30)],
    [("mercury", 7), ("venus", 13), ("jupiter", 20), ("mars", 25), ("saturn", 30)],
    [("venus", 12), ("jupiter", 16), ("mercury", 19), ("mars", 28), ("saturn", 30)],
]

# 外觀（十度區間）：迦勒底順序，白羊第一個 10° 由火星起算
CHALDEAN = ["saturn", "jupiter", "mars", "sun", "venus", "mercury", "moon"]


def face_ruler(sign: int, degree: float) -> str:
    index = sign * 3 + int(degree // 10)
    return CHALDEAN[(2 + index) % 7]


def term_ruler(sign: int, degree: float) -> str:
    for ruler, end in EGYPTIAN_TERMS[sign]:
        if degree < end:
            return ruler
    return EGYPTIAN_TERMS[sign][-1][0]
