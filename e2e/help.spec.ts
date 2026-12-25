import { expect, test, type Browser, type Page } from '@playwright/test';
import mongoose from 'mongoose';
import { ALUMNI, authFile, CALENDARS, STUDENT } from './places';
import type { Someone } from './setup';

/**
 * Help, from asking in one app to answering in the other. The people differ by
 * device, so desktop and phone can run side by side on one database.
 */
const CAST = {
  desktop: { alum: 'ishaan', alumName: 'Ishaan Gupta', student: 'sneha', studentName: 'Sneha Kulkarni', second: 'arjun', company: 'Quiet Capital' },
  mobile: { alum: 'lakshmi', alumName: 'Lakshmi Menon', student: 'meera', studentName: 'Meera Nair', second: 'tanvi', company: 'Tata Steel' },
} as const;
const cast = () => CAST[test.info().project.name as keyof typeof CAST];

test.describe.configure({ mode: 'serial' });
test.beforeAll(() => mongoose.connect(process.env.MONGODB_URI!));
test.afterAll(() => mongoose.disconnect());

async function as(browser: Browser, who: Someone, baseURL: string): Promise<Page> {
  return (await browser.newContext({ ...test.info().project.use, baseURL, storageState: authFile(who) })).newPage();
}
const inStudentApp = (browser: Browser, who: Someone) => as(browser, who, STUDENT);
const inAlumniApp = (browser: Browser, who: Someone) => as(browser, who, ALUMNI);

/** Goes there, and waits until the page has something to say. Milestones the game wants to celebrate come first. */
async function visit(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('main .skeleton').first()).toBeHidden();
  // React can hold a hidden copy of part of the page for a moment before it
  // swaps it in. `getByLabel` finds hidden things, so wait until it is gone.
  await expect(page.locator('div[hidden][id^="S:"]')).toHaveCount(0);
  const go = page.getByRole('button', { name: 'CONTINUE' });
  for (let i = 0; i < 4 && (await go.isVisible()); i += 1) await go.click();
}
async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), page.url()).toBeLessThanOrEqual(0);
}
const mentorCard = (page: Page, name: string) => page.getByRole('article', { name, exact: true });
/** Every calendar's entries that mention this person. */
const entriesNaming = async (name: string) => {
  const all = (await (await fetch(`${CALENDARS}/all`)).json()) as Array<Array<{ summary: string; hangoutLink?: string }>>;
  return all.flat().filter(({ summary }) => summary.includes(name));
};

async function review(page: Page, comment: string) {
  await page.getByRole('button', { name: 'Leave feedback' }).click();
  const dialog = page.getByRole('dialog');
  for (const group of await dialog.getByRole('radiogroup').all()) await group.getByRole('radio', { name: '5 out of 5' }).click();
  await dialog.getByRole('textbox').fill(comment);
  await dialog.getByRole('button', { name: 'Submit feedback' }).click();
  await expect(page.getByText('Feedback submitted')).toBeVisible();
}

