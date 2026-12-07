// POST /api/simulate  { action: "likes" | "follow" | "comment" }
//                     { action: "reply", comment_id }  (a friend answers your reply)
//                     { action: "post" }  (a friend publishes a new photo to your Home)
//
// Makes the demo's fake users really interact with the visitor through Stream:
// they like posts, follow, and comment. We never write notifications by hand.
// Passing `create_notification_activity: true` tells Stream to add the
// notification to the post owner's built-in `notification` feed, where it is
// aggregated ("Alex and 4 others liked your post") and pushed live over
// WebSocket to every open tab.
import { NextResponse } from "next/server";
import { getStreamClient } from "@/lib/stream-server";
import { readDemoUserId } from "@/lib/demo-user";
import { FAKE_COMMENTS, FAKE_USERS, LATER_POSTS, REPLY_BACKS, attachmentFor, castId, pickRandom, shuffle } from "@/lib/demo-data";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getNotifyPrefs } from "@/lib/notify-prefs";

// "Get 5 likes" sends the likes one at a time, a moment apart.
export const maxDuration = 60;

type Action = "likes" | "follow" | "comment" | "reply" | "post";

/** Max notification activities per demo user before they must hit "Reset". */
// (A new demo already starts with ~70 notifications of history, see lib/history.ts.)
const NOTIFICATION_CAP = 250;
/** How many people like the post in one "likes" click. */
const LIKES_PER_CLICK = 5;

