import { computeChart } from "./chart";
import { Series } from "./series";
import { profection, zodiacalReleasing } from "./timing";
import { transits } from "./transits";

export { Series };

/** 與後端 _analysis 相同的輸出 */
export function analysis(series: Series, data: { birth_local: string; tz: string; latitude: number; longitude: number }, on: string) {
  const chart = computeChart(series, data.birth_local, data.tz, data.latitude, data.longitude);
  return {
    ...chart,
    timing: {
      on,
      profection: profection(chart, on),
      releasing: {
        fortune: zodiacalReleasing(chart, "fortune", 100, on),
        spirit: zodiacalReleasing(chart, "spirit", 100, on),
      },
      transits: transits(series, chart, on),
    },
  };
}
