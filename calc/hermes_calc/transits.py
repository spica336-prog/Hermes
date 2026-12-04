"""行運（規格書第五節「未來 12 個月」）：換星座、停滯、行運行星與本命點的精確相位、日月食、月小限。

演算法與 web/lib/engine/transits.ts 相同：逐日取樣找變號，再以二分法求到約 1 分鐘。
"""

from __future__ import annotations

import calendar
import math
from datetime import date, datetime, timedelta, timezone

import numpy as np
from skyfield.framelib import ecliptic_frame

from . import ephemeris
from .chart import resolve_timezone, sign_of, whole_sign_house
from .tables import DOMICILE

TRANSIT_INGRESS = ["mars", "jupiter", "saturn"]
TRANSIT_STATIONS = ["mercury", "venus", "mars", "jupiter", "saturn"]
TRANSIT_ASPECTS = {"saturn": [0, 60, 90, 120, 180], "jupiter": [0, 60, 90, 120, 180], "mars": [0, 180]}
TRANSIT_TARGETS = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "ascendant", "midheaven", "fortune", "spirit"]
ASPECT_NAME = {0: "conjunction", 60: "sextile", 90: "square", 120: "trine", 180: "opposition"}
UNIX_JD = 2440587.5


def _sd(a, b):
    return (a - b + 180.0) % 360.0 - 180.0


class _Sky:
    """以 UT1 儒略日取視黃經緯，結果快取。"""

    def __init__(self):
        self.eph = ephemeris.ephemeris()
        self.ts = ephemeris.timescale()
        self.earth = self.eph["earth"]

    def lonlat(self, body: str, jd):
        t = self.ts.ut1_jd(jd)
        lat, lon, _ = self.earth.at(t).observe(self.eph[ephemeris.BODIES[body]]).apparent().frame_latlon(ecliptic_frame)
        return lon.degrees % 360.0, lat.degrees

    def lon(self, body, jd):
        return self.lonlat(body, jd)[0]

    def speed(self, body, jd):
        jd = np.asarray(jd, dtype=float)
        return _sd(self.lon(body, jd + 0.5), self.lon(body, jd - 0.5))


def _bisect(f, a, b):
    fa = f(a)
    for _ in range(40):
        if b - a <= 1 / 1440:
            break
        m = (a + b) / 2
        fm = f(m)
        if (fa < 0) == (fm < 0):
            a, fa = m, fm
        else:
            b = m
    return (a + b) / 2


def _roots(f_vec, f, grid):
    vals = np.asarray(f_vec(grid), dtype=float)
    out = []
    for i in range(1, len(grid)):
        p, c = vals[i - 1], vals[i]
        if (p < 0) != (c < 0) and abs(c - p) < 90:
            out.append(_bisect(f, grid[i - 1], grid[i]))
    return out


def natal_targets(chart) -> dict[str, float]:
    t = {}
    for k in TRANSIT_TARGETS:
        if k == "ascendant":
            t[k] = chart.ascendant.longitude
        elif k == "midheaven":
            t[k] = chart.midheaven.longitude
        elif k in ("fortune", "spirit"):
            t[k] = chart.lots[k]["longitude"]
        else:
            t[k] = chart.points[k].longitude
    return t


def _iso_minute(jd: float) -> str:
    ms = round((jd - UNIX_JD) * 86400000 / 60000) * 60000
    return (datetime(1970, 1, 1) + timedelta(milliseconds=ms)).strftime("%Y-%m-%dT%H:%M:%S") + "Z"


