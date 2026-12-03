"""命令列：python -m hermes_calc "1990-05-15T14:30" Asia/Taipei 25.0330 121.5654 [--json]"""

from __future__ import annotations

import argparse
import json

from datetime import date

from . import timing
from .chart import compute_chart, format_position
from .tables import SIGNS_ZH
from .tables import PLANETS_ZH

LOTS_ZH = {
    "fortune": "幸運點", "spirit": "精神點", "eros": "愛欲點", "necessity": "必然點",
    "courage": "勇氣點", "victory": "勝利點", "nemesis": "報應點",
}


def main() -> None:
    parser = argparse.ArgumentParser(description="計算赫密斯占星本命盤")
    parser.add_argument("birth_local", help="當地出生時間，例如 1990-05-15T14:30")
    parser.add_argument("tz", help="IANA 時區，例如 Asia/Taipei")
    parser.add_argument("latitude", type=float, help="緯度，北緯為正")
    parser.add_argument("longitude", type=float, help="經度，東經為正")
    parser.add_argument("--json", action="store_true", help="輸出完整 JSON")
    parser.add_argument("--on", help="查詢時運的日期，預設今天，例如 2026-12-03")
    args = parser.parse_args()

    chart = compute_chart(args.birth_local, args.tz, args.latitude, args.longitude)
    if args.json:
        print(json.dumps(chart.to_dict(), ensure_ascii=False, indent=2))
        return

    print(f"出生（UTC）：{chart.birth_utc}　{'日生盤' if chart.is_day else '夜生盤'}（太陽高度 {chart.sun_altitude:.2f}°）")
    print(f"上升：{format_position(chart.ascendant.longitude)}　天頂：{format_position(chart.midheaven.longitude)}")
    for w in chart.warnings:
        print(f"⚠ {w}")
    print()
    print(f"{'行星':<6}{'位置':<12}{'宮':>3}  {'速度':>8}  {'總分':>4}")
    for name, p in chart.points.items():
        d = chart.dignities.get(name)
        score = f"{d['total_score']:>4}" if d else "    "
        speed = f"{p.speed:>8.3f}" if p.speed is not None else "        "
        rx = "℞" if p.retrograde else " "
        print(f"{PLANETS_ZH[name]:<6}{format_position(p.longitude):<12}{p.house:>3}  {speed}{rx} {score}")
    print()
    for key, zh in LOTS_ZH.items():
        lot = chart.lots[key]
        witness = "看得見" if lot["ruler_witnesses"] else "不合意"
        print(f"{zh}：{format_position(lot['longitude'])} 第 {lot['house']} 宮，定位星 {PLANETS_ZH[lot['ruler']]}（第 {lot['ruler_house']} 宮，{witness}）")
    print(f"幸運點與精神點：{chart.lots['fortune_spirit_relation']}")

    on = date.fromisoformat(args.on) if args.on else date.today()
    year = timing.profection(chart, on)
    print()
    print(f"{on}：{year['age']} 歲，小限第 {year['house']} 宮（{SIGNS_ZH[year['sign']]}），年主星 {PLANETS_ZH[year['lord_of_year']]}")
    for lot in ("fortune", "spirit"):
        cur = timing.zodiacal_releasing(chart, lot, on=on)["current"]
        if cur:
            parts = []
            for level in ("level1", "level2", "level3"):
                p = cur[level]
                mark = "（高峰）" if p["fortune_angle"] else ""
                mark += "（解結）" if p["loosing_of_bond"] else ""
                parts.append(f"{SIGNS_ZH[p['sign']]}{mark} {p['start']}～{p['end']}")
            print(f"黃道釋放・{LOTS_ZH[lot]}：" + " ／ ".join(parts))


if __name__ == "__main__":
    main()
