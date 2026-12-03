# Hermes：赫密斯占星 APP

給占星師替客戶解盤用的網頁工具。規格與規劃文件：

- 技法體系規格書：https://claude.ai/artifact/8Zw6TTBTncQwiSt5yVoE5m
- 產品規劃書：https://claude.ai/artifact/GqRWLcXiBS6ZnpeV7bwAjV
- 技術架構：https://claude.ai/artifact/8Td6b3b4LJZPGVPc6a8TBn

## calc：計算核心（第 4 步 · 階段 1、2）

Python 套件 `hermes_calc`，輸入出生資料，輸出星盤、行星尊貴與分數、七個赫密斯點。

```bash
cd calc
pip install -e ".[dev]"
python -m hermes_calc "1990-05-15T14:30" Asia/Taipei 25.0330 121.5654
python -m hermes_calc "1990-05-15T14:30" Asia/Taipei 25.0330 121.5654 --json
python -m pytest
```

星曆檔：正式環境請下載 JPL `de440.bsp`（1550–2650 年），並設定環境變數
`HERMES_EPHEMERIS=/path/to/de440.bsp`。未設定時使用 `skyfield-data` 附帶的
`de421.bsp`（1900–2050 年），僅供開發與測試。

| 模組 | 內容 |
| --- | --- |
| `ephemeris.py` | 十顆行星的回歸黃道視經度與每日速度（Skyfield + JPL 星曆） |
| `angles.py` | 上升點、天頂、月亮平均交點、真黃赤交角 |
| `chart.py` | 時區換算（IANA 時區含歷史夏令時間、出生地地方平時 LMT、固定偏移）、星座、整宮制、日夜盤、邊界警示 |
| `tables.py` | 廟旺陷弱、三分性（多羅修斯）、埃及界、外觀 |
| `dignity.py` | 本質尊貴、日夜陣營、偶然狀態與分數 |
| `lots.py` | 七個赫密斯點、定位星與視線 |
| `relations.py` | 以星座判斷的相位、視線與不合意、入相出相、接納、主宰、圍攻 |
| `timing.py` | 年度小限法、黃道釋放（回歸年，三層，含解結與高峰期） |

實盤驗證：見 `calc/validation/README.md`（50 位名人與 astrotheme 對照）。

加上 `--on 2026-12-03` 可指定查詢時運的日期。
