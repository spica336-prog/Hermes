"""產生瀏覽器版用的星曆擬合檔 hermes-series.bin。

  python build_series.py OUTPUT.bin

格式（little-endian）：
  "HRMS" | uint32 標頭長度 | 標頭 JSON（補空白到 8 的倍數）| float64 區塊 | float32 區塊
每個序列有 count 個區間，每區間長 L 日、n 次多項式。第 0 個係數存在 float64 區塊，其餘 n 個存在 float32 區塊。
時間引數一律為 UT1 儒略日。經度在每個區間內已展開（不跳 360°），使用時取 mod 360。
"""
import json, struct, sys
import numpy as np
from series_lib import *

# name: ((L, n) 經度, (L, n) 緯度)。緯度只供顯示，精度要求較低。
CONFIG = {
    "moon": ((8, 18), (8, 10)), "sun": ((16, 10), (64, 10)), "mercury": ((16, 14), (64, 10)),
    "venus": ((16, 12), (64, 10)), "mars": ((16, 10), (64, 10)), "jupiter": ((32, 12), (64, 10)),
    "saturn": ((32, 12), (64, 10)), "uranus": ((32, 12), (64, 10)), "neptune": ((32, 12), (64, 10)),
    "pluto": ((32, 12), (64, 10)),
}
AUX = {"gast_minus_era": (16, 10), "obliquity": (16, 10), "delta_t": (16, 6)}


def sample(fn, L, n):
    count = int(np.ceil((JD1 - JD0) / L))
    x = cheb_nodes(n)
    starts = JD0 + L * np.arange(count)
    jd = (starts[:, None] + (x[None, :] + 1) * L / 2)
    return count, jd


def series():
    out = []
    for name, cfg in CONFIG.items():
        for comp, (L, deg) in zip(("lon", "lat"), cfg):
            count, jd = sample(None, L, deg)
            lon, lat = body_lonlat(name, jd.ravel())
            v = (lon if comp == "lon" else lat).reshape(count, deg + 1)
            if comp == "lon":
                v = unwrap_rows(v)
            out.append((f"{name}.{comp}", L, deg, count, fit_values(v, deg)))
            print(name, comp, file=sys.stderr)
    for i, (name, (L, n)) in enumerate(AUX.items()):
        count, jd = sample(None, L, n)
        vals = sidereal_obliquity_dt(jd.ravel())[i].reshape(count, n + 1)
        out.append((name, L, n, count, fit_values(vals, n)))
    return out


def main(path):
    items = series()
    header = {"jd0": JD0, "jd1": JD1, "series": []}
    f64, f32 = [], []
    off64 = off32 = 0
    for name, L, n, count, c in items:
        header["series"].append({"name": name, "L": L, "n": n, "count": count, "off64": off64, "off32": off32})
        c0 = c[:, 0].copy()
        if name.endswith(".lon"):
            c0 %= 360.0
        f64.append(c0.astype("<f8"))
        f32.append(c[:, 1:].astype("<f4").ravel())
        off64 += count
        off32 += count * n
    h = json.dumps(header).encode()
    h += b" " * ((-len(h) - 8) % 8)
    with open(path, "wb") as fh:
        fh.write(b"HRMS" + struct.pack("<I", len(h)) + h)
        fh.write(np.concatenate(f64).tobytes())
        fh.write(np.concatenate(f32).tobytes())


if __name__ == "__main__":
    main(sys.argv[1])
