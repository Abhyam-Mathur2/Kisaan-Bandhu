import { Globe } from "lucide-react";
import { STORAGE_KEYS } from "../data/storageKeys";
import { APP_LANGUAGES } from "../data/appLanguages";
import { useLanguage } from "../context/LanguageContext";

export default function LanguageToggle({ compact = false }) {
  const { language, setLanguage } = useLanguage();
  const currentLanguage = APP_LANGUAGES.find((item) => item.code === language) || APP_LANGUAGES[0];

  function handleChange(event) {
    const next = event.target.value;
    localStorage.setItem(STORAGE_KEYS.language, next);
    setLanguage(next);
    window.dispatchEvent(new CustomEvent("kb:language-change", { detail: next }));
  }

  return (
    <div
      className={compact
        ? "flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-50"
        : "flex items-center gap-2 rounded-2xl border border-emerald-200 bg-white px-3 py-2 text-sm font-bold text-emerald-800 hover:bg-emerald-50"
      }
    >
      <Globe size={16} />
      <select
        value={currentLanguage.code}
        onChange={handleChange}
        aria-label="Page language"
        className="max-w-32 cursor-pointer bg-transparent text-inherit outline-none"
      >
        {APP_LANGUAGES.map(({ code, label }) => (
          <option key={code} value={code}>{label}</option>
        ))}
      </select>
    </div>
  );
}
