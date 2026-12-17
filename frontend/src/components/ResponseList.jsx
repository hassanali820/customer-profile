import { StarRating } from './Stars';
import { formatDate } from '../utils/format';

export default function ResponseList({ feedback, averageRating }) {
  const responses = feedback || [];
  if (!responses.length) {
    return <p className="text-sm text-slate-500">No response yet.</p>;
  }

  return (
    <div>
      {averageRating != null && (
        <div className="mb-4 flex items-center gap-2 text-sm text-slate-700">
          <StarRating value={averageRating} size="md" />
          <span className="font-medium">{Number(averageRating).toFixed(1)} · {responses.length} {responses.length === 1 ? 'response' : 'responses'}</span>
        </div>
      )}
      <ul className="space-y-3">
        {responses.map((item) => (
          <li key={item.id || `${item.reviewerName}-${item.createdAt}`} className="rounded-lg border border-slate-200 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-900">{item.reviewerName} · {item.companyName}</p>
              <StarRating value={item.rating} />
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.comment}</p>
            <p className="mt-2 text-xs text-slate-400">{formatDate(item.createdAt)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
