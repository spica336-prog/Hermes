"""上升點、天頂與月亮平均交點。

Skyfield 只算天體位置，這三個點依標準球面天文公式自行計算：
- 恆星時與黃赤交角取自 Skyfield（視恆星時、真黃赤交角）。
- 平均交點用 Meeus《Astronomical Algorithms》第 2 版式 47.7。
"""

from __future__ import annotations

import math

from skyfield.nutationlib import iau2000b_radians, mean_obliquity


def true_obliquity(t) -> float:
    """真黃赤交角（度）。"""
    _, d_eps = iau2000b_radians(t)
    eps0_arcsec = mean_obliquity(t.tdb)
    return eps0_arcsec / 3600.0 + math.degrees(d_eps)


def ramc(t, longitude: float) -> float:
    """地方視恆星時換算的赤經（度）。東經為正。"""
    return (t.gast * 15.0 + longitude) % 360.0


def midheaven(t, longitude: float) -> float:
    r = math.radians(ramc(t, longitude))
    eps = math.radians(true_obliquity(t))
    return math.degrees(math.atan2(math.sin(r), math.cos(r) * math.cos(eps))) % 360.0


def ascendant(t, latitude: float, longitude: float) -> float:
    """上升點：黃道與東方地平線的交點。"""
    r = math.radians(ramc(t, longitude))
    eps = math.radians(true_obliquity(t))
    phi = math.radians(latitude)
    y = math.cos(r)
    x = -(math.sin(eps) * math.tan(phi) + math.cos(eps) * math.sin(r))
    return math.degrees(math.atan2(y, x)) % 360.0


def mean_node(t) -> float:
    """月亮平均升交點（北交點）黃經（度）。"""
    T = (t.tt - 2451545.0) / 36525.0
    omega = (
        125.0445479
        - 1934.1362891 * T
        + 0.0020754 * T**2
        + T**3 / 467441.0
        - T**4 / 60616000.0
    )
    return omega % 360.0
