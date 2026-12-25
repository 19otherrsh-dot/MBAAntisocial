import type { RoleTrack } from '../constants';
import { FIELD_DECKS } from './starters-fields';

/** Decks to begin with, written for this app. Adding one makes a copy, which is then the student's to change. */
export interface StarterDeck {
  id: string;
  title: string;
  about: string;
  track: RoleTrack;
  cards: ReadonlyArray<readonly [front: string, back: string]>;
}

const MANAGEMENT_DECKS: readonly StarterDeck[] = [
  {
    id: 'finance-basics', title: 'Finance: what every panel asks', about: 'Statements, ratios and valuation', track: 'finance',
    cards: [
      ['How do the three financial statements connect?', 'Net profit starts the cash flow statement and adds to retained earnings on the balance sheet. The cash flow statement ends with the closing cash that sits on the balance sheet.'],
      ['Depreciation goes up by ₹10, and the tax rate is 30%. What happens to each statement?', 'Profit before tax falls ₹10 and net profit falls ₹7. Cash rises ₹3, because depreciation is not a payment but it saves tax. Fixed assets fall ₹10, cash rises ₹3, retained earnings fall ₹7.'],
      ['What is EBITDA, and what does it leave out?', 'Profit before interest, tax, depreciation and amortisation. It leaves out what it costs to replace assets, changes in working capital, interest and tax, so it is not cash flow.'],
      ['Break return on equity into three (DuPont).', 'Net margin (profit ÷ sales) × asset turnover (sales ÷ assets) × leverage (assets ÷ equity).'],
      ['What is working capital, and why does growth use it up?', 'Current assets less current liabilities. More sales usually mean more stock and more money owed by customers before they pay, so cash goes out first.'],
      ['What is WACC?', 'The average return that lenders and shareholders want, weighted by how much each has put in, with the cost of debt taken after tax.'],
      ['The steps of a DCF?', 'Forecast free cash flow, choose a discount rate, value the years after the forecast (terminal value), discount it all to today, then subtract net debt to get equity value.'],
      ['Why can a profitable company run out of cash?', 'Profit counts sales when they are made, not when they are paid for. Slow customers, growing stock, buying assets and repaying loans all use cash without lowering profit in the same way.'],
      ['NPV against IRR: which do you trust, and when do they disagree?', 'NPV: it says how much value is added. They can disagree when projects differ in size or timing, or when cash flows change sign more than once, which can give more than one IRR.'],
      ['Enterprise value against equity value?', 'Enterprise value is the whole business, whoever funded it. Equity value is the shareholders’ part: enterprise value less net debt.'],
      ['What does a high price-to-earnings ratio tell you?', 'That buyers expect growth or see little risk, or that earnings are low just now, or that it is overpriced. Compare it with similar companies.'],
      ['If interest rates rise, what happens to bond prices, and why?', 'They fall. New bonds pay more, so an old one with a lower coupon is worth less until its price makes up the difference.'],
    ],
  },
  {
    id: 'consulting-toolkit', title: 'Consulting: the toolkit', about: 'Structures, and when each one helps', track: 'consulting',
    cards: [
      ['Profits are down. What is your first split?', 'Revenue against cost. Revenue into price and volume, by product or customer. Cost into fixed and variable. Then ask which moved, since when, and whether rivals saw it too.'],
      ['What does MECE mean?', 'Mutually exclusive, collectively exhaustive: the parts do not overlap, and together they cover everything.'],
      ['Break-even volume?', 'Fixed costs ÷ (price − variable cost per unit). The bottom is the contribution each unit makes.'],
      ['Porter’s five forces?', 'Rivalry among competitors, new entrants, substitutes, the power of buyers, and the power of suppliers. They explain how profitable an industry can be.'],
      ['The four things to check before entering a market?', 'Is the market attractive? Can we win in it? Is it worth it, after costs and risk? How would we go in: build, buy or partner?'],
      ['Top-down against bottom-up market sizing?', 'Top-down starts with everyone and narrows by share. Bottom-up starts with one shop, customer or machine and multiplies. Do one, then check it with the other.'],
      ['Ansoff’s four ways to grow?', 'Sell more of what you have to the customers you have, take it to new markets, make new products for current customers, or do both at once. Risk rises in that order.'],
      ['How do you open a case?', 'Repeat the question, ask what success looks like and anything unclear, take a minute, then walk through your structure and say where you would start and why.'],
      ['How do you close a case?', 'The recommendation in one sentence, two or three reasons with numbers, the main risk, and the next step.'],
      ['What is the 80/20 idea, and how do you use it in a case?', 'A few causes usually explain most of the result. Find the biggest piece first and say you are leaving the small ones for later.'],
      ['The three Cs?', 'Customers, competitors, and the company. A quick check that a strategy answers what people want, what others offer, and what we do well.'],
      ['Rule of 72?', '72 ÷ the yearly growth rate in percent ≈ the years to double. At 8%, about 9 years.'],
    ],
  },
  {
    id: 'marketing-core', title: 'Marketing: core ideas', about: 'Customers, brands and the numbers behind them', track: 'marketing',
    cards: [
      ['STP?', 'Segmentation, targeting, positioning: split the market into groups, choose which to serve, and decide what to stand for in their minds.'],
      ['The four Ps?', 'Product, price, place and promotion. For services, people, process and physical evidence are often added.'],
      ['What makes a good segment?', 'It can be measured, is big enough to matter, can be reached, and behaves differently from the others.'],
      ['Write a positioning statement.', 'For [who], [brand] is the [category] that [does what for them], because [reason to believe it].'],
      ['Customer lifetime value, simply?', 'Margin a customer brings each year × how many years they stay. Compare it with what it costs to win them. Discount it if the years are many.'],
      ['Customer acquisition cost?', 'Everything spent on sales and marketing in a period ÷ new customers won in it.'],
      ['Penetration pricing against skimming?', 'Penetration starts low to win share quickly. Skimming starts high for those who want it most, then comes down.'],
      ['Brand awareness: recall against recognition?', 'Recall: they name you when asked about the category. Recognition: they know you when they see you. Recall matters more when nothing is on a shelf in front of them.'],
      ['Numeric against weighted distribution?', 'Numeric: the share of shops that stock you. Weighted: the share of the category’s sales that those shops make.'],
      ['Price elasticity of −2 means?', 'A 1% rise in price lowers the quantity sold by about 2%, so revenue falls.'],
      ['The stages of a purchase funnel?', 'Awareness, consideration, purchase, loyalty. Find the stage that loses the most people before deciding what to spend on.'],
      ['How do you judge a campaign?', 'Against the goal it was given: compare with a group or a place that did not see it, and count extra profit, not clicks.'],
    ],
  },
  {
    id: 'analytics-core', title: 'Analytics: what the numbers mean', about: 'Statistics and SQL, in plain words', track: 'analytics',
    cards: [
      ['Mean or median: when do you use which?', 'Median when a few extreme values would pull the mean, as with incomes or delivery times. Mean when totals matter.'],
      ['What does a p-value of 0.03 mean?', 'If there were really no effect, a result at least this extreme would turn up 3% of the time. It is not the chance that there is no effect.'],
      ['Type I and type II errors?', 'Type I: seeing an effect that is not there (false alarm). Type II: missing one that is.'],
      ['Correlation is not causation. Give three other explanations.', 'Something else causes both, the cause runs the other way, or it is chance or how the sample was picked.'],
      ['Precision against recall?', 'Precision: of those flagged, how many were right. Recall: of those that should be flagged, how many were found.'],
      ['What is overfitting, and how do you spot it?', 'Learning the noise in the training data. It does very well there and poorly on data it has not seen.'],
      ['R-squared of 0.6 means?', 'The model accounts for 60% of the variation in the outcome, in this data. It does not say the model is right, or that it will predict well elsewhere.'],
      ['INNER JOIN against LEFT JOIN?', 'INNER keeps only rows that match in both tables. LEFT keeps every row from the first, with blanks where the second has no match.'],
      ['WHERE against HAVING?', 'WHERE filters rows before they are grouped. HAVING filters the groups afterwards.'],
      ['How do you set up an A/B test?', 'One change, one main measure chosen in advance, people split at random, a sample size worked out first, and a fixed time to stop.'],
      ['What is a confidence interval?', 'A range made by a method that would catch the true value in, say, 95 of 100 repeats of the study.'],
      ['Simpson’s paradox?', 'A trend that shows in every group can vanish or reverse when the groups are added together, because the groups differ in size or mix.'],
    ],
  },
];
export const STARTER_DECKS: readonly StarterDeck[] = [...MANAGEMENT_DECKS, ...FIELD_DECKS];
export const STARTER_BY_ID = new Map(STARTER_DECKS.map((deck) => [deck.id, deck]));
