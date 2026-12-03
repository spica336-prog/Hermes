"""產生瀏覽器版計算核心的比對資料：隨機出生資料 → Python 版（Skyfield + DE440s）結果。

  HERMES_EPHEMERIS=de440s.bsp PYTHONPATH=../../api:../../calc python make_reference.py N OUT.json
"""
import json, random, sys
from datetime import date, timedelta
from hermes_api.main import BirthData, _analysis

ZONES = ["Asia/Taipei", "Asia/Shanghai", "Asia/Hong_Kong", "Asia/Tokyo", "Europe/London", "Europe/Berlin", "Europe/Paris",
         "America/New_York", "America/Chicago", "America/Los_Angeles", "America/Sao_Paulo", "Australia/Sydney",
         "Asia/Kolkata", "Africa/Cairo", "Pacific/Auckland", "LMT", "UTC+08:00", "UTC-05:30", "UTC+00:00"]

def main(n, out):
    rng = random.Random(42)
    cases = []
    # 夏令時間邊界與特殊例
    fixed = [
        ("1979-07-01T00:30", "Asia/Taipei", 25.03, 121.56), ("1990-05-15T14:30", "Asia/Taipei", 25.033, 121.5654),
        ("2021-03-14T02:30", "America/New_York", 40.7, -74.0), ("2021-11-07T01:30", "America/New_York", 40.7, -74.0),
        ("1879-03-14T11:30", "LMT", 48.4, 9.99), ("1900-01-01T00:00", "Europe/Berlin", 52.5, 13.4),
        ("1945-09-20T23:59", "Europe/London", 51.5, -0.1), ("2149-06-01T12:00", "UTC+00:00", 0.0, 0.0),
        ("1851-01-01T06:00", "Asia/Tokyo", 35.7, 139.7), ("1918-04-01T12:00", "America/Chicago", 41.9, -87.6),
    ]
    for b, tz, lat, lon in fixed:
        cases.append({"birth_local": b, "tz": tz, "latitude": lat, "longitude": lon, "on": "2026-12-03"})
    start = date(1851, 1, 1).toordinal()
    end = date(2148, 1, 1).toordinal()
    while len(cases) < n:
        d = date.fromordinal(rng.randint(start, end))
        b = f"{d.isoformat()}T{rng.randint(0, 23):02d}:{rng.randint(0, 59):02d}"
        on = date.fromordinal(d.toordinal() + rng.randint(0, 95 * 365))
        cases.append({"birth_local": b, "tz": rng.choice(ZONES), "latitude": round(rng.uniform(-60, 66), 4),
                      "longitude": round(rng.uniform(-180, 180), 4), "on": on.isoformat()})
    results = []
    for c in cases:
        data = BirthData(birth_local=c["birth_local"], tz=c["tz"], latitude=c["latitude"], longitude=c["longitude"])
        try:
            results.append(_analysis(data, date.fromisoformat(c["on"])))
        except Exception as exc:
            results.append({"error": str(exc)})
    json.dump({"cases": cases, "results": results}, open(out, "w"), ensure_ascii=False, default=str)

if __name__ == "__main__":
    main(int(sys.argv[1]), sys.argv[2])
