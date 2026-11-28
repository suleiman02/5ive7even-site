import {FormEvent, useMemo, useState} from 'react';
import {MessageSquarePlus, Star} from 'lucide-react';
import {useStore} from '../context/StoreContext';
import {vibrateOrderPlaced, vibrateTap} from '../utils/haptics';

const QUICK_FEEDBACK_TAGS = [
  'Hot & crispy',
  'Fast delivery',
  'Bold dips',
  'Generous portion',
  'Neat packaging',
];

export function ReviewsSection() {
  const {reviews, submitReview} = useStore();
  const [name, setName] = useState('');
  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const approvedReviews = useMemo(
    () => reviews.filter((r) => r.approved),
    [reviews]
  );

  const averageRating = useMemo(() => {
    if (approvedReviews.length === 0) return '5.0';
    const sum = approvedReviews.reduce((acc, r) => acc + r.rating, 0);
    return (sum / approvedReviews.length).toFixed(1);
  }, [approvedReviews]);

  const toggleTag = (tag: string) => {
    vibrateTap();
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const combinedComment = [
      selectedTags.length > 0 ? selectedTags.join(' · ') : '',
      comment.trim(),
    ]
      .filter(Boolean)
      .join(' — ');
    if (!name.trim() || !combinedComment) return;
    vibrateOrderPlaced();
    submitReview({name, rating, comment: combinedComment});
    setName('');
    setComment('');
    setSelectedTags([]);
    setRating(5);
    setSubmitted(true);
  };

  return (
    <section
      id="reviews"
      className="py-8 md:py-14 border-b border-zinc-900/[0.08] dark:border-white/[0.08]"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6 sm:space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
              Reviews &amp; Quick Feedback
            </h2>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-1">
              Verified customer reviews plus one-tap quick feedback sent straight to our kitchen dashboard.
            </p>
          </div>
          <div className="flex items-center gap-2 text-sm font-medium text-zinc-900 dark:text-zinc-100">
            <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
            <span className="font-mono font-bold tabular-nums">{averageRating}</span>
            <span className="text-zinc-500 dark:text-zinc-400 text-xs">
              ({approvedReviews.length} approved)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8">
          {/* Approved Reviews Cards */}
          <div className="lg:col-span-8 flex lg:grid lg:grid-cols-2 gap-4 overflow-x-auto lg:overflow-visible snap-x snap-mandatory no-scrollbar pb-2 lg:pb-0">
            {approvedReviews.map((rev) => (
              <article
                key={rev.id}
                className="min-w-[82%] sm:min-w-[48%] lg:min-w-0 snap-start rounded-2xl p-5 bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08] hover:border-amber-500/35 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-1">
                    {Array.from({length: 5}).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-3.5 h-3.5 ${
                          i < rev.rating
                            ? 'fill-amber-500 text-amber-500'
                            : 'text-zinc-300 dark:text-zinc-700'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed">
                    "{rev.comment}"
                  </p>
                </div>

                <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 pt-3 border-t border-zinc-900/[0.05] dark:border-white/[0.05]">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {rev.name}
                  </span>
                  <span className="font-mono tabular-nums">{rev.date}</span>
                </div>
              </article>
            ))}
          </div>

          {/* Quick Feedback Form */}
          <div className="lg:col-span-4 rounded-2xl p-4 sm:p-6 bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08]">
            <div className="flex items-center gap-2">
              <MessageSquarePlus className="w-4 h-4 text-amber-500" />
              <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                Quick Feedback
              </h3>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Tap highlights or add a note — takes 10 seconds.
            </p>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">
                  Rating
                </span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      aria-label={`Rate ${star} stars`}
                      className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center hover:bg-amber-500/10"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          star <= rating
                            ? 'fill-amber-500 text-amber-500'
                            : 'text-zinc-300 dark:text-zinc-700'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block">
                  Quick Highlights
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_FEEDBACK_TAGS.map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium border transition-colors ${
                          active
                            ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300 font-semibold'
                            : 'border-zinc-900/10 dark:border-white/10 text-zinc-600 dark:text-zinc-400 hover:border-amber-500/40'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name & area (e.g. Musa, Dakwa)"
                aria-label="Your name"
                className="w-full min-h-[44px] px-3.5 rounded-xl text-sm bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
              />

              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Optional note on fries, yam, or dips..."
                aria-label="Feedback comment"
                className="w-full p-3.5 rounded-xl text-sm bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none resize-none"
              />

              <button
                type="submit"
                disabled={!name.trim() || (selectedTags.length === 0 && !comment.trim())}
                className="w-full min-h-[44px] rounded-xl bg-zinc-900 dark:bg-zinc-800 text-white text-xs font-semibold hover:bg-amber-500 hover:text-zinc-950 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Send Feedback
              </button>

              {submitted && (
                <p className="text-xs text-emerald-500">
                  Thanks! Your feedback is saved for owner review.
                </p>
              )}
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
