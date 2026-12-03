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

## api：後端（第 4 步 · 階段 3）

FastAPI 服務，提供登入、客戶資料與星盤計算。單一帳號，以 `HERMES_PASSWORD` 登入。

```bash
cd api
pip install -e ../calc -e ".[dev]"
export HERMES_PASSWORD=你的密碼 HERMES_SECRET=一串隨機字 HERMES_EPHEMERIS=/path/to/de440.bsp
# 本機用 http 時：export HERMES_COOKIE_SECURE=0
# 正式環境：export DATABASE_URL=postgresql+psycopg://…（未設定時用本機 SQLite hermes.db）
uvicorn hermes_api.main:app --port 8000
python -m pytest
```

## web：網頁工作台（第 4 步 · 階段 3）

Next.js 前端，`/api/*` 轉給後端（`HERMES_API_URL`，預設 `http://127.0.0.1:8000`）。

```bash
cd web
npm install
npm run dev        # 開發：http://localhost:3000
npm run build && npm start   # 正式
```

| 畫面 | 內容 |
| --- | --- |
| 客戶列表 | 搜尋姓名、出生地、備註；顯示太陽與上升星座 |
| 新增／編輯客戶 | 出生時間、時區（IANA／LMT／UTC±HH:MM）、經緯度、時間來源、備註 |
| 工作台・星盤圖 | 整宮制圓盤，兩種樣式（星座對齊／上升度數在左），標出相位線與七個赫密斯點 |
| 工作台・主題切換 | 感情、事業、財務、健康：標出相關宮位與赫密斯點，總覽列出宮主星狀態 |
| 工作台・分頁 | 總覽、行星狀態（分數明細）、關係矩陣（相位、接納、主宰）、赫密斯點、本年時運（小限）、黃道釋放（精神點／幸運點，三層） |

## 獨立網頁版（不需伺服器）

整個工作台打包成一個網頁，在瀏覽器內計算星盤。客戶資料存在使用者自己的 Claude 帳號（只有本人看得到），
沒有 Claude 環境時改存本機瀏覽器；可匯出／匯入 JSON 備份。

星曆不直接放 JPL 檔，而是先用 Skyfield + DE440s 算出各行星視黃經緯、恆星時修正、黃赤交角與 ΔT，
擬合成切比雪夫多項式（1850–2149 年，約 5.8MB），瀏覽器只需計算多項式。

```bash
cd calc/tools
HERMES_EPHEMERIS=/path/to/de440s.bsp python build_series.py hermes-series.bin
HERMES_EPHEMERIS=/path/to/de440s.bsp python verify_series.py hermes-series.bin   # 與 Skyfield 直接計算比對

cd ../../web
node scripts/build-standalone.mjs ../calc/tools/hermes-series.bin   # → dist-standalone/

# 與 Python 版逐項比對（星座、宮位、分數、相位、赫密斯點、小限、黃道釋放）
cd scripts && HERMES_EPHEMERIS=/path/to/de440s.bsp PYTHONPATH=../../api:../../calc python make_reference.py 1500 /tmp/ref.json
cd .. && npx esbuild scripts/compare-engine.ts --bundle --platform=node --outfile=/tmp/cmp.cjs && node /tmp/cmp.cjs ../calc/tools/hermes-series.bin /tmp/ref.json
```

比對結果（1,500 張隨機星盤，含各時區、LMT、夏令時間邊界）：所有星座、宮位、分數、相位、接納、主宰、
赫密斯點、小限與黃道釋放日期都與 Python 版一致；行星位置最大差 1.2 角秒（發生在行星接近太陽時）。
