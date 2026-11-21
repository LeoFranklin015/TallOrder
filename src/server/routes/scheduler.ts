import { Hono } from 'hono';
import { createDailyPost } from '../core/post';

export const scheduler = new Hono();

// Always answers 200 so the platform does not retry and double-post; createDailyPost is idempotent anyway.
scheduler.post('/daily-post', async (c) => {
  try {
    const post = await createDailyPost();
    return c.json(
      { status: 'ok', postId: post.id, created: post.created },
      200
    );
  } catch (error) {
    console.error('daily-post failed', error);
    return c.json({ status: 'error' }, 200);
  }
});
