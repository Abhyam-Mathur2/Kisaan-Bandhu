import { motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ExternalLink, RefreshCw } from "lucide-react";
import { useCallback } from "react";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { Skeleton } from "../components/Skeleton";
import { fetchDehradunDistrictForecast } from "../data/climateService";
import { useLiveResource } from "../hooks/useLiveResource";
import { useUserCoordinates } from "../hooks/useUserCoordinates";
import { useLanguage } from "../context/LanguageContext";

export function ClimatePage() {
  const { t } = useLanguage();
  const reduceMotion = useReducedMotion();
  const coordinates = useUserCoordinates();
  const fetcher = useCallback(
    () => fetchDehradunDistrictForecast(coordinates),
    [coordinates]
  );
  const { data, isLoading, error, retry } = useLiveResource(fetcher);

  return (
    <div className="space-y-6 pb-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-emerald-950">{t("climateRisk", "Climate Risk")}</h2>
          <p className="text-sm text-emerald-900/70">Official district forecast for Dehradun.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={retry}>
          <RefreshCw size={16} />
          Reload report
        </Button>
      </header>

      {isLoading ? <ClimateLoadingSkeleton /> : null}
      {!isLoading && error && !data ? <ErrorState message={error} onRetry={retry} /> : null}

      {!isLoading && data ? (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          animate={reduceMotion ? {} : { opacity: 1, y: 0 }}
        >
          <Card className="space-y-5 border border-emerald-100 bg-white p-6 sm:p-8" hover={false}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                {data.riskTier}
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                {data.validPeriod}
              </span>
            </div>

            {data.cityForecast ? (
              <div className="rounded-2xl border border-sky-100 bg-sky-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-sky-800">
                  Dehradun city forecast · {data.cityForecast.date}
                </p>
                <p className="mt-1 text-sm font-medium text-slate-700">
                  {data.cityForecast.skyCondition} High {data.cityForecast.maxTemperatureC} C, low {data.cityForecast.minTemperatureC} C.
                </p>
              </div>
            ) : null}

            <div className="flex items-start gap-3 rounded-2xl bg-slate-50 p-4">
              <AlertTriangle className="mt-0.5 text-emerald-700" size={20} />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">IMD forecast</p>
                <p className="mt-1 text-sm font-medium text-slate-700">{data.forecastSummary}</p>
                <p className="mt-2 text-sm text-slate-600">{data.mitigationAdvice}</p>
              </div>
            </div>

            <div className="text-xs text-slate-500">
              <p>{data.sourceName} · Issued {data.issuedAt}.</p>
              <a
                className="mt-2 inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-900"
                href={data.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                View official forecast <ExternalLink size={13} />
              </a>
            </div>
          </Card>
        </motion.div>
      ) : null}
    </div>
  );
}

function ClimateLoadingSkeleton() {
  return (
    <Card className="space-y-4 border border-emerald-100 bg-white p-6" hover={false}>
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-14 w-full" />
    </Card>
  );
}

function ErrorState({ message, onRetry }) {
  return (
    <Card className="border border-red-100 bg-white p-6" hover={false}>
      <p className="mb-4 text-sm font-semibold text-red-700">{message || "Climate data unavailable."}</p>
      <Button onClick={onRetry} size="sm">
        <RefreshCw size={16} />
        Retry
      </Button>
    </Card>
  );
}
