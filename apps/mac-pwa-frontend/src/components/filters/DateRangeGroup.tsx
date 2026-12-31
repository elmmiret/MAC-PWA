interface DateRangeGroupProps {
  id: string;
  legend: string;
  start: string;
  end: string;
  today: string;
  onChange: (start: string, end: string) => void;
}

const inputClasses = 'mt-1.5 min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-3 py-2 text-sm text-text transition-colors hover:border-brand-400 focus-visible:ring-2 focus-visible:ring-accent-500';
const labelClasses = 'block text-sm font-medium text-text';

// Selector de rang de dates (inici i fi) compartit per tots els panels de filtres.
export function DateRangeGroup({ id, legend, start, end, today, onChange }: DateRangeGroupProps) {
  return (
    <fieldset className="rounded-xl border border-brand-100 bg-surface/60 p-3">
      <legend className="px-1 text-sm font-semibold text-text">{legend}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={labelClasses} htmlFor={`${id}-inici`}>Inici</label>
          <input
            id={`${id}-inici`}
            type="date"
            className={inputClasses}
            value={start}
            max={end || today}
            onChange={(event) => onChange(event.target.value, end)}
          />
        </div>
        <div>
          <label className={labelClasses} htmlFor={`${id}-fi`}>Fi</label>
          <input
            id={`${id}-fi`}
            type="date"
            className={inputClasses}
            value={end}
            min={start || undefined}
            max={today}
            onChange={(event) => onChange(start, event.target.value)}
          />
        </div>
      </div>
    </fieldset>
  );
}
