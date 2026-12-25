import type { PracticeKind } from './kinds';
import { CLINICAL } from './library/clinical';
import { DEBATES } from './library/debates';
import { MOOTS } from './library/moots';
import { WHITEBOARD } from './library/whiteboard';

/**
 * Things to practise on. Written for this app: the companies are invented and
 * the figures are made up to work out neatly, so nobody should quote them.
 * `notes` are for whoever runs a case, and for everyone once it is over.
 */
export interface PracticeTopic {
  id: string;
  kind: PracticeKind;
  title: string;
  about: string;
  prompt?: string;
  notes?: string;
}

const gd = (id: string, about: string, title: string): PracticeTopic => ({ id, kind: 'gd', about, title });

const DISCUSSIONS: readonly PracticeTopic[] = [
  gd('gd-remote', 'Work', 'Offices should be optional for anyone whose work fits on a laptop'),
  gd('gd-four-day', 'Work', 'A four-day week would make Indian companies more productive'),
  gd('gd-ai-hiring', 'Technology', 'AI should not be allowed to reject a job applicant'),
  gd('gd-ai-juniors', 'Technology', 'AI will take the work juniors learn from'),
  gd('gd-quick-commerce', 'Business', 'Ten-minute delivery is a good business and a bad idea'),
  gd('gd-kirana', 'Business', 'The neighbourhood shop will outlive the app that wants to replace it'),
  gd('gd-discounts', 'Business', 'A start-up that needs discounts to sell does not have a product'),
  gd('gd-family-firms', 'Business', 'Family-run firms take better decisions than professional managers'),
  gd('gd-brand-activism', 'Business', 'Brands should stay out of politics'),
  gd('gd-ev', 'Economy', 'India should fix its buses before it subsidises electric cars'),
  gd('gd-manufacturing', 'Economy', 'India can grow on services without becoming a factory for the world'),
  gd('gd-cash', 'Economy', 'A cashless country is a fairer one'),
  gd('gd-farm', 'Economy', 'Free electricity for farmers costs more than it saves'),
  gd('gd-cities', 'Society', 'Build new cities instead of repairing the old ones'),
  gd('gd-social-media', 'Society', 'Nobody under sixteen should be on social media'),
  gd('gd-exams', 'Education', 'One exam should not decide who gets into a good college'),
  gd('gd-engineers', 'Education', 'Colleges should admit fewer students and teach them better'),
  gd('gd-attendance', 'Education', 'Attendance should not be compulsory in college'),
  gd('gd-placements', 'Education', 'Colleges should stop publishing average salaries'),
  gd('gd-red', 'Abstract', 'Red'),
  gd('gd-half-full', 'Abstract', 'The map is not the territory'),
  gd('gd-slow', 'Abstract', 'Slow is smooth, and smooth is fast'),
  gd('gd-zero', 'Abstract', 'Zero'),
  gd('gd-bridge', 'Abstract', 'A bridge has to be burnt before it is missed'),
];

