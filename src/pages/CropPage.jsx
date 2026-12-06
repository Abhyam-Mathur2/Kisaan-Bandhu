import { motion, useReducedMotion } from "framer-motion";
import { ExternalLink, Leaf, RefreshCw } from "lucide-react";
import { useCallback } from "react";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { Skeleton } from "../components/Skeleton";
import { fetchRegionalCropReference } from "../data/cropService";
import { useLiveResource } from "../hooks/useLiveResource";
import { useUserCoordinates } from "../hooks/useUserCoordinates";
import { useLanguage } from "../context/LanguageContext";

export function CropPage() {
  const { t } = useLanguage();
  const reduceMotion = useReducedMotion();
  const coordinates = useUserCoordinates();
  const fetcher = useCallback(
    () => fetchRegionalCropReference(coordinates),
    [coordinates]
  );
  const { data, isLoading, error, retry } = useLiveResource(fetcher);

  return (
    <div className="space-y-6 pb-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-emerald-950">{t("cropRecommendation", "Crop Recommendation")}</h2>
          <p className="text-sm text-emerald-900/70">A regional wheat-variety reference from ICAR for Dehradun.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={retry}>
          <RefreshCw size={16} />
          Reload reference
        </Button>
      </header>

      {isLoading ? <CropLoadingSkeleton /> : null}
      {!isLoading && error && !data ? <ErrorState message={error} onRetry={retry} /> : null}

      {!isLoading && data ? (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          animate={reduceMotion ? {} : { opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <Card className="border border-emerald-100 bg-white p-6 sm:p-8" hover={false}>
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-2xl bg-emerald-100 p-3 text-emerald-700">
                <Leaf size={22} />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700/70">Regional reference</p>
                <h3 className="text-2xl font-black text-emerald-950">{data.crop}</h3>
              </div>
            </div>

            <p className="mb-4 text-sm leading-relaxed text-slate-700">{data.summary}</p>
            <div className="mb-4 flex flex-wrap gap-2">
              {data.varieties.map((variety) => (
                <span key={variety} className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                  {variety}
                </span>
              ))}
            </div>
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700">{data.yieldNote}</p>
            <SourceLink name={data.sourceName} date={data.sourceDate} url={data.sourceUrl} />
          </Card>

          <Card className="border border-amber-200 bg-amber-50 p-6" hover={false}>
            <h3 className="text-lg font-black text-amber-950">Soil-specific guidance</h3>
            <p className="mt-2 text-sm leading-relaxed text-amber-950/80">{data.soilGuidance}</p>
            <SourceLink name={data.soilSourceName} date={data.soilSourceDate} url={data.soilSourceUrl} />
          </Card>
        </motion.div>
      ) : null}
    </div>
  );
}

function SourceLink({ name, date, url }) {
  return (
    <p className="mt-4 text-xs text-slate-500">
      Source: {name} · {date}.
      <a className="ml-2 inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-900" href={url} target="_blank" rel="noreferrer">
        View source <ExternalLink size={12} />
      </a>
    </p>
  );
}

function CropLoadingSkeleton() {
  return (
    <Card className="space-y-4 border border-emerald-100 bg-white p-6" hover={false}>
      <Skeleton className="h-6 w-1/3" />
      <Skeleton className="h-12 w-2/3" />
      <Skeleton className="h-16 w-full" />
    </Card>
  );
}

function ErrorState({ message, onRetry }) {
  return (
    <Card className="border border-red-100 bg-white p-6" hover={false}>
      <p className="mb-4 text-sm font-semibold text-red-700">{message || "Unable to load crop reference."}</p>
      <Button onClick={onRetry} size="sm">
        <RefreshCw size={16} />
        Retry
      </Button>
    </Card>
  );
}
