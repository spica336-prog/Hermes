"""行星位置：以 Skyfield 讀取 JPL 星曆，輸出回歸黃道（當日春分點）視經度與每日速度。

星曆檔路徑由環境變數 HERMES_EPHEMERIS 指定（正式環境用 de440.bsp，涵蓋 1550–2650 年）。
未指定時改用 skyfield-data 附帶的 de421.bsp（涵蓋 1900–2050 年），僅供開發與測試。
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache

from skyfield.api import Loader, load_file
from skyfield.framelib import ecliptic_frame

# 名稱 → JPL 星曆中的目標。外行星用行星系質心，對占星精度而言差異可忽略。
BODIES = {
    "sun": "sun",
    "moon": "moon",
    "mercury": "mercury",
    "venus": "venus",
    "mars": "mars barycenter",
    "jupiter": "jupiter barycenter",
    "saturn": "saturn barycenter",
    "uranus": "uranus barycenter",
    "neptune": "neptune barycenter",
    "pluto": "pluto barycenter",
}


@dataclass(frozen=True)
class BodyPosition:
    name: str
    longitude: float  # 0–360，回歸黃道
    latitude: float
    speed: float  # 每日經度變化（度），負值為逆行

    @property
    def retrograde(self) -> bool:
        return self.speed < 0


def _default_ephemeris_path() -> str:
    path = os.environ.get("HERMES_EPHEMERIS")
    if path:
        return path
    try:
        import skyfield_data  # type: ignore

        return os.path.join(skyfield_data.get_skyfield_data_path(), "de421.bsp")
    except ImportError as exc:  # pragma: no cover
        raise RuntimeError(
            "找不到星曆檔：請設定 HERMES_EPHEMERIS 指向 de440.bsp，或安裝 skyfield-data"
        ) from exc


@lru_cache(maxsize=1)
def ephemeris():
    return load_file(_default_ephemeris_path())


@lru_cache(maxsize=1)
def timescale():
    # builtin=True：使用 Skyfield 內建的 ΔT 與閏秒表，不需連網下載
    return Loader(os.path.expanduser("~/.skyfield")).timescale(builtin=True)


def _ecliptic_lonlat(t, target: str) -> tuple[float, float]:
    eph = ephemeris()
    earth = eph["earth"]
    apparent = earth.at(t).observe(eph[target]).apparent()
    lat, lon, _ = apparent.frame_latlon(ecliptic_frame)
    return float(lon.degrees % 360.0), float(lat.degrees)


def _signed_delta(a: float, b: float) -> float:
    """a − b，換算到 −180 至 180 度。"""
    return (a - b + 180.0) % 360.0 - 180.0


def body_positions(t) -> dict[str, BodyPosition]:
    """計算十顆行星在時刻 t 的位置與速度。速度以前後各 0.5 日的差分求得。"""
    ts = timescale()
    before = ts.tt_jd(t.tt - 0.5)
    after = ts.tt_jd(t.tt + 0.5)
    result: dict[str, BodyPosition] = {}
    for name, target in BODIES.items():
        lon, lat = _ecliptic_lonlat(t, target)
        lon_before, _ = _ecliptic_lonlat(before, target)
        lon_after, _ = _ecliptic_lonlat(after, target)
        speed = _signed_delta(lon_after, lon_before)
        result[name] = BodyPosition(name, lon, lat, speed)
    return result


def sun_altitude(t, latitude: float, longitude: float) -> float:
    """太陽在出生地的視高度角（度，不含大氣折射）。"""
    from skyfield.api import wgs84

    eph = ephemeris()
    place = eph["earth"] + wgs84.latlon(latitude, longitude)
    alt, _, _ = place.at(t).observe(eph["sun"]).apparent().altaz()
    return float(alt.degrees)
