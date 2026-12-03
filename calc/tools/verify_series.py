"""檢查 hermes-series.bin 與 Skyfield 直接計算的差異。"""
import json, struct, sys
import numpy as np
from series_lib import *

def load(path):
    b = open(path, "rb").read()
    hl = struct.unpack("<I", b[4:8])[0]
    h = json.loads(b[8:8 + hl])
    n64 = sum(s["count"] for s in h["series"])
    f64 = np.frombuffer(b, "<f8", n64, 8 + hl)
    f32 = np.frombuffer(b, "<f4", offset=8 + hl + 8 * n64)
    return h, f64, f32

def ev(h, f64, f32, name, jd):
    s = next(s for s in h["series"] if s["name"] == name)
    L, n = s["L"], s["n"]
    i = np.minimum(((jd - h["jd0"]) // L).astype(int), s["count"] - 1)
    x = 2 * (jd - (h["jd0"] + i * L)) / L - 1
    out = np.empty_like(jd)
    for k, (ii, xx) in enumerate(zip(i, x)):
        c = np.concatenate([[f64[s["off64"] + ii]], f32[s["off32"] + ii * n: s["off32"] + (ii + 1) * n].astype(float)])
        out[k] = np.polynomial.chebyshev.chebval(xx, c)
    return out

def main():
  h, f64, f32 = load(sys.argv[1])
  rng = np.random.default_rng(7)
  jd = rng.uniform(JD0, JD1, 3000)
  for name in TARGETS:
      lon, lat = body_lonlat(name, jd)
      elon = np.abs((ev(h, f64, f32, name + ".lon", jd) - lon + 180) % 360 - 180).max() * 3600
      elat = np.abs(ev(h, f64, f32, name + ".lat", jd) - lat).max() * 3600
      print(f"{name:8} lon {elon:.4f}\"  lat {elat:.4f}\"")
  g, o, d = sidereal_obliquity_dt(jd)
  print("gast-era", np.abs(ev(h, f64, f32, "gast_minus_era", jd) - g).max() * 3600, "\"")
  print("obliquity", np.abs(ev(h, f64, f32, "obliquity", jd) - o).max() * 3600, "\"")
  print("delta_t", np.abs(ev(h, f64, f32, "delta_t", jd) - d).max(), "s")


if __name__ == "__main__":
    main()