# How to build an Instagram-style notification feed with Stream Feeds

A complete, working Next.js app that shows how to build an Instagram-style notification inbox with [Stream Feeds](https://getstream.io/activity-feeds/) (Stream's Activity Feeds v3 API):

- **Grouped notifications:** "Alex and 12 others liked your photo", grouped by Stream on the server.
- **An unread badge that stays in sync** across tabs and devices, in real time.
- **Seen and read:** seen when the inbox opens, read when you tap a notification, plus "Mark all as read".

**[Open the live demo →](https://instagram-style-notification-feed.vercel.app)** &nbsp; [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fivyzhang-svg%2Finstagram-style-notification-feed&env=STREAM_API_KEY,STREAM_API_SECRET&envDescription=Your%20Stream%20app%27s%20API%20key%20and%20secret&envLink=https%3A%2F%2Fdashboard.getstream.io&project-name=stream-notification-feed&repository-name=stream-notification-feed)

![The demo app: a photo feed, the Activity inbox with grouped notifications, and a profile](docs/hero.jpg)

<p align="center">
  <img src="docs/notif-live-moments.webp" width="320" alt="On Home, the Dynamic Island opens into a banner: 'ana.luz and 4 others liked your video', then folds back as the bell gets a dot. In Activity, new likes drop in one by one as their own rows, then fold into the video's card as its faces and count catch up: 'Your video got 10 likes'.">
</p>
<p align="center"><sub>Demo friends like a video. Stream pushes each notification live: it opens out of the island, and in the inbox each like folds into its group.</sub></p>

Every visitor gets their own demo account. Use the **Demo** controls to have demo friends like, comment, follow and post, and watch it all arrive.

An inbox needs something to notify about, so around it is a small but complete photo-sharing app, and every part of it runs on Stream Feeds too: a home timeline, posting, likes, comments with threaded replies, saves, follows and a profile. See [The rest of the app](#the-rest-of-the-app).

**Building a TikTok-style video feed instead?** The companion repo shows how to build a For You feed ranked by watch time, completions and rewatches with Stream Feeds. See **[tiktok-style-for-you-feed](https://github.com/ivyzhang-svg/tiktok-style-for-you-feed)**.

**Built with** [Stream Feeds](https://getstream.io/activity-feeds/) ([`@stream-io/feeds-react-sdk`](https://www.npmjs.com/package/@stream-io/feeds-react-sdk) in the browser, [`@stream-io/node-sdk`](https://www.npmjs.com/package/@stream-io/node-sdk) on the server), Next.js 16 (App Router), Tailwind CSS and Motion.

> **Why this exists.** I built this app, from the design and code to deploying it, by pairing with an AI coding agent and leaning on Stream Feeds for everything hard: grouping, read and seen state, and live updates. If I can ship an Instagram-style notification inbox this way, you can too.

## Quick start

```bash
git clone https://github.com/ivyzhang-svg/instagram-style-notification-feed.git
```

```bash
cd instagram-style-notification-feed && npm install && cp .env.example .env.local
```

Add your `STREAM_API_KEY` and `STREAM_API_SECRET` from the [Stream dashboard](https://dashboard.getstream.io) to `.env.local` (a [free account](https://getstream.io/try-for-free/) is enough), then:

```bash
npm run dev
```

Open http://localhost:3000. More detail, the Stream CLI route and troubleshooting are in [Run it yourself](#run-it-yourself).

## Contents

- **Build the inbox**
  - [How do I set up a notification feed with Stream Feeds?](#how-do-i-set-up-a-notification-feed-with-stream-feeds)
  - [How do I group notifications like "Alex and 12 others liked your post"?](#how-do-i-group-notifications-like-alex-and-12-others-liked-your-post)
  - [How do I show an unread notification badge that stays in sync?](#how-do-i-show-an-unread-notification-badge-that-stays-in-sync)
  - [How do I mark notifications as read and seen?](#how-do-i-mark-notifications-as-read-and-seen)
  - [Copy this into your app](#copy-this-into-your-app)
- **Go further**
  - [Use cases](#use-cases)
  - [FAQ](#faq): grouping, pagination, notification types, existing apps, preferences and more
  - [The rest of the app](#the-rest-of-the-app): home timeline, posting, comments and threads, following, profile
  - [Build it yourself vs. Stream Feeds](#build-it-yourself-vs-stream-feeds)
- **This repo**
  - [Run it yourself](#run-it-yourself) and [Troubleshooting](#troubleshooting)
  - [Building this with an AI coding agent?](#building-this-with-an-ai-coding-agent)
  - [How the demo works](#how-the-demo-works) and [What this demo doesn't do](#what-this-demo-doesnt-do)

---

## How do I set up a notification feed with Stream Feeds?

Stream Feeds gives every user a few feeds. This app uses three, all built in:

| Feed | What it holds |
| --- | --- |
| `user:<id>` | The user's own posts. This is what friends like and comment on. |
| `timeline:<id>` | The home feed. It *follows* friends' `user` feeds, so their posts show up here. |
| `notification:<id>` | The user's notifications, already grouped, with read and seen tracking. |

You don't have to configure the `notification` feed group. It comes with grouping (aggregation) and `track_seen` / `track_read` turned on.

### 1. Sign user tokens on the server

Your Stream **API key** is public and goes to the browser. Your **API secret** stays on the server and signs a token for each user. In Next.js, that's a route handler ([`app/api/token/route.ts`](app/api/token/route.ts)):

```ts
// app/api/token/route.ts
import { NextResponse } from "next/server";
import { StreamClient } from "@stream-io/node-sdk";

const client = new StreamClient(process.env.STREAM_API_KEY!, process.env.STREAM_API_SECRET!);

export async function GET() {
  const userId = await getSignedInUserId(); // your auth (the demo uses a cookie)
  const token = client.generateUserToken({ user_id: userId, validity_in_seconds: 60 * 60 });
  return NextResponse.json({ token });
}
```

The server client lives in [`lib/stream-server.ts`](lib/stream-server.ts), which imports `server-only` so the secret can never end up in a client bundle.

### 2. Connect the client and watch the notification feed

In the browser, create the Feeds client with a `tokenProvider` that calls your route, then load the notification feed with `watch: true`. Watching subscribes to real-time updates over WebSocket ([`components/DemoApp.tsx`](components/DemoApp.tsx)):

```tsx
"use client";
import { useEffect, useMemo } from "react";
import { StreamFeeds, useCreateFeedsClient } from "@stream-io/feeds-react-sdk";

async function tokenProvider() {
  const res = await fetch("/api/token");
  return (await res.json()).token;
}

export function App({ apiKey, user }) {
  const client = useCreateFeedsClient({ apiKey, userData: user, tokenOrProvider: tokenProvider });
  const notifications = useMemo(() => client?.feed("notification", user.id), [client, user.id]);

  useEffect(() => {
    // watch: true → new notifications, counts and read/seen changes arrive live
    notifications?.getOrCreate({ limit: 20, watch: true });
  }, [notifications]);

  if (!client || !notifications) return null;
  return (
    <StreamFeeds client={client}>
      <NotificationBadge feed={notifications} />
      <Inbox feed={notifications} />
    </StreamFeeds>
  );
}
```

### 3. Create notifications

You don't write to the notification feed yourself. When someone likes, comments or follows, pass `create_notification_activity: true`, and Stream adds the notification to the right person's `notification` feed ([`app/api/simulate/route.ts`](app/api/simulate/route.ts)):

```ts
// Someone likes a post → the post's author gets a "liked your photo" notification
await client.feeds.addActivityReaction({
  activity_id: post.id,
  type: "like",
  user_id: liker.id,
  create_notification_activity: true,
});

// Someone comments → the author gets a "commented" notification
await client.feeds.addComment({
  object_id: post.id,
  object_type: "activity",
  comment: "What film stock is this?",
  user_id: commenter.id,
  create_notification_activity: true,
});

// Someone follows → the followed user gets a "followed you" notification
await client.feeds.follow({
  source: `timeline:${follower.id}`,
  target: `user:${userId}`,
  create_notification_activity: true,
});
```

The same flag works from the client SDK. In this app, when *you* like a friend's photo, the friend gets notified the same way ([`components/FeedView.tsx`](components/FeedView.tsx)).

---

## How do I group notifications like "Alex and 12 others liked your post"?

Stream groups notifications on the server. The built-in `notification` feed uses this aggregation format:

```
{{ target_id }}_{{ type }}_{{ time.strftime('%Y-%m-%d') }}
```

So all likes on the same post on the same day become one group. In this app, a group id looks like `demo-…-post-3_reaction_2026-12-02`. Comments and follows group the same way. To group differently (by type, by person, by week), see [How do I customize notification grouping?](#how-do-i-customize-notification-grouping)

![The same notifications grouped two ways. By post, Stream's default: "alex.morgan, olive.fields and 3 others liked your video". By type: "46 likes on 13 posts, from 22 people", "29 comments", "5 new followers".](docs/grouping.jpg)

On the client, `useAggregatedActivities` returns the groups. Each one already has everything the row needs:

| Field | Meaning |
| --- | --- |
| `activities` | The notifications in the group, newest first |
| `activity_count` | How many notifications are in the group (always exact) |
| `user_count` | How many *different* people caused them |
| `user_count_truncated` | `true` when `user_count` hit its cap, so show "99+" |
| `is_read`, `is_seen` | Read and seen state for the whole group |

Turning a group into a sentence takes a few lines ([`lib/notification-text.ts`](lib/notification-text.ts)):

```tsx
import { useAggregatedActivities } from "@stream-io/feeds-react-sdk";

function Inbox({ feed }) {
  const { aggregated_activities: groups = [] } = useAggregatedActivities(feed) ?? {};
  return groups.map((group) => <NotificationRow key={group.group} group={group} />);
}

function describe(group) {
  const latest = group.activities[0];            // newest first
  const name = latest.user.name;                  // "alex.morgan"
  const others = group.user_count - 1;            // distinct people, not activities
  const action =
    latest.type === "reaction" ? "liked your photo" :
    latest.type === "follow"   ? "followed you" :
    `commented ${group.activity_count} times`;
  return others > 0
    ? `${name} and ${others}${group.user_count_truncated ? "+" : ""} others ${action}`
    : `${name} ${action}`;
}
```

The post itself, including its thumbnail, comes with each notification as `notification_context.target`, so the row can show the photo without a second request.

---

## How do I show an unread notification badge that stays in sync?

`useNotificationStatus(feed)` gives you `unseen` and `unread` for the notification feed. Because the feed is watched, Stream pushes every change over WebSocket. The badge updates when a new notification arrives, and it clears in *every* open tab and device as soon as the inbox is opened in any of them. There's no polling, and you don't need a store of your own ([`components/TabBar.tsx`](components/TabBar.tsx)):

```tsx
import { useNotificationStatus } from "@stream-io/feeds-react-sdk";

function NotificationBadge({ feed }) {
  const { unseen = 0 } = useNotificationStatus(feed) ?? {};
  if (unseen === 0) return null;
  return <span className="badge" aria-label={`${unseen} new`} />;
}
```

<img src="docs/live-grouping.webp" width="454" alt="New likes arrive and join an existing group live: 'Your video got 5 likes' becomes 'Your video got 10 likes', and 'camila.santos, dev.shoots and 3 others' becomes 'cruz.sunday, ines.dlc and 8 others'">

**Seen or read, which one drives the badge?** Use `unseen` for the badge: it clears when the person *opens* the inbox, like on Instagram. Use `unread` (and each group's `is_read`) for the per-row dot, which clears when the person *taps* that notification.

---

## How do I mark notifications as read and seen?

All three cases use `feed.markActivity`. Stream updates the counts and broadcasts the new state to every client ([`components/ActivityView.tsx`](components/ActivityView.tsx)):

```tsx
const { unseen = 0 } = useNotificationStatus(feed) ?? {};

// 1. Opening the inbox marks everything as seen (clears the badge).
//    It also catches notifications that arrive while the inbox is open.
useEffect(() => {
  if (unseen > 0) feed.markActivity({ mark_all_seen: true });
}, [feed, unseen]);

// 2. Tapping a notification marks that group as read (clears its dot).
function open(group) {
  if (!group.is_read) feed.markActivity({ mark_read: [group.group] });
}

// 3. "Mark all as read" marks every group as read.
<button onClick={() => feed.markActivity({ mark_all_read: true })}>Mark all as read</button>
```

The demo shows unread notifications as large cards and read ones as compact rows under **Today**, **Yesterday**, **Last 7 days** and **Last 30 days**. "Mark all as read" lives in the inbox's ⋮ menu.

---

## Copy this into your app

Two drop-in components: a bell with a live unseen count, and an inbox that groups notifications, marks them seen when it opens and read when tapped. They're unstyled, so you can bring your own design. You only need the Stream React SDK (`npm install @stream-io/feeds-react-sdk`) and a route that signs user tokens ([step 1 above](#1-sign-user-tokens-on-the-server)).

```tsx
// NotificationInbox.tsx
"use client";
import { useEffect } from "react";
import {
  type AggregatedActivityResponse,
  type Feed,
  useAggregatedActivities,
  useNotificationStatus,
} from "@stream-io/feeds-react-sdk";

/** The bell: shows how many notification groups are unseen, live. */
export function NotificationBell({ feed, onClick }: { feed: Feed; onClick?: () => void }) {
  const { unseen = 0 } = useNotificationStatus(feed) ?? {};
  return (
    <button type="button" onClick={onClick} aria-label={unseen > 0 ? `Notifications, ${unseen} new` : "Notifications"}>
      Notifications
      {unseen > 0 && <span className="badge">{unseen > 99 ? "99+" : unseen}</span>}
    </button>
  );
}

/** The inbox: grouped notifications. Opening it marks them seen; tapping one marks it read. */
export function Inbox({ feed }: { feed: Feed }) {
  const { aggregated_activities: groups = [], has_next_page, loadNextPage } = useAggregatedActivities(feed) ?? {};
  const { unseen = 0, unread = 0 } = useNotificationStatus(feed) ?? {};

  // Opening the inbox clears the bell (and catches notifications that arrive while it's open).
  useEffect(() => {
    if (unseen > 0) feed.markActivity({ mark_all_seen: true });
  }, [feed, unseen]);

  return (
    <section aria-label="Notifications">
      <button type="button" disabled={unread === 0} onClick={() => feed.markActivity({ mark_all_read: true })}>
        Mark all as read
      </button>
      <ul>
        {groups.map((group) => (
          <li key={group.group}>
            <button
              type="button"
              onClick={() => !group.is_read && feed.markActivity({ mark_read: [group.group] })}
              style={{ fontWeight: group.is_read ? 400 : 600 }}
            >
              {describe(group)}
            </button>
          </li>
        ))}
      </ul>
      {has_next_page && (
        <button type="button" onClick={() => loadNextPage?.()}>
          Load more
        </button>
      )}
    </section>
  );
}

/** "alex.morgan and 12 others liked your post" */
function describe(group: AggregatedActivityResponse) {
  const latest = group.activities[0];
  const name = latest?.user.name ?? latest?.user.id ?? "Someone";
  const others = group.user_count - 1;
  const who = others > 0 ? `${name} and ${others}${group.user_count_truncated ? "+" : ""} ${others === 1 ? "other" : "others"}` : name;
  if (latest?.type === "reaction") return `${who} liked your post`;
  if (latest?.type === "follow") return `${who} followed you`;
  if (latest?.type === "comment") return `${who} commented on your post`;
  return `${who} interacted with you`;
}
```

Wire them up with your Stream API key and the signed-in user:

```tsx
// Notifications.tsx
"use client";
import { useEffect, useMemo, useState } from "react";
import { StreamFeeds, useCreateFeedsClient } from "@stream-io/feeds-react-sdk";
import { Inbox, NotificationBell } from "./NotificationInbox";

export function Notifications({ apiKey, user }: { apiKey: string; user: { id: string; name?: string } }) {
  const client = useCreateFeedsClient({
    apiKey,
    userData: user,
    tokenOrProvider: () => fetch("/api/token").then((r) => r.json()).then((d) => d.token),
  });
  const feed = useMemo(() => client?.feed("notification", user.id), [client, user.id]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    feed?.getOrCreate({ limit: 20, watch: true }); // watch: live updates over WebSocket
  }, [feed]);

  if (!client || !feed) return null;
  return (
    <StreamFeeds client={client}>
      <NotificationBell feed={feed} onClick={() => setOpen((o) => !o)} />
      {open && <Inbox feed={feed} />}
    </StreamFeeds>
  );
}
```

---

## Use cases

The same notification feed works anywhere people need to know what happened while they were away. Some examples, and what each notification is in Stream:

| App | Notifications | How they're created |
| --- | --- | --- |
| Photo or video sharing (this demo) | "Alex and 12 others liked your photo", "hana.frames commented", "bo.lens followed you" | Built in: pass `create_notification_activity: true` on the like, comment or follow |
| Community or forum | "3 replies to your comment", "You were mentioned in a thread" | Built in: replies (`comment_reply`), and mentions when you pass `mentioned_user_ids` (`mention`, `comment_mention`) |
| Creator platform | "Your post reached 1,000 likes", "12 new subscribers this week" | Custom: your server adds a `milestone` activity to `notification:<user>` |
| Marketplace | "You have a new offer on your bike", "Your item sold" | Custom: your server adds `offer` or `sale` activities when they happen |
| Team or SaaS app | "Priya commented on Q4 roadmap", "You were assigned a task" | Built in for comments; custom `assigned` activities for the rest |
| Fitness or learning app | "5 friends gave you kudos", "You hit a 30-day streak" | Built in for reactions; custom `streak` activities |

Built-in notifications are grouped, counted and marked read for you. Custom ones get the same grouping and read state; see [How do I handle multiple notification types?](#how-do-i-handle-multiple-notification-types)

---

## FAQ

### How do I customize notification grouping?

Grouping is the `notification` feed group's **aggregation format**, a template Stream fills in for every notification. Notifications with the same result go in the same group. Change it once, on the server:

```ts
// Node.js, server side. Applies to every user's notification feed.
await client.feeds.updateFeedGroup({
  id: "notification",
  aggregation: { format: "{{ type }}_{{ time.strftime('%Y-%m-%d') }}" },
});
```

| You want | Format | Reads like |
| --- | --- | --- |
| Per post, per day (the default) | `{{ target_id }}_{{ type }}_{{ time.strftime('%Y-%m-%d') }}` | "Alex and 12 others liked your photo" |
| Per type, per day | `{{ type }}_{{ time.strftime('%Y-%m-%d') }}` | "You have 23 new likes" |
| Per person, per day | `{{ user_id }}_{{ type }}_{{ time.strftime('%Y-%m-%d') }}` | "3 likes from alex.morgan" |
| Per post, per week | `{{ target_id }}_{{ type }}_{{ time.strftime('%Y-%W') }}` | "40 likes on your photo this week" |

- Existing notifications are regrouped with the new format; you don't need to migrate anything.
- The template uses Jinja syntax, so you can mix rules, for example grouping follows by person and everything else by post: `{% if verb == 'follow' %}…{% else %}…{% endif %}`. See [Aggregation](https://getstream.io/activity-feeds/docs/react/aggregation/) in the Stream docs.
- To try a format before changing it for everyone, the demo's **Behind the scenes** panel regroups your notifications in the browser ([`components/BehindTheScenes.tsx`](components/BehindTheScenes.tsx)).
- Don't want grouping at all? Turn aggregation off on the feed group and read `activities` instead of `aggregated_activities`; every notification is then its own row.

### How do I implement pagination?

Ask for a page size when you load the feed, then load more with the hook:

```tsx
await feed.getOrCreate({ limit: 20, watch: true }); // first page

const { aggregated_activities = [], has_next_page, loadNextPage } = useAggregatedActivities(feed) ?? {};

{has_next_page && <button onClick={() => loadNextPage()}>Load more</button>}
```

- A page is 20 **groups**, not 20 notifications. Each group carries its own `activity_count`, so "Alex and 12 others" stays exact without loading the other 12.
- Stream uses cursors (`next`), so new notifications arriving at the top don't shift the pages you've loaded.
- New notifications arrive over WebSocket and are added to the top on their own; you only page backwards.
- If you filter the list on the client (Likes, Comments…), one page may have nothing that matches. The demo keeps loading older pages until something does, and starts as soon as you pick a filter with nothing loaded yet, so it never shows "Nothing here yet" while there are older notifications to check ([`components/ActivityView.tsx`](components/ActivityView.tsx), `loadMore`).
- Comments page the same way with `useActivityComments` (`has_next_page`, `loadNextPage`), and so do a comment's replies (`useActivityComments({ feed, parentComment })`).

### How do I handle multiple notification types?

Every notification has a `type`. Stream creates `reaction`, `comment`, `comment_reply`, `follow`, `mention`, `comment_mention` and `comment_reaction` for you (this demo uses the first four). Switch on it to pick the text and layout ([`lib/notification-text.ts`](lib/notification-text.ts), [`components/ActivityCards.tsx`](components/ActivityCards.tsx)):

```tsx
function NotificationRow({ group }) {
  const latest = group.activities[0];
  switch (latest.type) {
    case "reaction":      return <Likes group={group} />;
    case "comment":       return <Comment group={group} text={latest.notification_context?.trigger?.comment?.comment} />;
    case "comment_reply": return <Reply group={group} />;
    case "follow":        return <Follow group={group} />;
    case "milestone":     return <Milestone count={latest.custom?.count} />; // your own type
    default:              return <Generic group={group} />;
  }
}
```

For anything Stream doesn't create for you, add the notification from your server with your own `type`:

```ts
await client.feeds.addActivity({
  feeds: [`notification:${userId}`],
  type: "milestone",
  text: "Your photo reached 1,000 likes",
  user_id: userId, // who the notification is about
  custom: { count: 1000 },
});
```

- Custom types get the same grouping, unread counts and read state as built-in ones.
- The default format groups by `target_id`, which only built-in notifications have. If you add custom ones, include something they do have, like `{{ type }}` or a `custom` field. See [Adding notification activities](https://getstream.io/activity-feeds/docs/react/notification-feeds/).
- Filters (All, Likes, Comments, Replies, Follows) are a `type` check on each group. Per-type settings are a check on the server before creating the notification; see [the question on preferences](#how-do-i-let-people-turn-off-some-kinds-of-notifications).

### How do I integrate the components into an existing application?

You don't need to adopt the rest of this app. If your app already has users and a backend:

1. **Install the SDKs:** `npm install @stream-io/feeds-react-sdk` (browser) and `@stream-io/node-sdk` (server).
2. **Sign tokens on your server** for your existing user ids, behind your existing login ([step 1](#1-sign-user-tokens-on-the-server)). Keep `STREAM_API_SECRET` on the server.
3. **Create the client once** near the root of your app, for the signed-in user, with `useCreateFeedsClient` and `<StreamFeeds>` ([step 2](#2-connect-the-client-and-watch-the-notification-feed)).
4. **Load and watch their notification feed:** `client.feed("notification", user.id).getOrCreate({ limit: 20, watch: true })`.
5. **Drop in the bell and inbox** from [Copy this into your app](#copy-this-into-your-app), and style them like the rest of your app.
6. **Create notifications where things already happen.** If likes, comments and follows go through Stream, add `create_notification_activity: true`. If they live in your own database, call `client.feeds.addActivity({ feeds: ["notification:<id>"], … })` from the server code that saves them, or from a webhook.
7. **Give users names and pictures** with `client.upsertUsers(...)` on the server, so rows can say who did what.

Nothing here depends on Next.js: the server pieces are two calls (sign a token, add an activity), and the client pieces are React hooks.

### How do I let people turn off some kinds of notifications?

Stream only creates a notification when the write that causes it passes `create_notification_activity: true`. Save the person's choices (here on their Stream user, as `custom.notify`), read them on the server, and set that flag per kind. The like or comment still happens; it just doesn't reach their inbox ([`lib/notify-prefs.ts`](lib/notify-prefs.ts), [`app/api/simulate/route.ts`](app/api/simulate/route.ts)). In the demo, it's the inbox's ⋮ menu → **Notification settings**.

### How do I show a "since you were last here" summary?

`useNotificationStatus(feed)` also returns `last_seen_at`: when the inbox was last opened. Count the notifications in unseen groups that are newer than that, before you mark them seen:

```ts
const { last_seen_at } = useNotificationStatus(feed) ?? {};
const fresh = groups
  .filter((g) => !g.is_seen)
  .flatMap((g) => g.activities)
  .filter((a) => !last_seen_at || new Date(a.created_at) > new Date(last_seen_at));
const likes = fresh.filter((a) => a.type === "reaction").length; // "5 likes on 1 post"
```

### How does Instagram group likes into one notification?

It gives every notification a grouping key, such as the post, the type and the day, and shows each key as one row: "Alex and 12 others liked your post". Stream Feeds does this on the server with the `notification` feed's aggregation format (`{{ target_id }}_{{ type }}_{{ time.strftime('%Y-%m-%d') }}`). See [How do I group notifications](#how-do-i-group-notifications-like-alex-and-12-others-liked-your-post).

### What's the difference between seen and read notifications?

Seen means the person opened the inbox; it clears the badge. Read means they tapped that notification; it clears its dot. Stream tracks both per group (`is_seen`, `is_read`) and as totals (`unseen`, `unread`). See [How do I mark notifications as read and seen](#how-do-i-mark-notifications-as-read-and-seen).

### How do I keep a notification badge in sync across tabs and devices?

Keep the state on the server and subscribe to it. Load the notification feed with `watch: true` and read `unseen` from `useNotificationStatus(feed)`. When the inbox is opened anywhere, Stream pushes the new count to every open tab and device over WebSocket. No polling, no local store.

### How do I show "and 12 others" without counting the same person twice?

Use the group's `user_count` (distinct people), not `activity_count` (notifications). One person who comments three times is `activity_count: 3`, `user_count: 1`.

### How do I avoid duplicate notifications when someone likes, unlikes and likes again?

The built-in `notification` feed deduplicates by default. You can change the deduplication window on the feed group (for example `24h`). Comments are never deduplicated: each one is its own notification.

### Do I need my own backend?

Only to sign user tokens with your API secret (and for actions taken on someone else's behalf, like this demo's demo friends). Likes, comments, follows, posting and marking notifications read all go straight from the client to Stream with the user's token.

### Where are the docs?

[Stream Feeds React docs](https://getstream.io/activity-feeds/docs/react/), [Node docs](https://getstream.io/activity-feeds/docs/node/), and the [notification feeds guide](https://getstream.io/activity-feeds/docs/react/notification-feeds/).

---

## The rest of the app

Everything outside the inbox, by feature. Each one is a few Stream Feeds calls; the files are linked.

### Home: friends' photos and videos

Home is your `timeline` feed. Your timeline follows your friends' `user` feeds, so Stream fills it with their posts; you only read it:

```tsx
const timeline = client.feed("timeline", userId, { onNewActivity: () => "add-to-start" });
await timeline.getOrCreate({ limit: 20, watch: true });
const { activities = [] } = useFeedActivities(timeline) ?? {};
```

- **New posts without the feed jumping.** By default a client-side feed only adds new activities the current user made. For a home feed, pass `onNewActivity: () => "add-to-start"` so friends' posts arrive over WebSocket too. Then hold the ones that arrive while the person is scrolled down behind a "New posts" pill, and show them when they tap it or scroll back to the top ([`components/FeedView.tsx`](components/FeedView.tsx)).
- **Video posts.** A post's attachment can be `{ type: "video", asset_url, image_url }`, where `image_url` is the poster frame. The demo's videos autoplay muted while on screen, and you tap to pause ([`components/PostMedia.tsx`](components/PostMedia.tsx)).
- **Pull to refresh** reloads with the same `getOrCreate` call ([`components/PullToRefresh.tsx`](components/PullToRefresh.tsx)).

### Posting

One call from the client: `` client.addActivity({ feeds: [`user:${userId}`], type: "post", text, attachments: [{ type: "image", image_url }] }) ``. The post lands in the user's `user` feed, and every `timeline` that follows it gets it too ([`components/NewPostPage.tsx`](components/NewPostPage.tsx)).

### Likes, comments, saves, hide and report

Likes are reactions (`client.addActivityReaction` / `deleteActivityReaction`), comments use `client.addComment` and `useActivityComments`, saves are bookmarks (`client.addBookmark` / `deleteBookmark`), "Not interested" is `client.activityFeedback({ hide: true })`, and reporting is `client.moderation.flag(...)`. All of them are in [`components/FeedView.tsx`](components/FeedView.tsx) and [`components/PostPage.tsx`](components/PostPage.tsx).

To notify the post's author, pass `create_notification_activity: true` on the like itself, from the client: `client.addActivityReaction({ activity_id, type: "like", create_notification_activity: true })`. Comments take the same flag.

### Threaded replies

A reply is a comment with a `parent_id`: `client.addComment({ parent_id: comment.id, comment, create_notification_activity: true })`. Each comment carries a `reply_count`, and `useActivityComments({ feed, parentComment })` loads its replies into state, so threads open on demand and new replies arrive live. Stream notifies the author of the comment being replied to with a `comment_reply` notification ([`components/PostPage.tsx`](components/PostPage.tsx)).

On the post page, "View 4 replies" opens a thread. Comments are loaded with `depth: 3`, so the count includes replies to replies.

### Following

Following someone is a follow from your `timeline` feed to their `user` feed, which is also what puts their posts on Home ([`components/FollowButton.tsx`](components/FollowButton.tsx)):

```ts
await client.feed("timeline", myId).follow(`user:${theirId}`);
```

The Following tab lists who you follow and who follows you with `client.queryFollows({ filter: { source_feed: "timeline:<you>" } })` and `useFollowers(feed)` ([`components/FriendsView.tsx`](components/FriendsView.tsx)). Following back from a notification is the same call.

### Profile

Your photos are your `user` feed, read with `useFeedActivities(userFeed)`. Follower and following counts come with the feeds: `useFeedMetadata(userFeed).follower_count` and `useFeedMetadata(timeline).following_count` ([`components/ProfileView.tsx`](components/ProfileView.tsx)).

---

## Build it yourself vs. Stream Feeds

What an Instagram-style notification inbox needs, and where it comes from with Stream Feeds:

| What it needs | Build it yourself | With Stream Feeds |
| --- | --- | --- |
| A notification for the right person on every like, comment and follow | Write a row per recipient on every action, in the same request or a job queue | Pass `create_notification_activity: true` on the reaction, comment or follow |
| "Alex and 12 others liked your post" | A grouping job or query by post, type and day; merge new events into existing groups; count distinct people | The `notification` feed's aggregation format; each group has `activity_count` and `user_count` |
| No duplicates when someone likes, unlikes and likes again | Track who already triggered what | Deduplication is on by default (the window is configurable) |
| Unseen badge and unread dots | Per-user seen and read state per group, plus counters that stay consistent with it | `track_seen` and `track_read` are on for the built-in group; `feed.markActivity(...)` and `useNotificationStatus` |
| Live updates in every open tab and device | A WebSocket server with auth, reconnects and fan-out to each of the user's connections | `getOrCreate({ watch: true })` |
| The post's thumbnail next to the notification | A second query, or a denormalized copy | `notification_context.target` comes with each notification |
| Paging through older notifications | Cursor pagination over groups | `has_next_page` and `loadNextPage()` from `useAggregatedActivities` |

Your server still signs user tokens and decides who may do what; Stream stores, groups and delivers.

---

## Run it yourself

You need Node.js 20 or newer and a free [Stream account](https://getstream.io/try-for-free/).

1. **Clone and install**

   ```bash
   git clone https://github.com/ivyzhang-svg/instagram-style-notification-feed.git
   ```

   ```bash
   cd instagram-style-notification-feed && npm install
   ```

2. **Add your Stream keys.** Copy `.env.example` to `.env.local` and fill in `STREAM_API_KEY` and `STREAM_API_SECRET` from your app in the [Stream dashboard](https://dashboard.getstream.io). Or use the [Stream CLI](https://getstream.io/cli/):

   ```bash
   getstream login
   ```

   ```bash
   getstream init
   ```

   ```bash
   getstream env --target web && mv .env .env.local
   ```

   `--target web` writes the `STREAM_API_KEY` and `STREAM_API_SECRET` names this app reads. The secret is never printed.

3. **Start it**

   ```bash
   npm run dev
   ```

   Open http://localhost:3000. The first visit sets up the demo data in your Stream app (28 demo friends and a crowd of background followers), so it takes a few seconds.

**Deploying:** click **Deploy with Vercel** at the top of this page. Vercel copies the repo to your GitHub account and asks for `STREAM_API_KEY` and `STREAM_API_SECRET`. Or import the repo in Vercel yourself and add those two environment variables.

### Troubleshooting

| What you see | What to do |
| --- | --- |
| "Couldn't start the demo: Missing STREAM_API_KEY" | Add `STREAM_API_KEY` and `STREAM_API_SECRET` to `.env.local` (see step 2), then stop and restart `npm run dev`. Next.js only reads env files when it starts. |
| "Couldn't connect to Stream" | The key and secret don't match. Copy both from the same app in the [Stream dashboard](https://dashboard.getstream.io), then restart the dev server. |
| The first load takes several seconds | Expected once per Stream app: the first visit creates the demo friends and the crowd of background followers. After that, a new visitor takes about 4 seconds. |
| "Slow down a little and try again in a minute." | The **Demo** controls allow 20 actions a minute from the same network (IP address). Wait a minute. |
| "Everyone already liked this post" or "This demo inbox is full" | You've used up the demo friends for that action, or hit the demo's notification cap. Choose **Start over** (in the **Demo** controls or your profile menu). |
| Videos don't autoplay on an iPhone | Low Power Mode blocks autoplay on every website. Tap a video to play it, or turn Low Power Mode off. |

---

## Building this with an AI coding agent?

Install Stream's agent skills, so Claude Code, Cursor, Codex and other agents use the current Stream Feeds v3 APIs instead of guessing:

```bash
getstream skills stream-react --claude
```

Use `--universal` instead of `--claude` for Cursor, Codex and other agents that read `.agents/skills`. Then ask your agent something like *"Add an Instagram-style notification inbox with Stream Feeds: grouped notifications, a live unread badge, and mark as read/seen."*

---

## How the demo works

The browser talks to your server only to get set up and to sign tokens. Everything else goes straight to Stream, and Stream pushes changes back over a WebSocket.

```mermaid
flowchart LR
  B["Browser<br/>Next.js app + Stream React SDK"]
  N["Your Next.js server<br/>route handlers + Stream Node SDK"]
  S[("Stream Feeds")]
  B -- "session, user token, demo actions" --> N
  N -- "API secret: sign tokens, seed demo data,<br/>demo friends' likes, comments and follows" --> S
  B -- "user token: like, comment, post, mark read" --> S
  S -. "WebSocket: new notifications,<br/>unseen and unread counts" .-> B
```

- **No sign-up.** Each visitor gets their own demo user, kept in an `httpOnly` cookie ([`lib/demo-user.ts`](lib/demo-user.ts)). The user starts with photos and videos, friends to follow, about 1.2k followers and some notification history, so the inbox isn't empty. The demo opens on the Activity tab.
- **Demo controls** call [`/api/simulate`](app/api/simulate/route.ts), which has demo friends really like, comment on, follow you or post through Stream, using `create_notification_activity`. The notifications you see are created by Stream, not faked in the UI. On a wide screen the controls sit beside the phone; on a phone they're the **Demo** button ([`components/SidePanels.tsx`](components/SidePanels.tsx), [`components/TryItSheet.tsx`](components/TryItSheet.tsx)).
- **Behind the scenes** shows the Stream data for the tab you're on: the live `unseen` and `unread` counts, each group's key and state, the last `markActivity` call, and previews of other grouping formats with the exact format string to set ([`components/BehindTheScenes.tsx`](components/BehindTheScenes.tsx)). It sits beside the phone on a wide screen, and behind a button on the Activity tab on a phone.
- **Start over** calls [`/api/reset`](app/api/reset/route.ts), which deletes your demo feeds and user and gives you a fresh one.
- **Old demos are deleted.** Once a day, Vercel Cron ([`vercel.json`](vercel.json)) calls [`/api/cleanup`](app/api/cleanup/route.ts), which deletes demo users older than 8 days with their feeds and everything they did in Stream ([`lib/cleanup.ts`](lib/cleanup.ts)). Set `CRON_SECRET` in your Vercel project: Vercel sends it with each run, and the route turns away any call without it.
- **Since you were last here.** When you open Activity after notifications arrived, one sentence sums up what's new ("Your video got 5 likes, hana.frames commented, and bo.lens followed you."), counted from the notifications newer than Stream's `last_seen_at`.
- **A card for each kind of notification**, all from the same aggregated group ([`components/ActivityCards.tsx`](components/ActivityCards.tsx)). Likes show your photo with the likers' faces. Comments show what was said, with a reply field: the reply is `client.addComment({ parent_id, comment })`, threaded under their comment. When someone replies to you, Stream sends a `comment_reply` notification, shown as "replied". A new follower gets a Follow back button. Read notifications become one line each: who did it (avatar with a badge for the kind), what they did, and the post on the right.
- **Threaded replies** on every post: "View 2 replies" under a comment, a line down the open thread, an "Author" tag on the poster's replies, and "View thread" from Activity. A new demo starts with a few short conversations already under some comments, and after you reply to a demo friend, they answer a moment later.
- **Neutral colors, red for new.** White in light mode and black in dark, so the photos carry the color. The one accent is red (`--color-signal`), used only for what's new or liked: unread dots, the bell's dot, "Since you were last here" and liked hearts. Restyle the whole app by changing the tokens in [`app/globals.css`](app/globals.css).
- **Light and dark.** It follows the device's setting, or pick one with the **Appearance** switch in the demo controls. Every color is a token in [`app/globals.css`](app/globals.css), with night values for `prefers-color-scheme: dark` and for `data-theme="dark"` ([`components/ThemeSwitch.tsx`](components/ThemeSwitch.tsx)).
- **Safe to leave public.** The API secret is only read server-side, user tokens are signed on the server, and `/api/simulate` is rate-limited per IP and capped per demo user so it can't be used to flood the app.

| Where | What |
| --- | --- |
| [`app/api/token/route.ts`](app/api/token/route.ts) | Signs user tokens (the only place the secret is used for auth) |
| [`app/api/cleanup/route.ts`](app/api/cleanup/route.ts), [`lib/cleanup.ts`](lib/cleanup.ts) | Deletes demo users older than 8 days, once a day |
| [`app/api/simulate/route.ts`](app/api/simulate/route.ts) | Likes, comments, follows, replies and posts from demo friends |
| [`components/ActivityView.tsx`](components/ActivityView.tsx) | The inbox: the summary, cards and read rows, seen and read |
| [`components/ActivityCards.tsx`](components/ActivityCards.tsx) | A card for each kind of notification, and the read rows |
| [`components/NotificationSettings.tsx`](components/NotificationSettings.tsx), [`lib/notify-prefs.ts`](lib/notify-prefs.ts), [`app/api/preferences/route.ts`](app/api/preferences/route.ts) | Which kinds of notification you get, saved on your Stream user |
| [`components/TabBar.tsx`](components/TabBar.tsx) | The live unread badge |
| [`components/BehindTheScenes.tsx`](components/BehindTheScenes.tsx), [`components/SidePanels.tsx`](components/SidePanels.tsx) | The Stream data behind each tab, and grouping previews |
| [`lib/notification-text.ts`](lib/notification-text.ts) | Turns a group into "Alex and 12 others liked your photo" |
| [`components/FeedView.tsx`](components/FeedView.tsx), [`components/PostPage.tsx`](components/PostPage.tsx) | The timeline, likes, comments and threaded replies, saves, hide and report |
| [`components/PullToRefresh.tsx`](components/PullToRefresh.tsx) | Pull down to reload Home or Activity |

### What this demo doesn't do

This is a demo, so a few things are simplified. If you use it as a starting point, here's what to change for production:

- **Sign-in.** Visitors get a throwaway demo user from a cookie. Use your real authentication in [`app/api/token/route.ts`](app/api/token/route.ts) and sign tokens only for the signed-in user.
- **Rate limiting.** The limit on the **Demo** controls is kept in each server's memory, so on Vercel each server instance counts separately. Use a shared store (for example Redis) for real limits. The cap on notifications per demo user is counted from Stream, so it does hold across servers.
- **Clean-up.** Abandoned demo users stay in your Stream app until someone presses **Start over**. A real app wouldn't create them; for a demo like this, add a scheduled job that deletes old ones.
- **Posting.** New posts use the demo's own photos, so the public demo can't be used to host files. A real app would upload images (for example with `client.uploadImage`) and run them through moderation.
- **Demo data.** The demo friends, the crowd of 1,400 background accounts and the notification history exist only to make the demo feel lived-in.

---

## Credits and license

Photos and videos are the author's own (location data removed). Profile pictures are from [Unsplash](https://unsplash.com) under the Unsplash License. The app is a demo and isn't affiliated with Instagram. It uses no Instagram branding or assets.

The code is [MIT licensed](LICENSE). The photos and videos in `public/images` and `public/videos` are not covered by the MIT license: they're the author's own and are included only for this demo.