test('a student books an alum, both calendars change, both say how it went, and a full mentor gets no more', async ({ browser }) => {
  const { alum, alumName, student, studentName, second, company } = cast();
  const host = await inAlumniApp(browser, alum);
  const guest = await inStudentApp(browser, student);

  // The alum says what they offer: one request a month.
  await visit(host, '/help');
  await host.getByRole('link', { name: 'Set it up' }).click();
  await host.getByText('Take requests from students').click();
  await host.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(host.getByText('Add at least one time you are free.')).toBeVisible();
  await host.getByLabel('What you do', { exact: true }).fill(`Manager at ${company}`);
  await host.getByLabel('Companies you know').fill(company);
  for (let i = 0; i < 3; i += 1) await host.getByRole('button', { name: 'Add hours' }).click();
  await host.getByLabel('Most requests in a month').fill('1');
  await host.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(host.getByText('Students at your college can see you.')).toBeVisible();
  await fits(host);

  // Both connect a calendar.
  for (const [page, path] of [[host, '/help/settings'], [guest, '/profile']] as const) {
    await visit(page, path);
    await page.getByRole('button', { name: 'Connect Google Calendar' }).click();
    await expect(page.getByText('Google Calendar, with Google Meet links')).toBeVisible();
    await fits(page);
  }

  // The student finds them by company and books a time.
  await visit(guest, '/mentors');
  await guest.getByRole('searchbox', { name: 'Search' }).fill(company);
  await expect(guest.getByRole('article')).toHaveCount(1);
  await fits(guest);
  await guest.getByRole('button', { name: `Book a chat with ${alumName}` }).click();
  await guest.getByRole('group', { name: 'Time' }).getByRole('button').first().click();
  await guest.getByLabel('What do you want to talk about?').fill('How you chose your first job after college.');
  await guest.getByRole('button', { name: 'Book it' }).click();
  await guest.waitForURL('**/sessions?view=bookings');

  // It lands in both calendars, and the link made there reaches the student.
  await expect.poll(async () => (await entriesNaming(alumName)).length).toBe(1);
  await expect.poll(async () => (await entriesNaming(studentName)).length).toBe(1);
  await visit(guest, '/sessions?view=bookings');
  await expect(guest.getByRole('article', { name: alumName }).getByRole('link', { name: 'Join on meet.google.com' })).toBeVisible();

  // The mentor has had all they take, so a second student cannot ask.
  const late = await inStudentApp(browser, second);
  await visit(late, `/mentors`);
  await late.getByRole('searchbox', { name: 'Search' }).fill(company);
  await expect(mentorCard(late, alumName).getByText(/Full this month/)).toBeVisible();
  await expect(mentorCard(late, alumName).getByRole('button')).toHaveCount(0);
  const mentorId = String((await mongoose.connection.collection('users').findOne({ name: alumName }))!._id);
  const { times } = await (await late.request.get(`/api/mentors/${mentorId}`)).json();
  const refused = await late.request.post(`/api/mentors/${mentorId}`, { data: { ask: 'chat', startAt: times?.[0]?.at ?? new Date(Date.now() + 3 * 86_400_000).toISOString(), note: 'Asking anyway, past the page.' } });
  expect(refused.status()).toBeGreaterThanOrEqual(400);
  expect(refused.status()).toBeLessThan(500);

  // The alum hears about it, and what the student wants to know.
  await visit(host, '/help');
  await expect(host.getByText('You have had all 1 request you take in a month')).toBeVisible();
  await expect(host.getByText('How you chose your first job after college.')).toBeVisible();
  await host.getByRole('button', { name: /Notifications/ }).click();
  await expect(host.getByText(new RegExp(studentName)).first()).toBeVisible();
  await host.keyboard.press('Escape');

  // Time passes.
  await mongoose.connection.collection('interviewslots').updateOne(
    { mentor: new mongoose.Types.ObjectId(mentorId), origin: 'office_hours', status: 'booked' },
    { $set: { startAt: new Date(Date.now() - 45 * 60_000), endAt: new Date(Date.now() - 30 * 60_000) } }
  );
  await visit(guest, '/sessions?view=bookings');
  await review(guest, 'Told me to stop applying everywhere and pick two.');
  await visit(host, '/help');
  await review(host, 'Came with a real question. Should talk to two more people.');
  await expect(host.getByText('Told me to stop applying everywhere and pick two.')).toBeVisible();
  await visit(guest, '/sessions?view=bookings');
  await expect(guest.getByText('Came with a real question. Should talk to two more people.')).toBeVisible();
});

test('a programme: asked for, agreed, checked in on, and booked into', async ({ browser }) => {
  const { alum, alumName, second, company } = cast();
  const host = await inAlumniApp(browser, alum);
  const guest = await inStudentApp(browser, second);

  await visit(host, '/help/settings');
  await host.getByLabel('Most requests in a month').fill('5');
  await host.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(host.getByText('Students at your college can see you.')).toBeVisible();

  await visit(guest, '/mentors');
  await guest.getByRole('searchbox', { name: 'Search' }).fill(company);
  await guest.getByRole('button', { name: `Ask for a programme with ${alumName}` }).click();
  await guest.getByLabel(/Why them/).fill('You have done the job I want for ten years, and I have nobody else to ask about it.');
  await guest.getByLabel('First goal').fill('Finish two live projects');
  await guest.getByRole('button', { name: 'Send request' }).click();
  await expect(guest.getByRole('heading', { name: `${alumName}, your mentor` })).toBeVisible();

  await visit(host, '/help/programmes');
  await host.getByRole('link', { name: /Tanvi|Arjun/ }).click();
  await host.getByRole('button', { name: 'Say yes' }).click();
  await expect(host.getByRole('heading', { name: 'Meetings' })).toBeVisible();
  await fits(host);

  await visit(guest, new URL(guest.url()).pathname);
  await guest.getByRole('checkbox', { name: 'Finish two live projects' }).click();
  await expect(guest.getByRole('checkbox', { name: 'Finish two live projects' })).toBeChecked();
  await guest.getByLabel('How is it going?').fill('One project finished, and stuck on finding the second.');
  await guest.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(guest.getByText('One project finished, and stuck on finding the second.')).toBeVisible();
  await guest.getByRole('button', { name: 'Book a check-in' }).click();
  await guest.getByRole('group', { name: 'Time' }).getByRole('button').first().click();
  await guest.getByRole('dialog').getByRole('button', { name: /^Book/ }).click();
  await expect(guest.getByRole('article').filter({ hasText: 'Confirmed' })).toBeVisible();
  await fits(guest);

  await visit(host, new URL(host.url()).pathname);
  await host.getByLabel('Your answer').fill('Ask the marketing club. They always need hands.');
  await host.getByRole('button', { name: 'Answer', exact: true }).click();
  await expect(host.getByText('Ask the marketing club. They always need hands.')).toBeVisible();
});

