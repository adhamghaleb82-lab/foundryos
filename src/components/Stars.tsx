import { Star } from 'lucide-react';

export const Stars = ({ rating }: { rating: number }) => (
  <span className="inline-flex" role="img" aria-label={`${rating} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <Star key={n} size={14} aria-hidden className={n <= Math.round(rating) ? 'text-ink' : 'text-line-strong'} fill={n <= Math.round(rating) ? 'currentColor' : 'none'} />
    ))}
  </span>
);
