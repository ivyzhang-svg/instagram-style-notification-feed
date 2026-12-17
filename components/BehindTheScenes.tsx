"use client";

// "Behind the scenes" for the Activity tab: the Stream data behind the inbox.
//
// - The panel shows the notification feed's id, the live unseen/unread counts
//   from `useNotificationStatus`, the aggregation format, and the last
//   `feed.markActivity(...)` call the inbox made.
// - Grouping modes: "By post" is what Stream does live. "By type" and "By
//   person" are previews: the same notifications regrouped here in the browser,
//   with the format string you'd set on the `notification` feed group to get
//   that grouping from Stream for real. (Changing the real format would change
//   it for every visitor, so the demo previews it instead.)
import { useEffect, useRef } from "react";
import type { AggregatedActivityResponse, ActivityResponse } from "@stream-io/feeds-react-sdk";
import { Avatar } from "./Avatar";
import { useDemo } from "./DemoContext";

export type GroupingMode = "post" | "type" | "person";

export const FORMATS: Record<GroupingMode, { label: string; format: string }> = {
  post: { label: "By post", format: "{{ target_id }}_{{ type }}_{{ time.strftime('%Y-%m-%d') }}" },
  type: { label: "By type", format: "{{ type }}_{{ time.strftime('%Y-%m-%d') }}" },
  person: { label: "By person", format: "{{ user_id }}_{{ type }}_{{ time.strftime('%Y-%m-%d') }}" },
};

export function InspectPanel({
  feedId,
  unseen,
  unread,
  mode,
  onMode,
  bare = false,
}: {
  feedId: string;
  unseen: number;
  unread: number;
  mode: GroupingMode;
  onMode: (m: GroupingMode) => void;
  /** In the panel beside the phone: no card, no title of its own. */
  bare?: boolean;
}) {
  const { lastCall } = useDemo();
  return (
    <div className={bare ? "text-[13px]" : "mx-4 mt-1 rounded-[18px] bg-ink/[0.04] p-3.5 text-[13px]"}>
      {bare ? (
        <p className="truncate font-mono text-[11px] text-muted">{feedId}</p>
      ) : (
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-medium">Behind the scenes</span>
          <span className="truncate font-mono text-[11px] text-muted">{feedId}</span>
        </div>
      )}

      <dl className="mt-2.5 grid grid-cols-2 gap-2">
        <Stat label="unseen" value={unseen} hint="drives the bell's dot" />
        <Stat label="unread" value={unread} hint="drives each row's dot" />
      </dl>

      <p className="mt-3 text-[12px] font-medium text-muted">Group notifications</p>
      <div role="radiogroup" aria-label="Grouping" className="mt-1.5 flex gap-1.5">
        {(Object.keys(FORMATS) as GroupingMode[]).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => onMode(m)}
            className={`h-7 rounded-full px-3 text-[12px] transition-colors ${
              mode === m ? "bg-ink font-medium text-paper" : "bg-ink/[0.05] text-ink/70 hover:text-ink"
            }`}
          >
            {FORMATS[m].label}
          </button>
        ))}
      </div>
      <code className="mt-2 block break-all rounded-lg bg-paper px-2.5 py-1.5 font-mono text-[11px] leading-4 text-ink/75">
        {FORMATS[mode].format}
      </code>
      <p className="mt-1.5 text-[12px] leading-4 text-ink/65">
        {mode === "post"
          ? "Live: this is the format Stream is using right now."
          : "Preview: regrouped here in your browser. Set this format on the notification feed group to get it from Stream."}
      </p>

      {lastCall && (
        <>
          <p className="mt-3 text-[12px] font-medium text-muted">Last call</p>
          <code className="mt-1 block break-all font-mono text-[11px] leading-4 text-ink/75">{lastCall}</code>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div className="rounded-xl bg-paper px-2.5 py-2">
      <dt className="font-mono text-[11px] text-muted">{label}</dt>
      <dd className="text-[17px] font-medium leading-6">{value}</dd>
      <dd className="text-[11px] leading-4 text-ink/60">{hint}</dd>
    </div>
  );
}

/** The raw fields of one Stream group, shown under its row. */
export function GroupData({ group }: { group: AggregatedActivityResponse }) {
  return (
    <code className="-mt-1 mb-2 ml-[56px] mr-6 block break-all font-mono text-[11px] leading-4 text-ink/60">
      {short(group.group)} · count <Live value={group.activity_count} /> · users{" "}
      <Live value={`${group.user_count}${group.user_count_truncated ? "+" : ""}`} /> ·{" "}
      <Live value={group.is_seen ? "seen" : "unseen"} /> · <Live value={group.is_read ? "read" : "unread"} />
    </code>
  );
}

