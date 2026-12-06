import { BellRing } from "lucide-react";
import { Link } from "react-router-dom";

export default function AlertSystem({ alertCount = 0 }) {
  return (
    <Link
      to="/dashboard/alerts"
      className="relative rounded-2xl border border-emerald-200 bg-white p-2.5 text-slate-500 transition-colors hover:text-emerald-700"
      aria-label={`${alertCount} weather alerts, open alerts`}
    >
      <BellRing size={20} />
      {alertCount > 0 ? (
        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
          {alertCount > 99 ? "99+" : alertCount}
        </span>
      ) : null}
    </Link>
  );
}
