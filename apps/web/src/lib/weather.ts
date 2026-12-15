export type Forecast = {
  days: { date: string; max: number; min: number; rain: number; gust: number }[];
};

/**
 * Seven-day forecast from Open-Meteo (free, no key). Cached for an hour.
 * Returns null when the service cannot be reached, so pages still render.
 */
export async function forecast(lat: number, lng: number): Promise<Forecast | null> {
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}` +
      "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max&timezone=Asia%2FDubai&forecast_days=7";
    const res = await fetch(url, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const d = (await res.json()).daily as {
      time: string[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      precipitation_sum: number[];
      wind_gusts_10m_max: number[];
    };
    return {
      days: d.time.map((date, i) => ({
        date,
        max: d.temperature_2m_max[i],
        min: d.temperature_2m_min[i],
        rain: d.precipitation_sum[i] ?? 0,
        gust: d.wind_gusts_10m_max[i] ?? 0,
      })),
    };
  } catch {
    return null;
  }
}