const CASES: readonly PracticeTopic[] = [
  {
    id: 'case-chai', kind: 'case', about: 'Profit falling', title: 'Kettle & Co: more cups, less profit',
    prompt: 'Kettle & Co runs 60 tea cafés in Pune and Mumbai. It sold 10% more cups this year than last, yet its profit fell. The founder wants to know why, and what to do.',
    notes: `What to give, if they ask:
- Last year: 100 lakh cups at ₹40. Ingredients ₹12 a cup. Rent and staff ₹18 crore. Profit = 100 lakh × (40 − 12) − 18 crore = ₹10 crore.
- This year: 110 lakh cups. Average price ₹36, because a third of cups now go through delivery apps at a discount. Ingredients ₹13. Rent and staff ₹18.5 crore.
- Profit this year = 110 lakh × (36 − 13) − 18.5 crore = ₹6.8 crore. Down ₹3.2 crore.

What a good answer does:
- Splits profit into price, volume, cost per cup and fixed cost before asking for anything.
- Finds that price per cup is what moved: 110 lakh × ₹4 = ₹4.4 crore, more than the extra cups brought in.
- Asks whether app orders are new customers or the same people paying less.
- Recommends something testable, such as a separate app menu with larger packs, or a minimum order, and says what would change their mind.`,
  },
  {
    id: 'case-scooter', kind: 'case', about: 'Market size', title: 'How many electric scooters will Indore buy?',
    prompt: 'A scooter maker is choosing its next city. How many electric scooters could Indore buy next year? Take the population as 30 lakh.',
    notes: `There is no right number. Look for a sound route and a sense check. One way:
- 30 lakh people ÷ 4.5 a household ≈ 6.7 lakh households.
- Say 70% own a two-wheeler, at 1.3 each ≈ 6 lakh on the road.
- Replaced about every 8 years ≈ 75,000 a year, plus growth of about 5% (30,000) ≈ 1 lakh sold a year.
- Scooters are perhaps half: 50,000. If 15% are electric: about 7,500.

What a good answer does:
- Says the route before any arithmetic, and rounds.
- Separates new buyers from replacements.
- Checks it another way, for example by dealers and sales per dealer.
- Says which guess matters most (the electric share) and how to find out.`,
  },
  {
    id: 'case-hospital', kind: 'case', about: 'Operations', title: 'Two hours to see a doctor',
    prompt: 'Patients at a 200-bed hospital in Coimbatore wait two hours in the out-patient department. The chief executive has been told to hire more doctors. Should she?',
    notes: `What to give, if they ask:
- 480 patients come a day. 60% arrive between 9 and 11.
- 12 doctors, 8 hours a day, 10 minutes a patient: room for 576 a day.
- 40% of patients are repeat visits only to show a test report, 4 minutes each.
- Registration has 2 counters at 3 minutes a patient: 40 an hour, while about 144 an hour arrive in the morning.

What a good answer does:
- Draws the patient’s journey before blaming one step.
- Sees that there are enough doctors over the day, and that the queue is at registration, in the morning.
- Works out the first two hours: 288 arrive, 80 are registered, 208 are left waiting.
- Recommends booking by phone, separate report collection and more counters from 9 to 11, all cheaper than doctors.`,
  },
  {
    id: 'case-snacks', kind: 'case', about: 'New market', title: 'Should Navdana enter the South?',
    prompt: 'Navdana sells savoury snacks in Gujarat and Rajasthan: ₹300 crore a year and growing slowly. Its board wants to enter Tamil Nadu and Karnataka. Should it?',
    notes: `What to give, if they ask:
- Packaged savoury snacks in the two states: ₹4,000 crore, growing 12% a year. Two local brands hold 45% between them.
- Navdana’s margin at home: 14%. Freight to the South would take 5 points of it.
- A plant near Hosur costs ₹60 crore and breaks even at about ₹150 crore of sales a year.
- In a small test, buyers liked two of its nine products.

What a good answer does:
- Asks why: growth, or something wrong at home?
- Looks at the market, the rivals, the customer, and whether Navdana can do it.
- Sees that ₹150 crore is about 4% of the market: possible, not quick.
- Recommends a staged entry: the two products that tested well, from a contract maker, with a sales figure at which to build the plant.`,
  },
  {
    id: 'case-pricing', kind: 'case', about: 'Pricing', title: 'What should the study app charge?',
    prompt: 'Lexio is an app that helps children read in Hindi and Tamil. It is free, with 5 lakh children using it each month. It must start charging within a year. How, and how much?',
    notes: `What to give, if they ask:
- Costs: ₹9 crore a year, almost all of it fixed.
- 70% of families earn under ₹40,000 a month. Tuition for one child costs them about ₹800 a month.
- In a survey, 8% said they would pay ₹99 a month, and 3% said ₹199.
- Forty private schools have asked for a version with reports for teachers.

What a good answer does:
- Asks who pays: parent, school, or someone who cares about reading, such as a foundation.
- Checks the survey: 8% × 5 lakh × ₹99 × 12 ≈ ₹4.8 crore; 3% × 5 lakh × ₹199 × 12 ≈ ₹3.6 crore. Neither covers the cost, and people say yes more easily than they pay.
- Works out schools: ₹300 a child a year × 1.5 lakh children = ₹4.5 crore.
- Combines them, keeps the core free, and suggests a test in two cities first.`,
  },
  {
    id: 'case-merger', kind: 'case', about: 'Buying a company', title: 'Two bookshops, one owner?',
    prompt: 'Page Turner has 40 bookshops in malls. Inkwell has 25 on high streets and is for sale at ₹50 crore. Should Page Turner buy it?',
    notes: `What to give, if they ask:
- Inkwell sells ₹80 crore a year and makes ₹4 crore. Its leases have six years left at old rents, about ₹3 crore a year below today’s.
- Together they would buy ₹150 crore of books a year and could get 2% better terms: ₹3 crore.
- Head office savings: ₹2 crore a year. One-off cost of joining them: ₹6 crore.
- Inkwell’s regulars value its events and staff picks.

What a good answer does:
- Values it alone, then together: ₹4 crore alone is a price of 12.5 times profit. With savings it is 4 + 3 + 2 = ₹9 crore, or about 6 times with joining costs.
- Notices that the cheap rents end, and that they are already in Inkwell’s profit.
- Asks what would make customers leave.
- Gives a yes or no with a top price, and what to check first.`,
  },
];

export const PRACTICE_TOPICS: readonly PracticeTopic[] = [...DISCUSSIONS, ...CASES, ...WHITEBOARD, ...CLINICAL, ...MOOTS, ...DEBATES];
export const TOPIC_BY_ID = new Map(PRACTICE_TOPICS.map((topic) => [topic.id, topic]));
export const topicsFor = (kind: PracticeKind) => PRACTICE_TOPICS.filter((topic) => topic.kind === kind);
