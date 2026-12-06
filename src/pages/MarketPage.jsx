import { RefreshCw, TrendingUp } from "lucide-react";
import { useCallback } from "react";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { Skeleton } from "../components/Skeleton";
import { fetchMarketPrices } from "../data/marketService";
import { useLiveResource } from "../hooks/useLiveResource";
import { useUserCoordinates } from "../hooks/useUserCoordinates";
import { useLanguage } from "../context/LanguageContext";

export function MarketPage() {
  const { t } = useLanguage();
  const { lat, lon } = useUserCoordinates();
  const fetcher = useCallback(
    () => fetchMarketPrices({ lat, lon }),
    [lat, lon]
  );
  const { data, isLoading, error, retry } = useLiveResource(fetcher);

  return (
    <div className="space-y-6 pb-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-emerald-950">{t("marketInsights", "Market Insights")}</h2>
          <p className="text-sm text-emerald-900/70">
            Reported mandi prices for Dehradun, {data?.state || "Uttarakhand"}.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={retry}>
          <RefreshCw size={16} />
          Reload report
        </Button>
      </header>

      {isLoading ? <MarketLoadingSkeleton /> : null}
      {!isLoading && error ? <ErrorState message={error} onRetry={retry} /> : null}

      {!isLoading && data ? (
        <div className="space-y-4">
          <p className="text-xs text-slate-500">
            {data.city ? `${data.city} · ` : ""}Reported {data.reportDate} · Checked {data.checkedDate} · Prices in INR per quintal.
          </p>
          {data.availabilityNote ? (
            <p className="text-xs text-amber-800">{data.availabilityNote}</p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            {data.records.map((record, index) => (
              <Card
                key={`${record.market}-${record.commodity}-${record.variety}-${record.arrivalDate}-${index}`}
                className="border border-emerald-100 bg-white p-5"
                hover={false}
              >
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-black text-emerald-950">{record.commodity}</h3>
                    <p className="text-xs text-slate-500">
                      {[record.market, record.district, record.state].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <TrendingUp className="shrink-0 text-emerald-600" size={18} />
                </div>
                <p className="text-2xl font-black text-slate-900">
                  ₹{record.modalPrice.toLocaleString("en-IN")}
                  <span className="ml-1 text-xs font-medium text-slate-500">/ quintal</span>
                </p>
                <p className="mt-2 text-xs text-slate-600">
                  Range ₹{record.minPrice?.toLocaleString("en-IN") ?? "—"} – ₹{record.maxPrice?.toLocaleString("en-IN") ?? "—"}
                  {record.variety ? ` · ${record.variety}` : ""}
                </p>
                <p className="mt-1 text-xs text-slate-500">Arrival date: {record.arrivalDate || "Not reported"}</p>
              </Card>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            Source: {data.sourceName}.{" "}
            <a className="font-semibold text-emerald-700 hover:text-emerald-900" href={data.sourceUrl} target="_blank" rel="noreferrer">
              View report
            </a>
          </p>
        </div>
      ) : null}
    </div>
  );
}

function MarketLoadingSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {[0, 1, 2, 3].map((item) => (
        <Card key={item} className="space-y-3 border border-emerald-100 bg-white p-5" hover={false}>
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-4 w-full" />
        </Card>
      ))}
    </div>
  );
}

function ErrorState({ message, onRetry }) {
  return (
    <Card className="border border-red-100 bg-white p-6" hover={false}>
      <p className="mb-4 text-sm font-semibold text-red-700">{message || "Mandi prices are unavailable."}</p>
      <Button onClick={onRetry} size="sm">
        <RefreshCw size={16} />
        Retry
      </Button>
    </Card>
  );
}
