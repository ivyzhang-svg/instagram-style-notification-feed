// POST /api/reset
//
// Clears the visitor's demo: deletes their feeds (posts, plus the likes,
// comments and follows on them, plus their notifications) and their Stream
// user, then gives the visitor a fresh demo user.
//
// Why a fresh user instead of only deleting notifications? Stream deduplicates
// notifications (the same person liking the same post twice only notifies
// once), so leftover likes and follows would block new notifications.
import { NextResponse, after } from "next/server";
import { getStreamClient } from "@/lib/stream-server";
import { ensureDemoUser, issueNewDemoUserId, readDemoUserId, sessionValue } from "@/lib/demo-user";
import { refillStock, takeReadyDemo } from "@/lib/demo-pool";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { waitForTask } from "@/lib/crowd";

// Starting over seeds a fresh demo user (a few seconds), so allow some headroom.
export const maxDuration = 60;

export async function POST(request: Request) {
  const userId = await readDemoUserId();
  if (!userId) return NextResponse.json({ ok: true });

  if (!rateLimit(`reset:${clientIp(request)}`, 5, 60_000)) {
    return NextResponse.json({ error: "Too many resets, try again in a minute." }, { status: 429 });
  }

  // Clean up the old demo user after the response is sent, so the visitor
  // isn't kept waiting. Hard-deleting a feed removes its activities and
  // everything attached to them (reactions, comments, follows); it runs as a
  // background task, which has to finish before the user can be removed.
  after(async () => {
    const client = getStreamClient();
    try {
      const tasks = await Promise.all(
        ["user", "timeline", "notification"].map((group) =>
          client.feeds.deleteFeed({ feed_group_id: group, feed_id: userId, hard_delete: true }),
        ),
      );
      await Promise.all(tasks.map((t) => waitForTask(t.task_id)));
      await client.deleteUsers({ user_ids: [userId], user: "hard" });
    } catch (err) {
      console.error("reset cleanup failed", err);
    }
  });

  // The replacement: a ready-made demo if there is one (lib/demo-pool.ts),
  // otherwise one built right here, so every open tab that reloads after the
  // reset picks up the same new user from the cookie.
  const ready = await takeReadyDemo();
  const newUserId = await issueNewDemoUserId(ready);
  if (!ready) await ensureDemoUser(newUserId, true);
  after(refillStock);
  return NextResponse.json({ ok: true, session: sessionValue(newUserId) });
}
