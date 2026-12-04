"""計算核心的對照測試。

參考值：
- Meeus《Astronomical Algorithms》第 2 版：例 25.b（太陽）、例 47.a（月亮）、
  例 22.a（黃赤交角）、式 47.7（平均交點，1987-04-10 為 11.2531°）。
- 上升點以「逐度搜尋東方地平線上的黃道點」的獨立數值方法對照。
"""

import math
import os

import pytest

from hermes_calc import angles, compute_chart
from hermes_calc.dignity import essential, mercury_is_diurnal
from hermes_calc.ephemeris import _ecliptic_lonlat, timescale
from hermes_calc.lots import sign_relation
from hermes_calc.tables import face_ruler, term_ruler

ARCSEC = 1 / 3600


def close(a, b, tol):
    return abs((a - b + 180) % 360 - 180) <= tol


@pytest.fixture(scope="module")
def ts():
    return timescale()


# ── 基礎層 ──────────────────────────────────────────────

def test_sun_meeus_25b(ts):
    lon, _ = _ecliptic_lonlat(ts.tt(1992, 10, 13), "sun")
    assert close(lon, 199 + 54 / 60 + 21.818 / 3600, 2 * ARCSEC)


def test_moon_meeus_47a(ts):
    lon, _ = _ecliptic_lonlat(ts.tt(1992, 4, 12), "moon")
    assert close(lon, 133.167265, 10 * ARCSEC)


def test_obliquity_meeus_22a(ts):
    assert abs(angles.true_obliquity(ts.tt(1987, 4, 10)) - (23 + 26 / 60 + 36.850 / 3600)) < 0.5 * ARCSEC


def test_mean_node_meeus(ts):
    assert abs(angles.mean_node(ts.tt(1987, 4, 10)) - 11.2531) < 0.0001


def _numeric_ascendant(t, lat, lon):
    r = math.radians(angles.ramc(t, lon))
    e = math.radians(angles.true_obliquity(t))
    p = math.radians(lat)
    best = None
    for i in range(0, 360000, 5):
        L = math.radians(i / 1000)
        ra = math.atan2(math.sin(L) * math.cos(e), math.cos(L))
        dec = math.asin(math.sin(e) * math.sin(L))
        h = r - ra
        alt = math.asin(math.sin(p) * math.sin(dec) + math.cos(p) * math.cos(dec) * math.cos(h))
        if math.sin(h) < 0 and (best is None or abs(alt) < best[0]):
            best = (abs(alt), i / 1000)
    return best[1]


@pytest.mark.parametrize(
    "when,lat,lon",
    [
        ((1990, 5, 15, 6.5), 25.03, 121.56),
        ((2000, 1, 1, 0), 51.5, 0.0),
        ((1975, 11, 3, 20), -33.9, 151.2),
        ((1962, 8, 20, 12), 64.1, -21.9),
    ],
)
def test_ascendant_matches_horizon_search(ts, when, lat, lon):
    t = ts.utc(*when)
    assert close(angles.ascendant(t, lat, lon), _numeric_ascendant(t, lat, lon), 0.01)


def test_taiwan_historical_dst():
    # 台灣 1979 年 7 月實施夏令時間（UTC+9），當地 12:00 應為 UTC 03:00
    chart = compute_chart("1979-07-15T12:00", "Asia/Taipei", 25.03, 121.56)
    assert chart.birth_utc.startswith("1979-07-15T03:00")


def test_rejects_aware_datetime():
    from datetime import datetime, timezone
    with pytest.raises(ValueError):
        compute_chart(datetime(1990, 1, 1, tzinfo=timezone.utc), "UTC", 0, 0)


# ── 星盤 ────────────────────────────────────────────────

@pytest.fixture(scope="module")
def day_chart():
    return compute_chart("1990-05-15T14:30", "Asia/Taipei", 25.0330, 121.5654)


@pytest.fixture(scope="module")
def night_chart():
    return compute_chart("1990-05-15T23:30", "Asia/Taipei", 25.0330, 121.5654)


def test_whole_sign_houses(day_chart):
    asc_sign = day_chart.ascendant.sign
    for p in day_chart.points.values():
        assert p.house == (p.sign - asc_sign) % 12 + 1


def test_sect(day_chart, night_chart):
    assert day_chart.is_day and day_chart.sun_altitude > 0
    assert not night_chart.is_day and night_chart.sun_altitude < 0


def test_ascendant_boundary_warning(day_chart):
    # 此盤上升天秤 1°38′，距交界不到 2°
    assert any("上升點" in w for w in day_chart.warnings)


def test_retrograde_flag(day_chart):
    assert day_chart.points["mercury"].retrograde  # 1990-05 水星逆行
    assert not day_chart.points["sun"].retrograde


# ── 尊貴 ────────────────────────────────────────────────

