import { test, expect } from '@playwright/test';
import '../../../scripts/load-env';
import mongoose from 'mongoose';
import { as, open } from './helpers';

test.use(as('arjun'));

test('reaching the daily AI limit says so plainly and does not offer a pointless retry', async ({ page }) => {
  await open(page, '/ai-interview');
  await page.getByRole('button', { name: 'Allow and continue' }).click();
  await expect(page.getByText(/AI replies left today/)).toBeVisible();

  // Spend the allowance the way sixty real replies would have.
  const { user } = await (await page.request.get('/api/me')).json();
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const connection = await mongoose
    .createConnection(process.env.MONGODB_URI!, { dbName: process.env.MONGODB_DB_NAME })
    .asPromise();
  await connection.collection('aiquotacounters').updateOne(
    { key: `person:${user.id}:${day}` },
    { $set: { used: 100_000, expiresAt: new Date(Date.now() + 3_600_000) } },
    { upsert: true }
  );
  await connection.close();

  await open(page, '/ai-interview');
  await expect(page.getByText('You have used today’s AI replies.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Start the interview' }).click();
  await expect(page.getByText(/AI replies for today\. They reset at midnight/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
});
