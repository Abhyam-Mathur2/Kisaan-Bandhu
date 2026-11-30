import { useOutletContext } from "react-router-dom";
import { BellRing } from "lucide-react";
import { Card } from "../components/Card";

export function AlertsPage() {
  const { alerts, alertsError, alertsLoading, alertLocation, climateRiskError } = useOutletContext();

  return (
    <div className="space-y-6 pb-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-emerald-950">Alerts Center</h2>
          <p className="text-sm text-emerald-900/70">
            Live weather alerts{alertLocation ? ` for ${alertLocation}` : ""}, synced with Supabase.
          </p>
        </div>
        <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
          Alerts {alerts.length}
        </span>
      </header>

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
          <p className="text-sm font-semibold text-slate-500">Loading live alerts…</p>
        </Card>
      ) : null}

      {!alertsLoading && !alertsError && alerts.length === 0 ? (
        <Card className="border border-emerald-100 bg-white p-8 text-center" hover={false}>
          <p className="text-sm font-semibold text-slate-500">No weather alerts for this location.</p>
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
