import { expect, type Page } from '@playwright/test';
import type { Item } from '@campus/core/lessons/types';

const words = (item: Item) => (item.kind === 'judge' ? item.say : item.kind === 'fill' ? item.text.split('___')[0].trim() : item.ask);

/** Answers what is on the screen, right or wrong, the way a person would. Gives back what it was. */
export async function answer(page: Page, items: readonly Item[], right = true): Promise<Item> {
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
export const goOn = (page: Page) => page.getByRole('button', { name: /^(Continue|Got it)$/ }).click();