/**
 * A value that flashes Stream blue when it changes, then settles back, so you
 * can see which field Stream just updated. Nothing flashes on first render.
 */
function Live({ value }: { value: string | number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  useEffect(() => {
    if (prev.current === value) return;
    prev.current = value;
    ref.current?.animate([{ offset: 0, color: "#005fff", backgroundColor: "rgba(0, 95, 255, 0.14)" }], {
      duration: 900,
      easing: "cubic-bezier(0.23, 1, 0.32, 1)",
    });
  }, [value]);
  return (
    <span ref={ref} className="-mx-0.5 rounded-[3px] px-0.5">
      {value}
    </span>
  );
}

/** Shortens the demo user id inside a group key, so the key fits on a phone. */
function short(key: string) {
  return key.replace(/^demo-[a-z0-9]{12}[-_]/, "…");
}

// ---- Grouping previews --------------------------------------------------

type Preview = { key: string; actors: { id: string; name: string; image?: string }[]; title: string; detail: string };

/** Regroups the loaded notifications by type or by person (newest first). */
export function regroup(groups: AggregatedActivityResponse[], mode: Exclude<GroupingMode, "post">): Preview[] {
  const activities: ActivityResponse[] = groups.flatMap((g) => g.activities);
  const buckets = new Map<string, ActivityResponse[]>();
  for (const a of activities) {
    const day = new Date(a.created_at).toISOString().slice(0, 10);
    const key = mode === "type" ? `${a.type}_${day}` : `${a.user.id}_${a.type}_${day}`;
    buckets.set(key, [...(buckets.get(key) ?? []), a]);
  }
  return [...buckets.entries()]
    .map(([key, items]) => {
      items.sort((x, y) => new Date(y.created_at).getTime() - new Date(x.created_at).getTime());
      const actors = uniqueActors(items);
      const type = items[0].type;
      const posts = new Set(items.map((a) => a.notification_context?.target?.id).filter(Boolean)).size;
      const n = items.length;
      const name = actors[0]?.name ?? "Someone";
      let title: string;
      let detail: string;
      if (mode === "type") {
        title = type === "reaction" ? `${n} ${n === 1 ? "like" : "likes"}` : type === "comment" ? `${n} ${n === 1 ? "comment" : "comments"}` : type === "comment_reply" ? `${n} ${n === 1 ? "reply" : "replies"}` : `${n} new ${n === 1 ? "follower" : "followers"}`;
        detail = type === "follow" ? `From ${actors.length} people` : `On ${posts} ${posts === 1 ? "post" : "posts"}, from ${actors.length} people`;
      } else {
        title = type === "reaction" ? `${n} ${n === 1 ? "like" : "likes"} from ${name}` : type === "comment" ? `${n} ${n === 1 ? "comment" : "comments"} from ${name}` : type === "comment_reply" ? `${n} ${n === 1 ? "reply" : "replies"} from ${name}` : `${name} followed you`;
        detail = type === "follow" ? "Follows" : `On ${posts} ${posts === 1 ? "post" : "posts"}`;
      }
      return { key, actors, title, detail, latest: new Date(items[0].created_at).getTime() };
    })
    .sort((a, b) => b.latest - a.latest);
}

function uniqueActors(items: ActivityResponse[]) {
  const seen = new Map<string, { id: string; name: string; image?: string }>();
  for (const a of items) if (!seen.has(a.user.id)) seen.set(a.user.id, { id: a.user.id, name: a.user.name ?? a.user.id, image: a.user.image });
  return [...seen.values()];
}

export function PreviewRow({ preview }: { preview: Preview }) {
  const [first, second] = preview.actors;
  return (
    <li className="flex items-center gap-3 px-1 py-3">
      <span className="relative h-11 w-11 shrink-0">
        {second ? (
          <>
            <Avatar name={second.name} image={second.image} size={30} ringColor="var(--color-paper)" className="absolute left-0 top-0" />
            <Avatar name={first.name} image={first.image} size={31} ringColor="var(--color-paper)" className="absolute bottom-0 right-0" />
          </>
        ) : (
          first && <Avatar name={first.name} image={first.image} size={44} />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium tracking-[-0.01em]">{preview.title}</span>
        <span className="block truncate text-sm text-muted">{preview.detail}</span>
      </span>
    </li>
  );
}
