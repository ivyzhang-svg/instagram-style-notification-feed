"use client";

// A new notification arrives out of the Dynamic Island, like a Live Activity:
// the island opens into a banner (who, what, the photo), holds, then folds
// back while the bell gets its dot. Tap it to open Activity.
//
// It watches the same notification feed the inbox does. Stream pushes each
// new notification over WebSocket (`watch: true` in DemoApp), so the banner
// opens the moment one lands. It stays quiet while Activity is open, since
// the inbox shows the arrival itself.
//
// It only opens for what you sent with the Demo button. A new visitor's
// starter history is written moments before the page connects, and Stream
// can deliver some of it a few seconds later; that's not news.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type Feed, type AggregatedActivityResponse, useAggregatedActivities } from "@stream-io/feeds-react-sdk";
import { kindOf } from "@/lib/notification-text";
import { useDemo } from "./DemoContext";
import { Avatar } from "./Avatar";
import { FadeImage } from "./FadeImage";

/** The phone frame (and its drawn island) shows from here up; see .status-bar in globals.css. */
const FRAME_QUERY = "(min-width: 768px) and (min-height: 640px)";
const HOLD_MS = 2600;
/** How long after a Demo action its notifications can still be landing (likes are spaced out). */
const NEWS_MS = 20_000;

type Banner = {
  key: number;
  name: string;
  image?: string;
  /** How many arrived while this banner was up, so a burst of likes reads as one. */
  count: number;
  action: string;
  thumbnail?: string;
};

/** What the banner says the person did, in a sentence after their name. */
function actionOf(group: AggregatedActivityResponse) {
  const latest = group.activities[0];
  const target = latest?.notification_context?.target?.attachments?.[0];
  const thing = target?.type === "video" ? "video" : "photo";
  const kind = kindOf(group);
  if (kind === "reaction") return `liked your ${thing}`;
  if (kind === "follow") return "started following you";
  const text = latest?.notification_context?.trigger?.comment?.comment ?? latest?.text;
  if (kind === "reply") return text ? `replied: ${text}` : "replied to your comment";
  if (kind === "comment") return text ? `commented: ${text}` : `commented on your ${thing}`;
  return "interacted with you";
}