def transits(chart, start: date, days: int = 365) -> dict:
    tzinfo = resolve_timezone(chart.timezone, chart.longitude)
    local0 = datetime(start.year, start.month, start.day)
    utc0 = local0.replace(tzinfo=tzinfo).astimezone(timezone.utc).replace(tzinfo=None)
    jd0 = UNIX_JD + (utc0 - datetime(1970, 1, 1)).total_seconds() / 86400
    jd1 = jd0 + days
    grid = jd0 + np.arange(0, days + 1, dtype=float)
    sky = _Sky()
    asc_sign = chart.ascendant.sign

    def local_date(jd):
        utc = datetime(1970, 1, 1, tzinfo=timezone.utc) + timedelta(days=jd - UNIX_JD)
        return utc.astimezone(tzinfo).date().isoformat()

    def event(etype, planet, jd, **extra):
        lon = float(sky.lon(planet, jd))
        e = {"type": etype, "utc": _iso_minute(jd), "date": local_date(jd), "planet": planet,
             "longitude": round(lon, 4), "sign": sign_of(lon), "house": whole_sign_house(lon, asc_sign)}
        e.update(extra)
        return e

    events = []
    cache = {b: sky.lon(b, grid) for b in set(TRANSIT_INGRESS) | set(TRANSIT_ASPECTS) | {"sun", "moon"}}

    for p in TRANSIT_INGRESS:
        for s in range(12):
            for jd in _roots(lambda g, p=p, s=s: _sd(cache[p], s * 30), lambda x, p=p, s=s: _sd(float(sky.lon(p, x)), s * 30), grid):
                after = float(sky.lon(p, jd + 0.01))
                events.append(event("ingress", p, jd, sign=sign_of(after), house=whole_sign_house(after, asc_sign),
                                    retrograde=bool(sky.speed(p, jd) < 0)))

    for p in TRANSIT_STATIONS:
        for jd in _roots(lambda g, p=p: sky.speed(p, g), lambda x, p=p: float(sky.speed(p, x)), grid):
            events.append(event("station", p, jd, direction="retrograde" if sky.speed(p, jd + 1) < 0 else "direct"))

    natal = natal_targets(chart)
    for p, angles in TRANSIT_ASPECTS.items():
        for target, nl in natal.items():
            for a in angles:
                for off in ([a] if a in (0, 180) else [a, -a]):
                    for jd in _roots(lambda g, p=p, nl=nl, off=off: _sd(cache[p], nl + off),
                                     lambda x, p=p, nl=nl, off=off: _sd(float(sky.lon(p, x)), nl + off), grid):
                        events.append(event("aspect", p, jd, aspect=ASPECT_NAME[a], target=target,
                                            retrograde=bool(sky.speed(p, jd) < 0)))

    for phase, kind in ((0, "solar"), (180, "lunar")):
        def elong(x, phase=phase):
            return _sd(sky.lon("moon", x) - sky.lon("sun", x), phase)
        for jd in _roots(lambda g, phase=phase: _sd(cache["moon"] - cache["sun"], phase), lambda x: float(elong(x)), grid):
            beta = abs(float(sky.lonlat("moon", jd)[1])) * 0.9962
            parallax = 0.9507 * math.sqrt(abs(float(sky.speed("moon", jd))) / 13.1764)
            moon_r, sun_r = 0.2725 * parallax, 0.2666
            limit = parallax - 0.0024 + moon_r + sun_r if kind == "solar" else 1.02 * (parallax + sun_r + 0.0024) + moon_r
            if beta > limit:
                continue
            body = "sun" if kind == "solar" else "moon"
            lon = float(sky.lon(body, jd))
            near = [k for k, nl in natal.items() if abs(_sd(lon, nl)) <= 5]
            events.append(event("eclipse", body, jd, kind=kind, near=near))

    events.sort(key=lambda e: e["utc"])
    positions = []
    for p in ["sun", "mercury", "venus", "mars", "jupiter", "saturn"]:
        lon = float(sky.lon(p, jd0))
        positions.append({"planet": p, "longitude": round(lon, 4), "sign": sign_of(lon), "house": whole_sign_house(lon, asc_sign),
                          "degree": round(lon % 30, 4), "retrograde": bool(sky.speed(p, jd0) < 0)})
    end = local_date(jd1)
    return {"from": start.isoformat(), "to": end, "timezone": chart.timezone, "positions": positions, "events": events,
            "months": monthly_profections(chart, start.isoformat(), end)}


def monthly_profections(chart, start: str, end: str) -> list[dict]:
    """月小限：每年從生日起，每個月（以生日的日期為界）往下一個星座，起點是當年小限星座。"""
    by, bm, bd = (int(x) for x in chart.birth_local[:10].split("-"))

    def month_start(m):
        y = by + (bm - 1 + m) // 12
        mo = (bm - 1 + m) % 12 + 1
        return f"{y:04d}-{mo:02d}-{min(bd, calendar.monthrange(y, mo)[1]):02d}"

    fy, fm = (int(x) for x in start.split("-")[:2])
    m = max(0, (fy - by) * 12 + (fm - bm) - 1)
    while m > 0 and month_start(m) > start:
        m -= 1
    out = []
    while month_start(m) <= end:
        s, e = month_start(m), month_start(m + 1)
        if e > start:
            sign = (chart.ascendant.sign + m // 12 + m % 12) % 12
            lord = DOMICILE[sign]
            out.append({"start": s, "end": e, "sign": sign, "house": (sign - chart.ascendant.sign) % 12 + 1,
                        "lord": lord, "lord_house": chart.points[lord].house})
        m += 1
    return out