def test_term_and_face_tables():
    assert term_ruler(0, 5.9) == "jupiter" and term_ruler(0, 6.0) == "venus"
    assert term_ruler(11, 29.5) == "saturn"
    assert face_ruler(0, 5) == "mars" and face_ruler(0, 15) == "sun" and face_ruler(1, 5) == "mercury"
    assert face_ruler(11, 25) == "mars"


def test_essential_examples():
    jup = essential("jupiter", 3, 9.5, is_day=True)  # 木星巨蟹：入旺
    assert jup["exaltation"] and not jup["peregrine"]
    moon = essential("moon", 9, 24.3, is_day=True)  # 月亮摩羯：落陷、遊走
    assert moon["detriment"] and moon["peregrine"]
    sat = essential("saturn", 0, 10, is_day=True)  # 土星白羊：入弱，且為火象三分性協同主星
    assert sat["fall"] and sat["triplicity_participating"]


def test_jupiter_score_breakdown(day_chart):
    j = day_chart.dignities["jupiter"]
    # 入旺 +4、第 10 宮 +5、順行 +4、快速 +2、屬日間陣營 +2、被廟主月亮（摩羯，對分）接納 +2
    assert j["total_score"] == 19


def test_mercury_sect():
    assert mercury_is_diurnal(sun_lon=54.0, mercury_lon=38.0)  # 晨星
    assert not mercury_is_diurnal(sun_lon=54.0, mercury_lon=70.0)  # 昏星


# ── 赫密斯點 ────────────────────────────────────────────

def _lot(chart, a, b):
    lon = {n: p.longitude for n, p in chart.points.items()}
    lon.update({n: v["longitude"] for n, v in chart.lots.items() if isinstance(v, dict)})
    return (chart.ascendant.longitude + lon[b] - lon[a]) % 360


def test_fortune_spirit_day(day_chart):
    assert close(day_chart.lots["fortune"]["longitude"], _lot(day_chart, "sun", "moon"), 1e-6)
    assert close(day_chart.lots["spirit"]["longitude"], _lot(day_chart, "moon", "sun"), 1e-6)


def test_fortune_spirit_reverse_at_night(night_chart):
    assert close(night_chart.lots["fortune"]["longitude"], _lot(night_chart, "moon", "sun"), 1e-6)
    assert close(night_chart.lots["spirit"]["longitude"], _lot(night_chart, "sun", "moon"), 1e-6)


def test_other_lots_not_reversed_at_night(night_chart):
    assert close(night_chart.lots["eros"]["longitude"], _lot(night_chart, "spirit", "venus"), 1e-6)
    assert close(night_chart.lots["nemesis"]["longitude"], _lot(night_chart, "saturn", "fortune"), 1e-6)


def test_fortune_spirit_symmetric_about_ascendant(day_chart):
    asc = day_chart.ascendant.longitude
    f = day_chart.lots["fortune"]["longitude"]
    s = day_chart.lots["spirit"]["longitude"]
    assert close((f - asc) % 360, (asc - s) % 360, 1e-6)


def test_sign_relation():
    assert sign_relation(0, 0) == "conjunction"
    assert sign_relation(0, 4) == "trine"
    assert sign_relation(0, 1) == "aversion" and sign_relation(0, 7) == "aversion"
    assert sign_relation(11, 1) == "sextile"


# ── 時區與世界時 ────────────────────────────────────────

needs_de440 = pytest.mark.skipif(
    not os.environ.get("HERMES_EPHEMERIS"), reason="1879 年超出 de421 範圍，需設定 HERMES_EPHEMERIS 指向 DE440"
)


@needs_de440
def test_lmt_offset_from_longitude():
    # 烏爾姆東經 10°：地方平時比格林威治早 40 分鐘
    chart = compute_chart("1879-03-14T11:30", "LMT", 48.4, 10.0)
    assert chart.birth_utc.startswith("1879-03-14T10:50")


def test_fixed_offset():
    chart = compute_chart("1929-01-15T12:00", "UTC-06:00", 33.75, -84.38)
    assert chart.birth_utc.startswith("1929-01-15T18:00")


@needs_de440
def test_civil_time_read_as_ut1():
    # 愛因斯坦：astrotheme／astro.com 為上升巨蟹 11°38′、天頂雙魚 12°50′。
    # 若誤用 Skyfield 的 UTC，1879 年會差約 50 秒，天頂偏 13′。
    chart = compute_chart("1879-03-14T11:30", "LMT", 48.4, 10.0)
    assert close(chart.midheaven.longitude, 330 + 12 + 50 / 60, 2 / 60)
    assert close(chart.ascendant.longitude, 90 + 11 + 38 / 60, 2 / 60)


# ── 行星關係 ────────────────────────────────────────────
# 範例盤（1990-05-15 14:30 台北）：太陽金牛 24°、月亮摩羯 24°、水星金牛 8°℞、金星白羊 12°、
# 火星雙魚 18°、木星巨蟹 9°、土星摩羯 25°℞，上升天秤

from datetime import date

