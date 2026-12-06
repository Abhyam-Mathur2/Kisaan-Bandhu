import { useOutletContext } from "react-router-dom";
import { BellRing, ExternalLink } from "lucide-react";
import { Card } from "../components/Card";
import { DEHRADUN_IMD_FORECAST } from "../data/dehradunReferenceData";
import { useLanguage } from "../context/LanguageContext";

export function AlertsPage() {
  const { t } = useLanguage();
  const { alerts, alertsError, alertsLoading, alertLocation, climateRiskError } = useOutletContext();

  return (
    <div className="space-y-6 pb-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-emerald-950">{t("alerts", "Alerts")}</h2>
          <p className="text-sm text-emerald-900/70">
            Official weather alerts{alertLocation ? ` for ${alertLocation}` : ""}.
          </p>
        </div>
        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
          Alerts listed {alerts.length}
        </span>
      </header>

      <Card className="border border-sky-200 bg-sky-50 p-4" hover={false}>
        <p className="text-sm font-medium text-sky-900">
          The IMD bulletin issued {DEHRADUN_IMD_FORECAST.issuedAt} does not list a Dehradun-specific warning. For {DEHRADUN_IMD_FORECAST.cityForecast.date}, the city forecast is {DEHRADUN_IMD_FORECAST.cityForecast.skyCondition.toLowerCase()}{" "}
          <a className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:text-emerald-900" href={DEHRADUN_IMD_FORECAST.sourceUrl} target="_blank" rel="noreferrer">
            View bulletin <ExternalLink size={12} />
          </a>
        </p>
      </Card>

      {alertsError ? (
        <Card className="border border-red-100 bg-white p-5" hover={false}>
          <p className="text-sm font-semibold text-red-700">{alertsError}</p>
        </Card>
      ) : null}
      {climateRiskError ? (
        <Card className="border border-amber-100 bg-white p-5" hover={false}>
          <p className="text-sm font-semibold text-amber-700">{climateRiskError}</p>
        </Card>
      ) : null}

      {alertsLoading ? (
        <Card className="border border-emerald-100 bg-white p-8 text-center" hover={false}>
          <p className="text-sm font-semibold text-slate-500">Loading the district bulletin…</p>
        </Card>
      ) : null}

      {!alertsLoading && !alertsError && alerts.length === 0 ? (
        <Card className="border border-emerald-100 bg-white p-8 text-center" hover={false}>
          <p className="text-sm font-semibold text-slate-500">No district-specific alerts are listed for this location in the referenced bulletin.</p>
        </Card>
      ) : null}

      <div className="space-y-3">
        {alerts.map((alert) => (
          <Card key={alert.id} className="border border-emerald-100 bg-white p-4 sm:p-5" hover={false}>
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-amber-100 p-2 text-amber-700">
                <BellRing size={16} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-black text-slate-900">{alert.alert_type || "Weather stress alert"}</p>
                <p className="mt-1 text-sm text-slate-600">{alert.description}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${severityClass(alert.severity)}`}>
                    {alert.severity || "information"}
                  </span>
                  {Number.isFinite(Number(alert.risk_score)) ? (
                    <span className="text-xs text-slate-500">Model score: {Math.round(Number(alert.risk_score))}/100</span>
                  ) : null}
                  {alert.created_at ? (
                    <time className="text-xs text-slate-500" dateTime={alert.created_at}>
                      {new Date(alert.created_at).toLocaleString()}
                    </time>
                  ) : null}
                </div>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function severityClass(level) {
  if (level === "high" || level === "critical") {
    return "bg-red-100 text-red-700";
  }
  if (level === "moderate" || level === "medium") {
    return "bg-amber-100 text-amber-700";
  }
  return "bg-emerald-100 text-emerald-700";
}
