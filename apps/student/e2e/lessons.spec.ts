import { test, expect, type Page } from '@playwright/test';
import { courseOf, itemsOf } from '@campus/core/lessons/course';
import type { Item } from '@campus/core/lessons/types';
import { barriersEverywhere } from '@campus/core/testing/access';
import { as, dismissCelebrations, expectNoHorizontalScroll, open } from './helpers';

const words = (item: Item) => (item.kind === 'judge' ? item.say : item.kind === 'fill' ? item.text.split('___')[0].trim() : item.ask);

/** Answers what is on the screen, right or wrong, the way a person would. Gives back what it was. */
async function answer(page: Page, items: readonly Item[], right = true): Promise<Item> {
  await expect(page.getByRole('progressbar', { name: 'How far through' })).toBeVisible();
  const asked = (await page.getByRole('main').innerText()).replace(/\s+/g, ' ');
  const item = items.find((each) => asked.includes(words(each).replace(/\s+/g, ' ')))!;
  const press = (group: string, name: string) => page.getByRole('group', { name: group }).getByRole('button', { name, exact: true }).click();
  if (item.kind === 'match') {
    if (!right) { await press('First half', item.pairs[0][0]); await press('Second half', item.pairs[1][1]); await expect(page.getByText('Not a pair. Try another.')).toBeAttached(); await page.waitForTimeout(500); }
    for (const [left, partner] of item.pairs) { await press('First half', left); await press('Second half', partner); }
    return item;
  }
  if (item.kind === 'order') for (const step of right ? item.steps : [...item.steps].reverse()) await press('Still to place', step);
  else if (item.kind === 'judge') await press('Answers', item.so === right ? 'True' : 'False');
  else await press('Answers', item.options[right ? 0 : 1]);
  await page.getByRole('button', { name: 'Check' }).click();
  return item;
}
const goOn = (page: Page) => page.getByRole('button', { name: /^(Continue|Got it)$/ }).click();

test.describe('as an engineering student', () => {
  // Nobody else's test touches their lessons.
  test.use(as('nikhil'));

  test('a lesson from the path: a slip comes round again, and it all counts', async ({ page }) => {
    await open(page, '/home');
    const [{ lessons }] = courseOf('engineering');
    const items = itemsOf(lessons[0]);
    await expect(page.getByRole('link', { name: `${lessons[0].title}, next` })).toBeVisible();
    await expect(page.getByRole('button', { name: `${lessons[1].title}, opens after the one before it` })).toBeVisible();
    await expectNoHorizontalScroll(page);

    await page.getByRole('link', { name: `${lessons[0].title}, next` }).click();
    // The lesson has the screen to itself.
    await expect(page.getByRole('progressbar', { name: 'How far through' })).toBeVisible();
    await expect(page.getByRole('navigation')).toHaveCount(0);

    // Everything right but the last, which is wrong at first and is asked again.
    for (let turn = 0; turn < items.length - 1; turn += 1) {
      await answer(page, items);
      if (turn < 2) expect(await barriersEverywhere(page)).toEqual([]);
      await expectNoHorizontalScroll(page);
      await goOn(page);
    }
    const slipped = await answer(page, items, false);
    await expect(page.getByText(/^Not quite|with a slip on the way/)).toBeVisible();
    // The signal goes, just as it ends.
    await page.context().setOffline(true);
    await goOn(page);
    if (slipped.kind !== 'match') { await expect(page.getByText('One more look')).toBeVisible(); await answer(page, items); await goOn(page); }
    await expect(page.getByRole('heading', { name: 'Not saved yet' })).toBeVisible();
    await page.context().setOffline(false);
    await page.getByRole('button', { name: 'Try again' }).click();

    await expect(page.getByRole('img', { name: '2 of 3 stars' })).toBeVisible();
    expect(await barriersEverywhere(page)).toEqual([]);
    await expect(page.getByRole('button', { name: `Next: ${lessons[1].title}` })).toBeVisible();
    await page.getByRole('link', { name: 'Back to your path' }).click();
    // What it unlocked is celebrated here, and not on top of how it went.
    await expect(page.getByRole('heading', { name: 'Quick Study · Tier 1' })).toBeVisible();
    await page.getByRole('button', { name: 'CONTINUE', exact: true }).click();
    await dismissCelebrations(page);
    await expect(page.getByRole('link', { name: `${lessons[0].title}, done, 2 of 3 stars` })).toBeVisible();
    await expect(page.getByRole('link', { name: `${lessons[1].title}, next` })).toBeVisible();

    // The slip waits under Mistakes, and goes once it is put right.
    await page.getByRole('link', { name: /^Mistakes/ }).click();
    await answer(page, items);
    await goOn(page);
    await expect(page.getByRole('heading', { name: 'Mistakes put right!' })).toBeVisible();
    await page.getByRole('link', { name: 'Back to your path' }).click();
    await dismissCelebrations(page);
    await expect(page.getByRole('link', { name: `${lessons[1].title}, next` })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Mistakes/ })).toHaveCount(0);
  });

  test('with only a keyboard, and stopping asks first', async ({ page }) => {
    await open(page, '/learn/impressions-1');
    await expect(page.getByRole('heading', { name: 'How long should “Tell me about yourself” take?' })).toBeVisible();
    await page.keyboard.press('1');
    await expect(page.locator('[data-option="1"]')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: /^(Continue|Got it)$/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Put a good answer in order.' })).toBeFocused();
    await page.getByRole('button', { name: 'Stop this lesson' }).click();
    await page.getByRole('dialog', { name: 'Stop here?' }).getByRole('button', { name: 'Keep going' }).click();
    await expect(page.getByRole('heading', { name: 'Put a good answer in order.' })).toBeVisible();
    await page.getByRole('button', { name: 'Stop this lesson' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Stop', exact: true }).click();
    await page.waitForURL('**/home');
  });
});

test('anyone can try a lesson before signing up', async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto('/');
  await page.getByRole('group', { name: 'Answers' }).getByRole('button', { name: 'Just below' }).click();
  await expect(page.getByText('You got it.')).toBeVisible();
  await page.getByRole('region', { name: 'What do you study?' }).getByRole('link', { name: /^Law/ }).click();
  const items = itemsOf(courseOf('law')[0].lessons[0]);
  await page.getByRole('button', { name: 'Start' }).click();
  for (let turn = 0; turn < items.length; turn += 1) { await answer(page, items); await goOn(page); }
  await expect(page.getByRole('heading', { name: 'Not one mistake!' })).toBeVisible();
  await page.getByRole('link', { name: 'Create a free account' }).click();
  await page.waitForURL('**/register?field=law');
  await context.close();
});