from hermes_calc import timing


def test_sign_based_aspects(day_chart):
    pairs = day_chart.relations["pairs"]
    assert pairs["sun-moon"]["aspect"] == "trine" and pairs["sun-moon"]["tight"]
    assert pairs["moon-saturn"]["aspect"] == "conjunction"
    assert pairs["venus-mars"]["aspect"] == "aversion" and not pairs["venus-mars"]["witnessing"]


def test_applying_flag(day_chart):
    # 月亮 24°20′ 快速追上土星 25°15′：入相
    assert day_chart.relations["pairs"]["moon-saturn"]["applying"] is True


def test_reception(day_chart):
    # 火星在雙魚，廟主木星在巨蟹，與雙魚三分：木星接納火星
    assert day_chart.relations["planets"]["mars"]["received_by_domicile_lord"]
    assert day_chart.relations["pairs"]["mars-jupiter"]["reception"]["jupiter_receives_mars"] == "domicile"


def test_overcoming(day_chart):
    # 土星（摩羯）在金星（白羊）往後數第 10 個星座：上位四分
    assert "saturn" in day_chart.relations["planets"]["venus"]["overcome_by"]
    assert day_chart.relations["pairs"]["venus-saturn"]["overcoming"]["saturn_over_venus"] == "superior_square"


def test_enclosure_requires_both_malefics():
    from hermes_calc.relations import enclosure
    from types import SimpleNamespace as NS

    def pt(lon):
        return NS(longitude=lon)

    base = {"sun": pt(200), "moon": pt(250), "mercury": pt(185), "venus": pt(300), "jupiter": pt(330)}
    enclosed = NS(points={**base, "mars": pt(100), "saturn": pt(106), "venus": pt(103)})
    assert enclosure(enclosed, "venus") is not None
    free = NS(points={**base, "mars": pt(100), "saturn": pt(106), "jupiter": pt(104), "venus": pt(103)})
    assert enclosure(free, "venus") is None  # 木星的星體插在中間


# ── 時間預測 ────────────────────────────────────────────

def test_profection(day_chart):
    year = timing.profection(day_chart, date(2026, 12, 3))  # 36 歲，回到第 1 宮
    assert year["age"] == 36 and year["house"] == 1
    assert year["lord_of_year"] == "venus"  # 上升天秤
    assert timing.profection(day_chart, date(2027, 6, 1))["house"] == 2


def test_zodiacal_releasing_level1(day_chart):
    zr = timing.zodiacal_releasing(day_chart, "spirit", until_age=60)
    first, second = zr["periods"][0], zr["periods"][1]
    assert first["sign"] == day_chart.lots["spirit"]["sign"] == 10  # 水瓶，30 年
    assert first["end"] == "2020-05-14"  # 30 回歸年 = 10957.3 日，比 30 個曆年少約 1 日
    assert second["sign"] == 11  # 雙魚


def test_zodiacal_releasing_loosing_of_bond(day_chart):
    zr = timing.zodiacal_releasing(day_chart, "spirit", until_age=40)
    subs = zr["periods"][0]["sub"]  # 水瓶 30 年 = 360 個月，超過 12 星座合計 211 個月
    assert subs[0]["sign"] == 10 and not subs[0]["loosing_of_bond"]
    assert subs[12]["loosing_of_bond"] and subs[12]["sign"] == 4  # 跳到對宮獅子
    assert subs[-1]["end"] == zr["periods"][0]["end"]


def test_zodiacal_releasing_current(day_chart):
    zr = timing.zodiacal_releasing(day_chart, "fortune", on=date(2026, 12, 3))
    cur = zr["current"]
    assert cur["level1"]["start"] <= "2026-12-03" < cur["level1"]["end"]
    assert cur["level3"]["start"] <= "2026-12-03" <= cur["level3"]["end"]


@needs_de440
def test_transits_2027():
    from datetime import date
    from hermes_calc.transits import transits

    chart = compute_chart("1990-05-15T14:30", "Asia/Taipei", 25.033, 121.5654)
    r = transits(chart, date(2026, 12, 4))
    eclipses = [(e["date"], e["kind"]) for e in r["events"] if e["type"] == "eclipse"]
    assert eclipses == [("2027-02-06", "solar"), ("2027-02-21", "lunar"), ("2027-07-18", "lunar"),
                        ("2027-08-02", "solar"), ("2027-08-17", "lunar")]
    ingress = [(e["date"], e["planet"], e["sign"]) for e in r["events"] if e["type"] == "ingress" and e["planet"] == "jupiter"]
    assert ingress == [("2027-07-26", "jupiter", 5)]
    stations = [(e["planet"], e["direction"]) for e in r["events"] if e["type"] == "station" and e["planet"] == "mars"]
    assert stations == [("mars", "retrograde"), ("mars", "direct")]
    assert r["months"][0]["start"] == "2026-11-15" and r["months"][6]["sign"] == 7
