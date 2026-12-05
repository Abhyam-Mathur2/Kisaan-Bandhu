import { motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { useCallback } from "react";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { Skeleton } from "../components/Skeleton";
import { fetchClimateRiskAssessment } from "../data/climateService";
import { useLiveResource } from "../hooks/useLiveResource";
import { useUserCoordinates } from "../hooks/useUserCoordinates";

export function ClimatePage() {
  const reduceMotion = useReducedMotion();
  const coordinates = useUserCoordinates();
  const { lat, lon } = coordinates;
  const fetcher = useCallback(
    () => fetchClimateRiskAssessment({ lat, lon }),
    [lat, lon]
  );
  const { data, isLoading, error, retry } = useLiveResource(fetcher);

  return (
    <div className="space-y-6 pb-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-emerald-950">Climate Risk</h2>
          <p className="text-sm text-emerald-900/70">Weather-stress proxy assessment from live weather inputs.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={retry}>
          <RefreshCw size={16} />
          Reassess
        </Button>
      </header>

      {isLoading ? <ClimateLoadingSkeleton /> : null}
      {!isLoading && error && !data ? <ErrorState message={error} onRetry={retry} /> : null}

      {!isLoading && data ? (
        <motion.div initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={reduceMotion ? {} : { opacity: 1, y: 0 }}>
          <Card className="bg-white border border-emerald-100 p-6 sm:p-8" hover={false}>
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <RiskBadge level={data.riskTier} />
              <Badge label="Weather-stress proxy" tone="emerald" />
              <Badge
                label={`Reliability: ${data.reliabilityTier || "unknown"}`}
                tone={data.insufficient_data ? "amber" : "emerald"}
              />
            </div>

            {data.insufficient_data ? (
              <p className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                Data is stale or incomplete. Treat this result as insufficient for
                farm-management decisions.
              </p>
            ) : null}

            <div className="mb-5 flex items-start gap-3 rounded-2xl bg-slate-50 p-4">
              <AlertTriangle className="mt-0.5 text-amber-600" size={20} />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Mitigation Advice</p>
                <p className="mt-1 text-sm font-medium text-slate-700">{data.mitigationAdvice}</p>
              </div>
            </div>

            <div className="mb-5 rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700/70">Risk Score</p>
              <p className="text-3xl font-black text-emerald-900">{Math.round(data.riskScore)}/100</p>
            </div>

            {data.riskProbabilities ? (
              <div className="mb-5 grid grid-cols-3 gap-2">
                {Object.entries(data.riskProbabilities).map(([category, probability]) => (
                  <div key={category} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <p className="text-xs font-semibold uppercase text-slate-500">{category}</p>
                    <p className="mt-1 text-lg font-bold text-slate-800">
                      {Math.round(probability * 100)}%
                    </p>
                  </div>
                ))}
              </div>
            ) : null}

            <ul className="space-y-2">
              {data.drivers.map((driver) => (
                <li key={driver.feature} className="rounded-xl border border-emerald-100 px-3 py-2 text-sm text-slate-700">
                  <span className="font-semibold">{driver.label}:</span> {driver.value} {driver.unit}{" "}
                  <span className="text-slate-500">(importance {Math.round(driver.importance * 100)}%)</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-slate-500">
              {data.labelDisclaimer} Data freshness: {data.dataFreshness?.status || "unknown"}.
            </p>
          </Card>
        </motion.div>
      ) : null}
    </div>
  );
}

function ClimateLoadingSkeleton() {
  return (
    <Card className="space-y-4 bg-white border border-emerald-100 p-6" hover={false}>
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
    </Card>
  );
}

function ErrorState({ message, onRetry }) {
  return (
    <Card className="bg-white border border-red-100 p-6" hover={false}>
      <p className="mb-4 text-sm font-semibold text-red-700">{message || "Climate data unavailable."}</p>
      <Button onClick={onRetry} size="sm">
        <RefreshCw size={16} />
        Retry
      </Button>
    </Card>
  );
}

function RiskBadge({ level }) {
  const normalizedLevel = level?.toLowerCase();
  const map = {
    low: "bg-emerald-100 text-emerald-800",
    moderate: "bg-amber-100 text-amber-800",
    high: "bg-red-100 text-red-700",
  };

  return (
    <span className={`rounded-full px-3 py-1 text-xs font-bold ${map[normalizedLevel] || map.moderate}`}>
      {level} Weather Stress
    </span>
  );
}

function Badge({ label, tone }) {
  const toneMap = {
    emerald: "bg-emerald-100 text-emerald-800",
    amber: "bg-amber-100 text-amber-800",
  };
  return <span className={`rounded-full px-3 py-1 text-xs font-bold ${toneMap[tone]}`}>{label}</span>;
}
