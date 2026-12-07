"use client";

// The floating glass tab bar, plus the "Demo" button beside it.
//
// New notifications pop a red bubble over the bell (ActivityBubble).
// The red dot on the bell comes from `unseen` from `useNotificationStatus(feed)`. Stream keeps
// it current over WebSocket: a new notification bumps it, and opening the
// Activity tab (in this tab or any other) marks everything seen and clears it.
import { AnimatePresence, motion } from "motion/react";
import { type Feed, useNotificationStatus } from "@stream-io/feeds-react-sdk";
import {
  RiGroupFill,
  RiHome5Fill,
  RiHome5Line,
  RiGroupLine,
  RiNotification3Fill,
  RiNotification3Line,
} from "@remixicon/react";
import { Avatar } from "./Avatar";
import { ActivityBubble } from "./ActivityBubble";
import { TryItButton } from "./TryItSheet";
import { useDemo } from "./DemoContext";
import { useEffect, useState } from "react";
import { scroller, scrollTop } from "@/lib/scroll";

export type View = "feed" | "friends" | "activity" | "you";

export function TabBar({
  view,
  onChange,
  notifications,
  user,
}: {
  view: View;
  onChange: (view: View) => void;
  notifications: Feed;
  user: { name: string; image: string };
}) {
  const { unseen = 0 } = useNotificationStatus(notifications) ?? {};
  const tucked = useScrollingDown(view);
  const { framed } = useDemo();

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[440px] px-4 pb-[max(20px,env(safe-area-inset-bottom))]">
      {/* The Demo button floats above the right end, so the tab bar itself stays centered. */}
      {/* It slides away while you scroll down (so it never sits on the last
          post) and comes back as soon as you scroll up. */}
      {/* Whenever the phone frame shows, the demo controls sit beside it instead. */}
      {!framed && (
      <motion.div
        className="absolute bottom-full right-4 mb-2.5"
        animate={tucked ? { x: 140, opacity: 0 } : { x: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 420, damping: 36 }}
      >
        <TryItButton current={view} onSee={(v) => onChange(v)} />
      </motion.div>
      )}
      {/* Icon-only. Each tab keeps an accessible name. */}
      <nav aria-label="Main" className="glass pointer-events-auto mx-auto flex h-14 w-full max-w-[288px] items-center gap-0.5 rounded-full p-1">
        <Tab
          label="Feed"
          active={view === "feed"}
          onClick={() => onChange("feed")}
          icon={view === "feed" ? <RiHome5Fill size={24} /> : <RiHome5Line size={24} />}
        />
        <Tab
          label="Following"
          active={view === "friends"}
          onClick={() => onChange("friends")}
          icon={view === "friends" ? <RiGroupFill size={24} /> : <RiGroupLine size={24} />}
        />
        <Tab
          label={unseen ? `Activity, ${unseen} new` : "Activity"}
          active={view === "activity"}
          onClick={() => onChange("activity")}
          icon={
            <span className="relative block">
              {view === "activity" ? <RiNotification3Fill size={24} /> : <RiNotification3Line size={24} />}
              <ActivityBubble feed={notifications} view={view} />
              <AnimatePresence>
                {unseen > 0 && (
                  // A small red dot on the bell. It pops, and sends out a soft
                  // ring, every time the count changes.
                  <motion.span
                    key={unseen}
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 600, damping: 20 }}
                    className="absolute right-0 top-0 block h-2 w-2 rounded-full bg-signal shadow-[0_0_0_1.5px_var(--color-panel)]"
                  >
                    <motion.span
                      aria-hidden
                      initial={{ scale: 1, opacity: 0.55 }}
                      animate={{ scale: 3.2, opacity: 0 }}
                      transition={{ duration: 0.9, ease: "easeOut" }}
                      className="absolute inset-0 rounded-full bg-signal"
                    />
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
          }
        />
        <Tab
          label="You"
          active={view === "you"}
          onClick={() => onChange("you")}
          icon={<Avatar name={user.name} image={user.image} size={26} />}
        />
      </nav>
    </div>
  );
}

function Tab({
  label,
  icon,
  active,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-current={active ? "page" : undefined}
      className={`relative flex h-12 min-w-0 flex-1 items-center justify-center rounded-full transition-[color,transform] duration-150 active:scale-[0.92] ${
        active ? "text-ink" : "text-tab-idle hover:text-ink"
      }`}
    >
      {active && (
        <motion.span
          layoutId="tab-capsule"
          transition={{ type: "spring", stiffness: 500, damping: 38 }}
          className="glass-active absolute inset-0 rounded-full"
        />
      )}
      <span className="relative">{icon}</span>
    </button>
  );
}

/** True while the page is being scrolled down (away from the top). */
function useScrollingDown(resetKey: string) {
  const [down, setDown] = useState(false);
  useEffect(() => {
    const target = scroller();
    let last = scrollTop();
    const onScroll = () => {
      const y = scrollTop();
      if (Math.abs(y - last) < 6) return; // ignore tiny jitters
      setDown(y > last && y > 80);
      last = y;
    };
    target.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      target.removeEventListener("scroll", onScroll);
      setDown(false);
    };
  }, [resetKey]);
  return down;
}
