"""以 Acon 提供的 50 位名人出生資料計算星盤，輸出供與 astrotheme 對照的 CSV。

用法：HERMES_EPHEMERIS=/path/de440s.bsp python validation/compute_celebrities.py 名人.xlsx > ours.csv

時區：1880 至 1900 年代以前、當地尚未採用標準時區的出生地，用出生地地方平時（LMT）；
其餘用 IANA 時區（含歷史夏令時間）。19 世紀波希米亞用首都平時（布拉格），英格蘭用格林威治時間。
"""

import csv
import re
import sys

import openpyxl

from hermes_calc import compute_chart

TZ = {
    1: "LMT", 2: "Europe/Warsaw", 4: "Europe/Prague", 5: "LMT",
    7: "America/New_York", 8: "Europe/London", 9: "Pacific/Honolulu",
    10: "Europe/London", 11: "America/New_York", 12: "Europe/London", 14: "Europe/Berlin", 16: "Europe/London",
    17: "America/Los_Angeles", 18: "America/Los_Angeles", 20: "Africa/Johannesburg", 21: "America/Chicago", 23: "America/New_York", 25: "LMT", 26: "LMT", 27: "Europe/Madrid",
    28: "America/Mexico_City", 29: "America/New_York", 30: "LMT",
    33: "America/Chicago", 34: "America/Detroit", 35: "Europe/London", 36: "Europe/London",
    38: "America/New_York", 39: "America/Los_Angeles",
    40: "America/Los_Angeles", 41: "America/New_York", 43: "America/New_York", 44: "America/Detroit", 45: "America/Los_Angeles",
    47: "America/Chicago", 48: "Europe/London",
    }
# 早於 DE440s（1849 年）或使用儒略曆，本次不驗證
# Acon 決定刪除：出生時間與 astrotheme 不一致的 7 位，以及 1940 年代前美國城市時區易判斷錯的 3 位
REMOVED = {3, 6, 13, 22, 37, 46, 50, 15, 19, 42}
SKIPPED = {24: "1452 年，早於星曆範圍且為儒略曆", 31: "1756 年，早於 DE440s", 32: "1770 年，早於 DE440s", 49: "1844 年，早於 DE440s"}


def dms(text: str) -> float:
    m = re.fullmatch(r"(\d+)°(\d+)'([NSEW])", text.strip())
    value = int(m.group(1)) + int(m.group(2)) / 60
    return -value if m.group(3) in "SW" else value


def main(path: str) -> None:
    ws = openpyxl.load_workbook(path, data_only=True).worksheets[0]
    out = csv.writer(sys.stdout)
    out.writerow(["id", "name", "tz", "sun", "moon", "mercury", "mars", "saturn", "asc", "mc"])
    for row in ws.iter_rows(min_row=2, values_only=True):
        pid, name, date, time, lat, lon = row[0], row[2], row[5], row[6], row[9], row[10]
        if pid is None or pid in SKIPPED or pid in REMOVED:
            continue
        chart = compute_chart(f"{date}T{time}", TZ[pid], dms(lat), dms(lon))
        p = chart.points
        out.writerow([pid, name, TZ[pid]] + [
            round(v, 4) for v in (
                p["sun"].longitude, p["moon"].longitude, p["mercury"].longitude,
                p["mars"].longitude, p["saturn"].longitude,
                chart.ascendant.longitude, chart.midheaven.longitude,
            )
        ])


if __name__ == "__main__":
    main(sys.argv[1])
