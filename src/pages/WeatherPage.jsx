import { motion, useReducedMotion } from "framer-motion";
import { CloudSun, ExternalLink, RefreshCw } from "lucide-react";
import { useCallback } from "react";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { Skeleton } from "../components/Skeleton";
import { fetchWeather } from "../data/weatherService";
import { useLiveResource } from "../hooks/useLiveResource";
import { useUserCoordinates } from "../hooks/useUserCoordinates";
import { useLanguage } from "../context/LanguageContext";

export function WeatherPage() {
  const { t } = useLanguage();
  const reduceMotion = useReducedMotion();
  const coords = useUserCoordinates();
  const weatherFetcher = useCallback(() => fetchWeather(coords.lat, coords.lon), [coords.lat, coords.lon]);

  const { data, isLoading, error, retry } = useLiveResource(weatherFetcher);

  return (
    <div className="space-y-6 pb-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-emerald-950">{t("weather", "Weather")} · Dehradun</h2>
          <p className="text-sm text-emerald-900/70">Dated observations from the India Meteorological Department.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={retry}>
          <RefreshCw size={16} />
          Reload report
        </Button>
      </header>

      {isLoading ? <WeatherLoadingSkeleton /> : null}
      {!isLoading && error && !data ? <ErrorState message={error} onRetry={retry} /> : null}

      {!isLoading && data?.cityForecast ? (
        <Card className="border border-sky-100 bg-sky-50 p-5 sm:p-6" hover={false}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <StatusBadge label={`IMD city forecast · ${data.cityForecast.date}`} tone="emerald" />
          </div>
          <p className="text-sm font-semibold text-slate-800">{data.cityForecast.skyCondition}</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Metric title="Forecast maximum" value={`${data.cityForecast.maxTemperatureC} C`} />
            <Metric title="Forecast minimum" value={`${data.cityForecast.minTemperatureC} C`} />
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Issued {data.cityForecast.issuedAt} · {data.cityForecast.sourceName}.{" "}
            <a
              className="font-semibold text-emerald-700 hover:text-emerald-900"
              href={data.cityForecast.sourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              View city forecast
            </a>
          </p>
        </Card>
      ) : null}

      {!isLoading && data ? (
        <motion.div initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={reduceMotion ? {} : { opacity: 1, y: 0 }}>
          <Card className="bg-white border border-emerald-100 p-6 sm:p-8" hover={false}>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <StatusBadge label={`Reported ${data.reportDate}`} tone="emerald" />
            </div>

            <div className="mb-6 flex items-start gap-3">
              <div className="rounded-2xl bg-sky-100 p-3 text-sky-700">
                <CloudSun size={24} />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Location</p>
                <h3 className="text-2xl font-black text-slate-900">{data.location}</h3>
                <p className="text-sm text-slate-500">{data.description}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Metric title="Maximum temperature" value={`${data.maxTemperatureC} C`} />
              <Metric title="Minimum temperature" value={`${data.minTemperatureC} C`} />
              <Metric title="Rainfall (past 24h)" value={`${data.rainPrediction.expectedRainMm24h} mm`} />
            </div>

            <div className="rounded-2xl border border-sky-100 bg-sky-50 px-4 py-3 text-xs text-slate-600">
              <p>{data.sourceName} · Rainfall: {data.rainfallSourceName}.</p>
              <a
                className="mt-2 inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-900"
                href={data.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                View IMD weather report <ExternalLink size={13} />
              </a>
              <a
                className="ml-4 inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-900"
                href={data.rainfallSourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                View rainfall report <ExternalLink size={13} />
              </a>
            </div>

            {error ? <p className="mt-4 text-sm font-medium text-amber-700">{error}</p> : null}
          </Card>
        </motion.div>
      ) : null}
    </div>
  );
}

function Metric({ title, value }) {
  return (
    <div className="rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
      <p className="mt-1 text-xl font-black text-slate-900">{value}</p>
    </div>
  );
}

function WeatherLoadingSkeleton() {
  return (
    <Card className="space-y-4 bg-white border border-emerald-100 p-6" hover={false}>
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-12 w-2/3" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    </Card>
  );
}

function ErrorState({ message, onRetry }) {
  return (
    <Card className="bg-white border border-red-100 p-6" hover={false}>
      <p className="mb-4 text-sm font-semibold text-red-700">{message || "Weather data unavailable."}</p>
      <Button onClick={onRetry} size="sm">
        <RefreshCw size={16} />
        Retry
      </Button>
    </Card>
  );
}

function StatusBadge({ label, tone }) {
  const map = {
    emerald: "bg-emerald-100 text-emerald-800",
  };
  return <span className={`rounded-full px-3 py-1 text-xs font-bold ${map[tone]}`}>{label}</span>;
}
