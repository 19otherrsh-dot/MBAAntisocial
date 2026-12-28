import { test, expect, devices, request } from '@playwright/test';
import { barriersEverywhere } from '@campus/core/testing/access';
import { silences } from '@campus/core/testing/nothing-comes';
import { authFile, type AccountName } from './global-setup';
import { as, expectNoHorizontalScroll, open, setUpTwoStep } from './helpers';

/** The people who run the place: their work first, nothing of a student's in the way, and decisions that can be put right. */
test.describe('as an admin', () => {
  test.use(as('admin'));

  test('what people report is decided once for everyone who reported it, and can be put back', async ({ page, baseURL }) => {
    const student = (name: AccountName) => request.newContext({ baseURL, storageState: authFile(name), extraHTTPHeaders: { origin: baseURL! } });
    const [author, ...readers] = await Promise.all((['priya', 'sneha', 'meera'] as const).map(student));
    const content = `Selling last year’s answers, ask me ${Date.now().toString(36)}`;
    const { post } = await (await author.post('/api/feed', { data: { content, category: 'ask', audience: 'campus' } })).json();
    for (const reader of readers) expect((await reader.post('/api/reports', { data: { targetType: 'post', target: post._id, reason: 'academic_integrity', detail: 'This is cheating.' } })).status()).toBe(201);
    const visible = async () => (await (await readers[0].get('/api/feed?scope=college')).text()).includes(content);
    expect(await visible()).toBe(true);

    // Today says that something waits, and leads there.
    await open(page, '/home');
    await expect(page.getByRole('heading', { name: /, Campus Admin$/ })).toBeVisible();
    await page.getByRole('region', { name: 'Waiting for you' }).getByRole('link', { name: 'Decide' }).click();
    await setUpTwoStep(page, '/moderation');

    const report = page.getByRole('article', { name: 'Post, Priya Deshmukh' }).filter({ hasText: content });
    await expect(report.getByText('Reported by 2 people')).toBeVisible();
    await report.getByRole('button', { name: 'Hide it' }).click();
    const dialog = page.getByRole('dialog', { name: 'Hide this?' });
    await dialog.getByLabel('Note for the record').fill('Sells answers');
    await dialog.getByRole('button', { name: 'Hide it' }).click();
    await expect(page.getByText('All 2 people who reported it have been told.')).toBeVisible();
    await expect(report).toHaveCount(0);
    expect(await visible()).toBe(false);

    await page.getByRole('tab', { name: 'Decided' }).click();
    const settled = page.getByRole('list', { name: 'Decided' }).getByRole('listitem').filter({ hasText: content });
    await expect(settled).toContainText('Hidden by Campus Admin');
    await expect(settled).toContainText('Sells answers');
    await settled.getByRole('button', { name: 'Put back' }).click();
    await expect(settled).toContainText('put back by Campus Admin');
    await expect(settled.getByRole('button', { name: 'Put back' })).toHaveCount(0);
    expect(await visible()).toBe(true);
    await Promise.all([author, ...readers].map((context) => context.dispose()));
  });

  test('whoever wrote what was hidden is told, asks for a second look, and hears the answer', async ({ page, browser, baseURL }) => {
    test.setTimeout(90_000);
    const author = await browser.newContext({ storageState: authFile('priya'), viewport: { width: 1200, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const theirs = await author.newPage();
    const reporter = await request.newContext({ baseURL, storageState: authFile('meera'), extraHTTPHeaders: { origin: baseURL! } });
    const content = `The mess food is a disgrace ${Date.now().toString(36)}`;
    const { post } = await (await author.request.post('/api/feed', { data: { content, category: 'general', audience: 'campus' }, headers: { origin: baseURL! } })).json();
    await reporter.post('/api/reports', { data: { targetType: 'post', target: post._id, reason: 'harassment', detail: 'Aimed at the cook' } });

    await open(page, '/moderation');
    await setUpTwoStep(page, '/moderation');
    await page.getByRole('article', { name: 'Post, Priya Deshmukh' }).filter({ hasText: content }).getByRole('button', { name: 'Hide it' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('A word to whoever wrote it').fill('Say it to the mess committee.');
    await dialog.getByRole('button', { name: 'Hide it' }).click();
    await expect(dialog).toHaveCount(0);

    await open(theirs, '/feed');
    await theirs.getByRole('button', { name: /^Notifications/ }).click();
    await theirs.getByRole('button', { name: /Your post was hidden/ }).first().click();
    await theirs.waitForURL('**/hidden/*');
    await expect(theirs.getByRole('heading', { name: 'Your post is hidden' })).toBeVisible();
    const main = theirs.getByRole('main');
    await expect(main).toContainText(content);
    await expect(main).toContainText('Say it to the mess committee.');
    await expect(main).not.toContainText(/Aimed at the cook|Meera|Campus Admin/);
    expect(await barriersEverywhere(theirs)).toEqual([]);
    expect(await silences(theirs, [new URL(theirs.url()).pathname])).toEqual([]);
    await theirs.reload();
    await theirs.getByLabel('Think this is wrong?').fill('It is about the food, and nobody is named.');
    await theirs.getByRole('button', { name: 'Ask for a second look' }).click();
    await expect(theirs.getByText('Someone will look at it again')).toBeVisible();
    // Somebody else with the address gets nothing.
    expect((await reporter.get(`/api${new URL(theirs.url()).pathname}`)).status()).toBe(404);

    await open(page, '/home');
    await page.getByRole('region', { name: 'Waiting for you' }).getByRole('link', { name: 'Look' }).click();
    const look = page.getByRole('article', { name: 'A second look at a post' }).filter({ hasText: content });
    await expect(look).toContainText('nobody is named');
    await expect(look).toContainText('You hid this yourself.');
    expect(await barriersEverywhere(page)).toEqual([]);
    await look.getByRole('button', { name: 'Put it back' }).click();
    await expect(look).toHaveCount(0);
    await theirs.reload();
    await expect(theirs.getByRole('heading', { name: 'Your post is back' })).toBeVisible();
    await Promise.all([author.close(), reporter.dispose()]);
  });

  test('a staff page that cannot check who is there says so, and is never left empty', async ({ page }) => {
    const check = '**/api/me/two-factor';
    let answer = () => {};
    const held = new Promise<void>((resolve) => { answer = resolve; });
    await page.route(check, async (route) => { await held; await route.abort(); });
    await open(page, '/moderation');
    const main = page.getByRole('main');
    await expect(main.locator('.skeleton').first()).toBeVisible();
    answer();
    await expect(main.getByText('We could not reach the server. Check your connection and try again.')).toBeVisible();
    await page.unroute(check);
    await main.getByRole('button', { name: 'Try again' }).click();
    await expect(main.getByRole('heading', { name: 'Moderation' }).or(main.getByRole('heading', { name: /two-step verification|Confirm it’s you/ })).last()).toBeVisible();
  });
});

test.describe('as the placement office', () => {
  test.use(as('placements'));

  test('its pages hold its own work, and not a student’s', async ({ page, browser }) => {
    await open(page, '/home');
    const menu = page.getByRole('navigation', { name: 'Main' });
    await expect(menu.getByRole('link', { name: 'Campus report' })).toBeVisible();
    for (const name of ['Path', 'Pipeline', 'Flashcards', 'Moderation', 'Admin']) await expect(menu.getByRole('link', { name, exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /daily goal/ })).toHaveCount(0);

    await open(page, '/season');
    await expect(page.getByRole('region', { name: 'Company visits' })).toBeVisible();
    await expect(page.getByRole('region', { name: /Today’s plan|Your shortlists/ })).toHaveCount(0);

    await open(page, '/profile');
    await expect(page.getByText('IIM Ahmedabad · Placement office')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Security' })).toBeVisible();
    for (const name of ['Badges', 'Visibility', 'Hosting']) await expect(page.getByRole('heading', { name, exact: true })).toHaveCount(0);

    // On a phone, the four tabs are the four things they come for.
    const phone = await browser.newContext({ ...devices['Pixel 7'], storageState: authFile('placements') });
    const small = await phone.newPage();
    await open(small, '/campus');
    const tabs = small.getByRole('navigation', { name: 'Sections' });
    await expect(tabs.getByRole('link')).toHaveText(['Today', 'Feed', 'Season', 'Report']);
    await expect(tabs.getByRole('link', { name: 'Report' })).toHaveAttribute('aria-current', 'page');
    await expectNoHorizontalScroll(small);
    await phone.close();
  });
});
