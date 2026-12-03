"""把 Skyfield + DE440s 的計算結果擬合成切比雪夫多項式，供瀏覽器版使用。"""
import os
import numpy as np
from skyfield.api import load_file, Loader
from skyfield.framelib import ecliptic_frame
from skyfield.nutationlib import iau2000b_radians, mean_obliquity

EPH = load_file(os.environ.get('HERMES_EPHEMERIS', 'de440s.bsp'))  # 需涵蓋 1850–2149 年，例如 de440s.bsp
TS = Loader('/tmp').timescale(builtin=True)
EARTH = EPH['earth']
TARGETS = {
    "sun": "sun", "moon": "moon", "mercury": "mercury", "venus": "venus", "mars": "mars barycenter",
    "jupiter": "jupiter barycenter", "saturn": "saturn barycenter", "uranus": "uranus barycenter",
    "neptune": "neptune barycenter", "pluto": "pluto barycenter",
}
JD0 = 2396758.5   # 1850-01-01 UT1
JD1 = 2506326.5   # 2149-12-27 UT1（= JD0 + 64 × 1712，各區間長度都能整除）


def body_lonlat(name, jd_ut1):
    t = TS.ut1_jd(jd_ut1)
    lat, lon, _ = EARTH.at(t).observe(EPH[TARGETS[name]]).apparent().frame_latlon(ecliptic_frame)
    return lon.degrees, lat.degrees


def era_deg(jd_ut1):
    d = jd_ut1 - 2451545.0
    return (360.0 * (0.7790572732640 + 0.00273781191135448 * d + (d % 1.0))) % 360.0


def sidereal_obliquity_dt(jd_ut1):
    t = TS.ut1_jd(jd_ut1)
    gast_minus_era = (t.gast * 15.0 - era_deg(jd_ut1) + 180.0) % 360.0 - 180.0
    _, d_eps = iau2000b_radians(t)
    obl = mean_obliquity(t.tdb) / 3600.0 + np.degrees(d_eps)
    delta_t = (t.tt - jd_ut1) * 86400.0
    return gast_minus_era, obl, delta_t


def cheb_nodes(n):
    k = np.arange(n + 1)
    return np.cos(np.pi * (k + 0.5) / (n + 1))  # n+1 個切比雪夫節點，x ∈ (−1, 1)


def fit_values(values, n):
    """values: (..., n+1) 在 cheb_nodes(n) 上的取樣 → 係數 (..., n+1)。"""
    x = cheb_nodes(n)
    V = np.polynomial.chebyshev.chebvander(x, n)  # (n+1, n+1)
    return np.linalg.solve(V, values.T).T


def evaluate(coefs, x):
    return np.polynomial.chebyshev.chebval(x, coefs.T) if coefs.ndim > 1 else np.polynomial.chebyshev.chebval(x, coefs)


def unwrap_rows(a):
    return np.unwrap(a, period=360.0, axis=-1)
