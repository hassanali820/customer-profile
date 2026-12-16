import { Star } from 'lucide-react';

export function StarRating({ value, size = 'sm' }) {
  const score = Number(value) || 0;
  const filled = Math.round(score);
  const icon = size === 'md' ? 'h-5 w-5' : 'h-3.5 w-3.5';
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${score} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${icon} ${star <= filled ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
        />
      ))}
    </span>
  );
}

export function StarPicker({ value, onChange, disabled }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={`${star} star${star === 1 ? '' : 's'}`}
          disabled={disabled}
          className="rounded-md p-1 text-slate-300 transition hover:bg-amber-50 disabled:cursor-not-allowed"
          onClick={() => onChange(star)}
        >
          <Star className={`h-7 w-7 ${star <= value ? 'fill-amber-400 text-amber-400' : ''}`} />
        </button>
      ))}
    </div>
  );
}