test('a referral: posted, asked for with a CV, and followed to an offer', async ({ browser }) => {
  const { alum, student, studentName, company } = cast();
  const host = await inAlumniApp(browser, alum);
  const guest = await inStudentApp(browser, student);
  const title = `Analyst, ${test.info().project.name}`;

  await visit(host, '/help/referrals');
  await host.getByRole('button', { name: 'Post an opening' }).click();
  await host.getByLabel('Job title').fill(title);
  await host.getByLabel('Company', { exact: true }).fill(company);
  await host.getByLabel('Who would do well at it?').fill('Someone who asks why before asking how, and can write a clear page.');
  await host.getByRole('button', { name: 'Post it' }).click();
  await expect(host.getByRole('region', { name: `${title} at ${company}` })).toBeVisible();
  await fits(host);

  await visit(guest, '/referrals');
  await guest.getByRole('article', { name: `${title} at ${company}` }).getByRole('button', { name: 'Ask for a referral' }).click();
  const [chooser] = await Promise.all([guest.waitForEvent('filechooser'), guest.getByRole('button', { name: 'Upload a CV' }).click()]);
  await chooser.setFiles({ name: 'my cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 a short career') });
  // The one just uploaded is picked, over any version from the studio.
  await expect(guest.getByLabel('CV to send').locator('option:checked')).toHaveText('my cv.pdf');
  await guest.getByLabel('Why are you right for this?').fill('I ran the analytics for two live projects and wrote both of the final reports.');
  await guest.getByRole('button', { name: 'Send request' }).click();
  await guest.waitForURL('**/referrals?view=mine');
  await expect(guest.getByText('Waiting for an answer')).toBeVisible();
  await fits(guest);

  await visit(host, '/help/referrals');
  const request = host.getByRole('article', { name: studentName });
  const cv = await host.request.get((await request.getByRole('link', { name: 'my cv.pdf' }).getAttribute('href'))!);
  expect(await cv.text()).toBe('%PDF-1.4 a short career');
  const step = async (label: string, status: string) => {
    await request.getByRole('button', { name: label }).click();
    await host.getByRole('button', { name: 'Confirm' }).click();
    await expect(request.getByText(status, { exact: true })).toBeVisible();
  };
  await step('I will refer them', 'Will refer');
  await step('I have referred them', 'Referred');

  await visit(guest, '/referrals?view=mine');
  await guest.getByRole('button', { name: 'I got an offer' }).click();
  await guest.getByRole('button', { name: 'Confirm' }).click();
  await expect(guest.getByText('Offer', { exact: true })).toBeVisible();
  // It is over, so the CV is the student's alone again.
  expect((await host.request.get(cv.url())).status()).toBe(404);
});

test('a version from the CV studio goes with a request, and is gone when the answer is no', async ({ browser }) => {
  const { alum, student, studentName, company } = cast();
  const host = await inAlumniApp(browser, alum);
  const guest = await inStudentApp(browser, student);
  const title = `Planner, ${test.info().project.name}`;
  await visit(host, '/help/referrals');
  await host.getByRole('button', { name: 'Post an opening' }).click();
  await host.getByLabel('Job title').fill(title);
  await host.getByLabel('Company', { exact: true }).fill(company);
  await host.getByLabel('Who would do well at it?').fill('Someone who likes plans, and likes changing them even more.');
  await host.getByRole('button', { name: 'Post it' }).click();
  await expect(host.getByRole('region', { name: `${title} at ${company}` })).toBeVisible();

  await visit(guest, '/referrals');
  await guest.getByRole('article', { name: `${title} at ${company}` }).getByRole('button', { name: 'Ask for a referral' }).click();
  await guest.getByLabel('CV to send').selectOption({ label: 'General, from your CV studio' });
  await guest.getByLabel('Why are you right for this?').fill('I planned production for three plants and changed the plan every single week.');
  await guest.getByRole('button', { name: 'Send request' }).click();
  await guest.waitForURL('**/referrals?view=mine');

  await visit(host, '/help/referrals');
  const request = host.getByRole('region', { name: `${title} at ${company}` }).getByRole('article', { name: studentName });
  const cv = await host.request.get((await request.getByRole('link', { name: `${studentName} General.pdf` }).getAttribute('href'))!);
  expect((await cv.body()).subarray(0, 5).toString()).toBe('%PDF-');
  await request.getByRole('button', { name: 'Not this time' }).click();
  await host.getByRole('button', { name: 'Confirm' }).click();
  // The button says the same as the answer, so wait for it to go.
  await expect(request.getByRole('button', { name: 'Not this time' })).toHaveCount(0);
  await expect(request.getByText('Not this time', { exact: true })).toBeVisible();
  expect((await host.request.get(cv.url())).status()).toBe(404);
});
