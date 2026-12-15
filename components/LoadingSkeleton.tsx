// What the demo shows while it sets up a visitor's demo and connects to Stream:
// the outline of the Activity inbox, gently shimmering, instead of a blank
// screen with a sentence. It has the real screen's sizes (header, filter pills,
// notification cards, floating tab bar), so the inbox drops into place when it
// arrives. Screen readers hear the status line.
export function LoadingSkeleton({ status }: { status: string }) {
  return (
    <section aria-busy="true" aria-label="Activity" className="min-h-screen pb-nav">
      <header className="top-bar">
        <div className="flex h-14 items-center justify-between pl-5 pr-4">
          <h1 className="text-[20px] font-medium tracking-[-0.03em]">Activity</h1>
          <span className="skeleton h-9 w-9 rounded-full" />
        </div>
        <div aria-hidden className="flex gap-1.5 px-4 pb-3">
          <span className="grid h-8 place-items-center rounded-full bg-ink/[0.07] px-3.5 text-sm font-medium">All</span>
          {[52, 82, 60, 66].map((w) => (
            <span key={w} className="skeleton h-8 rounded-full" style={{ width: w }} />
          ))}
        </div>
      </header>
      <SkeletonCards />
      {/* Pinned to the bottom of the phone like the real tab bar (see TabBar.tsx). */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[440px] px-4 pb-[max(20px,env(safe-area-inset-bottom))]">
        <p role="status" className="glass mx-auto mb-3 flex w-fit items-center gap-2 rounded-full px-3.5 py-2 text-[13px] text-muted">
          <span aria-hidden className="loading-dot h-1.5 w-1.5 rounded-full bg-signal" />
          {status}
        </p>
        <div aria-hidden className="glass mx-auto flex h-14 w-full max-w-[288px] items-center justify-around rounded-full px-5">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="skeleton h-6 w-6 rounded-full" />
          ))}
        </div>
      </div>
    </section>
  );
}

/** Notification cards with nothing in them yet: also used while the inbox's first page loads. */
export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div aria-hidden className="space-y-6 px-4 pt-1">
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <div className="skeleton relative h-[184px] rounded-[16px]">
            <span className="absolute bottom-2.5 left-2.5 flex">
              {[0, 1, 2].map((j) => (
                <span key={j} className="-ml-1.5 h-7 w-7 rounded-full border-2 border-paper bg-backdrop first:ml-0" />
              ))}
            </span>
          </div>
          <div className="mt-2.5 flex items-start justify-between gap-6">
            <div className="flex-1 space-y-2">
              <span className="skeleton block h-3.5 rounded-full" style={{ width: ["88%", "76%", "82%"][i % 3] }} />
              <span className="skeleton block h-3.5 rounded-full" style={{ width: ["42%", "58%", "36%"][i % 3] }} />
            </div>
            <span className="skeleton mt-0.5 h-3 w-7 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
