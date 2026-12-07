"use client";

// What a new notification looks like while you're already in the app: a red
// bubble that pops up over the bell with what came in (♥ 5, a comment, a
// follower), counts up as more land, then tucks back into the bell's dot.
// It's the app's own UI, not a system banner: phones don't show an app its
// own push notifications while it's open. Tapping the bell opens Activity,
// where the inbox shows the arrivals themselves, so the bubble stays away
// there.
//
// It watches the same notification feed the inbox does; Stream pushes each
// new notification over WebSocket (`watch: true` in DemoApp). It only counts
// what you sent with the Demo button: a new visitor's starter history is
// written moments before the page connects, and Stream can deliver some of it
// a few seconds later; that's not news.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { RiChat3Fill, RiHeart3Fill, RiUserAddFill } from "@remixicon/react";
import { type Feed, useAggregatedActivities } from "@stream-io/feeds-react-sdk";
import { kindOf } from "@/lib/notification-text";
import type { View } from "./TabBar";

/** How long the bubble stays up after the last arrival. */
const HOLD_MS = 3800;
/** How long after a Demo action its notifications can still be landing (likes are spaced out). */
const NEWS_MS = 20_000;

type Tally = { likes: number; comments: number; follows: number };
const EMPTY: Tally = { likes: 0, comments: 0, follows: 0 };

export function ActivityBubble({ feed, view }: { feed: Feed; view: View }) {
  const { aggregated_activities: groups = [], is_loading } = useAggregatedActivities(feed) ?? {};
  // Everything new since you last opened Activity; the bubble shows it while `up`.
  const [tally, setTally] = useState<Tally>(EMPTY);
  const [up, setUp] = useState(false);
  const known = useRef<Set<string> | null>(null);
  const sentAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const reduce = useReducedMotion();

  useEffect(() => {
    const onSent = () => (sentAt.current = Date.now());
    window.addEventListener("demo:sent", onSent);
    return () => {
      window.removeEventListener("demo:sent", onSent);
      clearTimeout(timer.current);
    };
  }, []);

  // Only state setters and a ref, so it's stable across renders.
  const bump = (add: Tally) => {
    setTally((t) => ({ likes: t.likes + add.likes, comments: t.comments + add.comments, follows: t.follows + add.follows }));
    setUp(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setUp(false), HOLD_MS);
  };

  useEffect(() => {
    if (is_loading) return;
    const ids = groups.flatMap((g) => g.activities.map((a) => a.id));
    // The first load is history, not news.
    if (known.current === null) {
      known.current = new Set(ids);
      return;
    }
    const seen = known.current;
    const news = Date.now() - sentAt.current < NEWS_MS;
    const add = { ...EMPTY };
    for (const g of groups) {
      const fresh = g.activities.filter((a) => !seen.has(a.id)).length;
      if (!fresh || !news) continue;
      const kind = kindOf(g);
      if (kind === "reaction") add.likes += fresh;
      else if (kind === "comment" || kind === "reply") add.comments += fresh;
      else if (kind === "follow") add.follows += fresh;
    }
    ids.forEach((id) => seen.add(id));
    if (view === "activity" || add.likes + add.comments + add.follows === 0) return;
    // Counted in a callback, as React asks of state set from outside data.
    queueMicrotask(() => bump(add));
  }, [groups, is_loading, view]);

  // Opening Activity answers it: what's new is on screen there.
  const [lastView, setLastView] = useState(view);
  if (view !== lastView) {
    setLastView(view);
    if (view === "activity") {
      setTally(EMPTY);
      setUp(false);
    }
  }

  const items = [
    { key: "likes", n: tally.likes, icon: <RiHeart3Fill size={15} aria-hidden /> },
    { key: "comments", n: tally.comments, icon: <RiChat3Fill size={15} aria-hidden /> },
    { key: "follows", n: tally.follows, icon: <RiUserAddFill size={15} aria-hidden /> },
  ].filter((i) => i.n > 0);

  return (
    <AnimatePresence>
      {up && view !== "activity" && items.length > 0 && (
        <motion.span
          aria-hidden
          // Grows out of the bell's dot, and shrinks back into it.
          style={{ x: "-50%", transformOrigin: "50% 100%" }}
          initial={reduce ? { opacity: 0 } : { scale: 0.2, y: 14, opacity: 0 }}
          animate={{ scale: 1, y: 0, opacity: 1 }}
          exit={reduce ? { opacity: 0 } : { scale: 0.2, y: 14, opacity: 0, transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }}
          transition={{ type: "spring", stiffness: 520, damping: 28 }}
          className="pointer-events-none absolute bottom-full left-1/2 mb-[22px] block"
        >
          <motion.span
            layout
            transition={{ type: "spring", stiffness: 520, damping: 34 }}
            className="relative flex h-[34px] items-center gap-2.5 rounded-[11px] bg-signal px-2.5 text-white shadow-[0_6px_18px_rgba(255,48,64,0.35)]"
          >
            {items.map((i) => (
              <motion.span layout="position" key={i.key} className="flex items-center gap-1">
                {i.icon}
                {/* Each new arrival rolls the number up. */}
                <span className="relative inline-flex h-[18px] min-w-[8px] overflow-hidden text-[14px] font-semibold leading-[18px] tabular-nums">
                  <AnimatePresence initial={false} mode="popLayout">
                    <motion.span
                      key={i.n}
                      initial={{ y: 14, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: -14, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 600, damping: 36 }}
                      className="block"
                    >
                      {i.n}
                    </motion.span>
                  </AnimatePresence>
                </span>
              </motion.span>
            ))}
            {/* The tail, pointing at the bell. */}
            <span className="absolute left-1/2 top-full -ml-[6px] h-0 w-0 border-x-[6px] border-t-[7px] border-x-transparent border-t-signal" />
          </motion.span>
        </motion.span>
      )}
    </AnimatePresence>
  );
}
