import { getCountryName } from "@/lib/domain/countries";

export function CountryCell({ countryCode }: { countryCode: string }) {
  const code = countryCode.toUpperCase();
  const name = getCountryName(code);

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className="inline-flex h-5 min-w-[26px] items-center justify-center rounded border border-slate-200 bg-slate-100 px-1 font-mono text-[10px] font-semibold tracking-wide text-slate-600">
        {code}
      </span>
      <span className="text-sm text-slate-700">{name}</span>
    </span>
  );
}