export async function POST(request: Request) {
  const userId = await readDemoUserId();
  if (!userId) return NextResponse.json({ error: "No demo session" }, { status: 401 });

  // 1. Abuse protection: 20 clicks a minute per IP (per server instance)...
  if (!rateLimit(`simulate:${clientIp(request)}`, 20, 60_000)) {
    return NextResponse.json({ error: "Slow down a little and try again in a minute." }, { status: 429 });
  }

  const { action, comment_id } = (await request.json().catch(() => ({}))) as { action?: Action; comment_id?: unknown };
  if (action !== "likes" && action !== "follow" && action !== "comment" && action !== "reply" && action !== "post") {
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }

  const client = getStreamClient();
  // The visitor's notification settings: a kind that's off still happens, but
  // without `create_notification_activity`, so nothing reaches their inbox.
  const notify = await getNotifyPrefs(userId);
  const offNote = (on: boolean) => (on ? "" : " (notifications for this are off)");

  // 2. ...and a hard cap per demo user, counted from Stream itself so it holds
  // across every serverless instance.
  const notifications = await client.feeds
    .feed("notification", userId)
    .getOrCreate({ user_id: userId, limit: 100 });
  const total = (notifications.aggregated_activities ?? []).reduce((n, g) => n + g.activity_count, 0);
  if (total >= NOTIFICATION_CAP) {
    return NextResponse.json(
      { error: "This demo inbox is full. Choose “Start over” for a fresh demo." },
      { status: 429 },
    );
  }

  if (action === "reply") {
    // A demo friend answers the visitor's reply to them.
    if (typeof comment_id !== "string") return NextResponse.json({ error: "Missing comment_id" }, { status: 400 });
    const { comment: reply } = await client.feeds.getComment({ id: comment_id });
    // Only for the visitor's own replies, and only to someone in the demo cast.
    if (reply.user.id !== userId || !reply.parent_id) {
      return NextResponse.json({ error: "Not your reply" }, { status: 400 });
    }
    const { comment: parent } = await client.feeds.getComment({ id: reply.parent_id });
    const friend = FAKE_USERS.find((u) => u.id === parent.user.id);
    if (!friend) return NextResponse.json({ error: "Nobody to answer" }, { status: 400 });

    await new Promise((resolve) => setTimeout(resolve, 1500)); // a beat, like someone typing
    await client.feeds.addComment({
      // A reply to your reply. Stream notifies the author of the comment being
      // replied to, so this is what puts a notification in your inbox.
      parent_id: reply.id,
      comment: pickRandom(REPLY_BACKS),
      user_id: friend.id,
      create_notification_activity: notify.replies,
    });
    return NextResponse.json({ message: `${friend.name} replied${offNote(notify.replies)}` });
  }

  if (action === "post") {
    // The next of a few held-back friend posts lands in the visitor's Home.
    // Like the seeded ones, it's written straight into their `timeline` and
    // authored by the friend; Stream pushes it to the open tab over WebSocket.
    // Fixed ids keep it to one each, so there's nothing to cap.
    const ids = LATER_POSTS.map((_, i) => `${userId}-later-${i}`);
    const { activities: existing } = await client.feeds.queryActivities({ filter: { id: { $in: ids } }, limit: ids.length });
    const done = new Set(existing.map((a) => a.id));
    const next = LATER_POSTS.findIndex((_, i) => !done.has(ids[i]));
    if (next === -1) {
      return NextResponse.json({ error: "Everyone's posted for now. Choose “Start over” for a fresh demo." }, { status: 409 });
    }
    const post = LATER_POSTS[next];
    await client.feeds.addActivity({
      id: ids[next],
      skip_existing: true,
      type: "post",
      feeds: [`timeline:${userId}`],
      user_id: castId(post.author),
      text: post.text,
      attachments: [attachmentFor(post)],
    });
    return NextResponse.json({ message: `${post.author} posted a photo`, view: "feed" });
  }

  // The visitor's posts: the things fake users react to.
  const { activities: posts } = await client.feeds
    .feed("user", userId)
    .getOrCreate({ user_id: userId, limit: 10 });
  if (posts.length === 0) return NextResponse.json({ error: "No posts to react to" }, { status: 400 });

  switch (action) {
    case "likes": {
      // Pile likes onto the top post so the grouping is obvious.
      const post = posts[0];

      // Stream deduplicates a person liking the same post twice, so pick
      // people who haven't liked it yet.
      const { reactions } = await client.feeds.queryActivityReactions({
        activity_id: post.id,
        filter: { reaction_type: "like" },
        limit: 100,
      });
      const alreadyLiked = new Set(reactions.map((r) => r.user.id));
      const likers = shuffle(FAKE_USERS.filter((u) => !alreadyLiked.has(u.id))).slice(0, LIKES_PER_CLICK);
      if (likers.length === 0) {
        return NextResponse.json({ error: "Everyone already liked this post. Choose “Start over” for a fresh demo." }, { status: 409 });
      }

      // One at a time, slightly apart, like real people tapping like. (Firing
      // them all in the same instant can leave the post's like count short.)
      for (const u of likers) {
        await client.feeds.addActivityReaction({
          activity_id: post.id,
          type: "like",
          user_id: u.id,
          // Stream adds a `reaction` notification to the post owner's
          // notification feed (created in the background, a moment later).
          create_notification_activity: notify.likes,
        });
        // Far enough apart that each notification lands on its own.
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
      return NextResponse.json({ message: `${likers.length} people liked your post${offNote(notify.likes)}` });
    }

    case "follow": {
      // Find someone who doesn't follow the visitor yet.
      const { follows } = await client.feeds.queryFollows({
        // Only check the cast: the visitor also has ~1.2k crowd followers.
        filter: { target_feed: `user:${userId}`, source_feed: { $in: FAKE_USERS.map((u) => `timeline:${u.id}`) } },
        limit: 100,
      });
      const following = new Set(follows.map((f) => f.source_feed.feed));
      const follower = shuffle(FAKE_USERS).find((u) => !following.has(`timeline:${u.id}`));
      if (!follower) {
        return NextResponse.json({ error: "Everyone already follows you. Choose “Start over” for a fresh demo." }, { status: 409 });
      }

      // In Stream Feeds, a person's `timeline` feed follows other people's `user` feeds.
      const timeline = client.feeds.feed("timeline", follower.id);
      await timeline.getOrCreate({ user_id: follower.id, limit: 1 });
      await client.feeds.follow({
        source: timeline.feed,
        target: `user:${userId}`,
        activity_copy_limit: 0, // don't copy old posts into their timeline
        // Stream adds a `follow` notification to the visitor's notification feed.
        create_notification_activity: notify.follows,
      });
      return NextResponse.json({ message: `${follower.name} started following you${offNote(notify.follows)}` });
    }

    case "comment": {
      const commenter = pickRandom(FAKE_USERS);
      // Comment on the top post most of the time, so comments group up too.
      const post = Math.random() < 0.7 ? posts[0] : pickRandom(posts);
      await client.feeds.addComment({
        object_id: post.id,
        object_type: "activity",
        comment: pickRandom(FAKE_COMMENTS),
        user_id: commenter.id,
        // Stream adds a `comment` notification to the post owner's notification feed.
        create_notification_activity: notify.comments,
      });
      return NextResponse.json({ message: `${commenter.name} commented on your post${offNote(notify.comments)}` });
    }
  }
}
