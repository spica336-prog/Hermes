"""星盤基礎層：時間換算、星座、整宮制、日夜盤、邊界警示，並串起其他模組。"""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import datetime
from zoneinfo import ZoneInfo

from . import angles, ephemeris
from .tables import SIGNS, SIGNS_ZH

ASC_BOUNDARY_DEG = 2.0  # 上升點距星座交界 2° 內提示
SECT_BOUNDARY_DEG = 1.0  # 太陽高度角 1° 內提示日夜盤邊界


@dataclass
class Point:
    name: str
    longitude: float
    sign: int
    degree: float  # 星座內度數 0–30
    house: int  # 整宮制 1–12
    speed: float | None = None
    latitude: float | None = None

    @property
    def retrograde(self) -> bool:
        return self.speed is not None and self.speed < 0


@dataclass
class Chart:
    birth_local: str
    timezone: str
    birth_utc: str
    latitude: float
    longitude: float
    ascendant: Point
    midheaven: Point
    points: dict[str, Point]
    is_day: bool
    sun_altitude: float
    warnings: list[str] = field(default_factory=list)
    dignities: dict = field(default_factory=dict)
    lots: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return asdict(self)


def sign_of(longitude: float) -> int:
    return int(longitude // 30) % 12


def whole_sign_house(longitude: float, asc_sign: int) -> int:
    return (sign_of(longitude) - asc_sign) % 12 + 1


def make_point(name: str, longitude: float, asc_sign: int, speed=None, latitude=None) -> Point:
    longitude %= 360.0
    return Point(
        name=name,
        longitude=round(longitude, 6),
        sign=sign_of(longitude),
        degree=round(longitude % 30.0, 6),
        house=whole_sign_house(longitude, asc_sign),
        speed=None if speed is None else round(speed, 6),
        latitude=None if latitude is None else round(latitude, 6),
    )


def format_position(longitude: float) -> str:
    """例：『金牛 23°14′』"""
    sign = sign_of(longitude)
    within = longitude % 30.0
    deg = int(within)
    minutes = int(round((within - deg) * 60))
    if minutes == 60:
        deg, minutes = deg + 1, 0
    return f"{SIGNS_ZH[sign]} {deg}°{minutes:02d}′"


def compute_chart(birth_local: datetime | str, tz: str, latitude: float, longitude: float) -> Chart:
    """計算本命盤。birth_local 為出生地當地時間（不含時區），tz 為 IANA 時區名稱，例如 Asia/Taipei。

    歷史夏令時間由 IANA 時區資料庫處理。東經、北緯為正。
    """
    from . import dignity, lots  # 避免循環匯入

    if isinstance(birth_local, str):
        birth_local = datetime.fromisoformat(birth_local)
    if birth_local.tzinfo is not None:
        raise ValueError("birth_local 請給當地時間，不要帶時區；時區用 tz 參數指定")
    aware = birth_local.replace(tzinfo=ZoneInfo(tz))
    ts = ephemeris.timescale()
    t = ts.from_datetime(aware)

    asc_lon = angles.ascendant(t, latitude, longitude)
    asc_sign = sign_of(asc_lon)
    mc_lon = angles.midheaven(t, longitude)

    bodies = ephemeris.body_positions(t)
    points = {
        name: make_point(name, b.longitude, asc_sign, b.speed, b.latitude)
        for name, b in bodies.items()
    }
    points["node"] = make_point("node", angles.mean_node(t), asc_sign)

    sun_alt = ephemeris.sun_altitude(t, latitude, longitude)
    is_day = sun_alt > 0

    warnings: list[str] = []
    asc_within = asc_lon % 30.0
    if asc_within < ASC_BOUNDARY_DEG or asc_within > 30.0 - ASC_BOUNDARY_DEG:
        warnings.append("上升點接近星座交界，出生時間些微誤差就可能換上升星座，建議校正出生時間")
    if abs(sun_alt) < SECT_BOUNDARY_DEG:
        warnings.append("太陽貼近地平線，日夜盤判定可能因出生時間誤差而改變")

    chart = Chart(
        birth_local=birth_local.isoformat(),
        timezone=tz,
        birth_utc=t.utc_iso(),
        latitude=latitude,
        longitude=longitude,
        ascendant=make_point("ascendant", asc_lon, asc_sign),
        midheaven=make_point("midheaven", mc_lon, asc_sign),
        points=points,
        is_day=is_day,
        sun_altitude=round(sun_alt, 4),
        warnings=warnings,
    )
    chart.dignities = dignity.assess_chart(chart)
    chart.lots = lots.compute_lots(chart)
    return chart


__all__ = ["Chart", "Point", "compute_chart", "format_position", "SIGNS"]