export function LiveIsland({ feed }: { feed: Feed }) {
  const { aggregated_activities: groups = [], is_loading } = useAggregatedActivities(feed) ?? {};
  const { view, setView } = useDemo();
  const [banner, setBanner] = useState<Banner | null>(null);
  // What's showing, and what waits its turn: a comment that lands during a
  // like's banner gets its own banner next, instead of replacing it.
  const showing = useRef<Banner | null>(null);
  const queue = useRef<Banner[]>([]);
  const known = useRef<Set<string> | null>(null);
  // When the Demo button last sent something; arrivals count as news for a while after.
  const sentAt = useRef(0);
  useEffect(() => {
    const onSent = () => (sentAt.current = Date.now());
    window.addEventListener("demo:sent", onSent);
    return () => window.removeEventListener("demo:sent", onSent);
  }, []);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { framed, width } = useScreen();
  const reduce = useReducedMotion();

  // Only refs and setBanner, so these are stable across renders.
  const show = (b: Banner) => {
    showing.current = b;
    setBanner(b);
    clearTimeout(timer.current);
    timer.current = setTimeout(next, HOLD_MS);
  };
  function next() {
    clearTimeout(timer.current);
    showing.current = null;
    setBanner(null);
    const b = queue.current.shift();
    // A beat after the last one folds away, the next one opens.
    if (b) timer.current = setTimeout(() => show(b), 520);
  }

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
    const arrived: Banner[] = [];
    for (const g of groups) {
      const fresh = news ? g.activities.filter((a) => !seen.has(a.id)) : [];
      if (fresh.length === 0) continue;
      // Newest first within a group; the newest arrival names the banner.
      const a = fresh[0];
      arrived.push({
        key: Date.now() + arrived.length,
        name: a.user.name ?? a.user.id,
        image: a.user.image,
        count: fresh.length,
        action: actionOf(g),
        thumbnail: g.activities[0]?.notification_context?.target?.attachments?.[0]?.image_url,
      });
    }
    ids.forEach((id) => seen.add(id));
    // On Activity the inbox shows arrivals itself; drop anything still waiting.
    if (view === "activity") queue.current = [];
    if (arrived.length === 0 || view === "activity") return;

    for (const b of arrived) {
      const now = showing.current;
      const last = queue.current.at(-1);
      // More of the same (a burst of likes) adds to the count and holds it open.
      if (now && now.action === b.action && queue.current.length === 0) show({ ...now, name: b.name, image: b.image, count: now.count + b.count });
      else if (last && last.action === b.action) queue.current[queue.current.length - 1] = { ...last, name: b.name, image: b.image, count: last.count + b.count };
      else if (now || queue.current.length) queue.current.push(b);
      else show(b);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- show only touches refs and setBanner
  }, [groups, is_loading, view]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const closed = { width: 122, height: 35, borderRadius: 22 };
  // A number, not calc(): it has to animate from the island's 122px.
  const open = { width: framed ? 364 : Math.min(380, width - 16), height: 72, borderRadius: 30 };
  return (
    <AnimatePresence>
      {/* Opening Activity answers the banner. */}
      {banner && view !== "activity" && (
        <motion.button
          key={banner.key}
          type="button"
          // Tapping answers the banner (and any waiting behind it): Activity opens.
          onClick={() => {
            queue.current = [];
            next();
            setView("activity");
          }}
          aria-label={`${banner.name}${banner.count > 1 ? ` and ${banner.count - 1} ${banner.count === 2 ? "other" : "others"}` : ""} ${banner.action}${/[.!?]$/.test(banner.action) ? "" : "."} Open Activity`}
          // The phone frame draws the island at the same place and size, so
          // opening from it and closing back into it is seamless.
          initial={reduce ? { ...open, opacity: 0 } : { ...closed, opacity: framed ? 1 : 0 }}
          animate={{ ...open, opacity: 1 }}
          exit={reduce ? { ...open, opacity: 0 } : { ...closed, opacity: framed ? 1 : 0, transition: { type: "spring", stiffness: 420, damping: 38 } }}
          transition={{ type: "spring", stiffness: 380, damping: 26, mass: 0.9 }}
          style={{ x: "-50%", top: framed ? 11 : "max(8px, env(safe-area-inset-top))" }}
          className="fixed left-1/2 z-[75] overflow-hidden bg-black text-left text-white shadow-[0_10px_30px_rgba(0,0,0,0.25)]"
        >
          <motion.span
            initial={{ opacity: 0, filter: "blur(6px)", scale: 0.92 }}
            animate={{ opacity: 1, filter: "blur(0px)", scale: 1, transition: { delay: 0.14, duration: 0.32, ease: [0.23, 1, 0.32, 1] } }}
            exit={{ opacity: 0, filter: "blur(6px)", scale: 0.92, transition: { duration: 0.14 } }}
            className="absolute inset-0 flex items-center gap-[11px] px-3.5"
          >
            <Avatar name={banner.name} image={banner.image} size={44} />
            <span className="min-w-0 flex-1 text-[14px] leading-[18px]">
              <span className="line-clamp-2">
                <span className="font-semibold">{banner.name}</span>
                {banner.count > 1 && (
                  <>
                    {" "}and{" "}
                    <motion.span key={banner.count} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="inline-block font-semibold">
                      {banner.count - 1} {banner.count === 2 ? "other" : "others"}
                    </motion.span>
                  </>
                )}{" "}
                {banner.action}
              </span>
            </span>
            {banner.thumbnail && <FadeImage src={banner.thumbnail} alt="" className="h-10 w-10 shrink-0 rounded-[10px] object-cover" />}
          </motion.span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

/** Whether the desktop phone frame (with its drawn island) is on screen, and the window's width. */
function useScreen() {
  const [screen, setScreen] = useState({ framed: false, width: 390 });
  useEffect(() => {
    const mq = window.matchMedia(FRAME_QUERY);
    const update = () => setScreen({ framed: mq.matches, width: window.innerWidth });
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return screen;
}
