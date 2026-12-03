// 星曆擬合檔讀取（由 calc/tools/build_series.py 從 Skyfield + JPL DE440s 產生）。
// 時間引數一律為 UT1 儒略日。

type SeriesInfo = { name: string; L: number; n: number; count: number; off64: number; off32: number };

export class Series {
  jd0: number;
  jd1: number;
  private info: Map<string, SeriesInfo>;
  private f64: Float64Array;
  private f32: Float32Array;

  constructor(buf: ArrayBuffer) {
    const magic = new TextDecoder().decode(new Uint8Array(buf, 0, 4));
    if (magic !== "HRMS") throw new Error("星曆檔格式不符");
    const hl = new DataView(buf).getUint32(4, true);
    const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
    this.jd0 = header.jd0;
    this.jd1 = header.jd1;
    this.info = new Map(header.series.map((s: SeriesInfo) => [s.name, s]));
    const n64 = header.series.reduce((a: number, s: SeriesInfo) => a + s.count, 0);
    const start = 8 + hl;
    // 複製一份，確保對齊
    this.f64 = new Float64Array(buf.slice(start, start + 8 * n64));
    this.f32 = new Float32Array(buf.slice(start + 8 * n64));
  }

  inRange(jd: number) {
    return jd >= this.jd0 && jd <= this.jd1;
  }

  value(name: string, jd: number): number {
    const s = this.info.get(name);
    if (!s) throw new Error(`沒有 ${name} 的資料`);
    let i = Math.floor((jd - this.jd0) / s.L);
    if (i < 0 || i >= s.count) {
      if (jd === this.jd1) i = s.count - 1;
      else throw new RangeError("out of range");
    }
    const x = (2 * (jd - (this.jd0 + i * s.L))) / s.L - 1;
    // Clenshaw 演算法
    const c0 = this.f64[s.off64 + i];
    const base = s.off32 + i * s.n;
    let b1 = 0;
    let b2 = 0;
    for (let k = s.n; k >= 1; k--) {
      const b0 = 2 * x * b1 - b2 + this.f32[base + k - 1];
      b2 = b1;
      b1 = b0;
    }
    return c0 + x * b1 - b2;
  }
}
