/**
 * Compares a CV with a job description. Pure: it runs on our server, costs
 * nothing and sends nothing anywhere.
 *
 * It finds the words the advert leans on and says which the CV has. That is
 * what a recruiter skimming for a keyword does, and what screening software
 * does. It cannot tell whether someone is any good at the job, and says so.
 */

/** Skills, each with the ways people write it. The first is how it is shown. */
const SKILLS: readonly (readonly string[])[] = [
  ['Excel', 'ms excel', 'spreadsheets', 'spreadsheet'], ['SQL', 'mysql', 'postgresql'], ['Python'], ['R programming'], ['Tableau'], ['Power BI', 'powerbi'], ['SAS'], ['SPSS'],
  ['PowerPoint', 'ms powerpoint', 'presentations'], ['Machine learning', 'ml models'], ['Data analysis', 'data analytics', 'analytics'], ['Statistics', 'statistical'], ['A/B testing', 'ab testing', 'experimentation'],
  ['Financial modelling', 'financial modeling', 'financial models', 'financial model'], ['Valuation', 'dcf', 'discounted cash flow'], ['Due diligence'], ['Budgeting', 'budgets', 'budget'], ['Forecasting', 'forecasts', 'forecast'],
  ['P&L', 'profit and loss', 'p & l'], ['Accounting'], ['Credit analysis', 'credit risk'], ['Risk management'], ['Equity research'], ['M&A', 'mergers and acquisitions'], ['Investment banking'], ['Treasury'], ['Audit', 'auditing'],
  ['Market research', 'consumer research'], ['Consumer insights', 'customer insights'], ['Brand management', 'branding', 'brand'], ['Digital marketing', 'performance marketing'], ['SEO', 'search engine optimisation', 'search engine optimization'],
  ['Go-to-market', 'go to market', 'gtm'], ['Pricing'], ['Sales'], ['Business development'], ['Key account management', 'account management'], ['CRM', 'salesforce'], ['Category management'], ['Channel management', 'distribution', 'distributors'], ['Trade marketing'],
  ['Product management', 'product manager'], ['Product strategy', 'product roadmap', 'roadmap'], ['User research', 'user interviews', 'usability testing'], ['Wireframing', 'wireframes', 'figma'], ['Agile', 'scrum', 'sprints'], ['Jira'], ['APIs', 'api'],
  ['Supply chain', 'supply chain management'], ['Logistics'], ['Procurement', 'sourcing', 'vendor management'], ['Inventory', 'inventory management'], ['Six Sigma', 'lean six sigma', 'lean'], ['Process improvement', 'process excellence'], ['Operations', 'operations management'], ['SAP', 'erp'],
  ['Project management', 'programme management', 'program management'], ['Stakeholder management', 'stakeholder engagement', 'stakeholders'], ['Cross-functional work', 'cross functional', 'cross-functional'], ['Client management', 'client facing', 'client-facing', 'clients'],
  ['Problem solving', 'problem-solving', 'structured thinking'], ['Strategy', 'strategic'], ['Consulting'], ['Leadership', 'team management', 'managed a team', 'people management'], ['Negotiation', 'negotiating', 'negotiated'], ['Communication', 'written and verbal'],
  ['Recruitment', 'talent acquisition', 'campus hiring'], ['Performance management'], ['Compensation', 'compensation and benefits'], ['HR analytics', 'people analytics'], ['Organisation development', 'organizational development', 'organisational development'], ['Industrial relations', 'labour law', 'labour laws'],
  ['E-commerce', 'ecommerce'], ['Fintech'], ['FMCG', 'cpg'], ['Sustainability', 'esg'], ['Generative AI', 'genai', 'llm', 'llms'],
];

const ORDINARY = new Set((
  'about above across come comes after again against also among and any are around available based been before being below best both bring business but came can candidate candidates career company companies could culture day days degree description does done each eligible employer end ensure equal etc ever every excellent exciting experience experienced fast few find first following for from full fresher freshers further generally get give good great group growing growth have having help here high highly hiring how ideal including india indian individual individuals industry into its itself job join just keep key know lead leading learn level like location looking made make makes making management manager many may mba member members minimum month months more most much must need needs new not now offer office one only open opportunities opportunity opportunities other our out over own part passion people per person play please plus position post preferred process provide qualification qualifications related relevant required requirement requirements responsibilities responsibility responsible role roles salary same seeking self should skill skills some strong such support take team teams than that the their them then there these they thing things this those through time together top towards train training type under understand understanding until upon use used using various very want well were what when where which while who will with within without work working world would year years you your yourself '
  + 'ability able apply applicant applicants assist demonstrate demonstrated deliver develop drive environment execute knowledge manage proven report reports solutions success tasks'
).split(/\s+/));

const tidy = (text: string) => ` ${text.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9&+/.#-]+/g, ' ').replace(/[./-]+(?=\s|$)/g, '').replace(/\s+/g, ' ')} `;
/** Close enough for matching: campaigns and campaign, marketing and market do not need a dictionary. */
export const stem = (word: string) => word.replace(/(ies)$/, 'y').replace(/(sses)$/, 'ss').replace(/([^s])s$/, '$1').replace(/(ing|ed|er)$/, (ending) => (word.length - ending.length >= 4 ? '' : ending)).replace(/([^aeiou])\1$/, '$1').replace(/e$/, '');

const mentions = (text: string, ways: readonly string[]) => ways.some((way) => text.includes(tidy(way)));

export interface MatchTerm {
  term: string;
  /** Skills people search for by name, against words this advert happens to repeat. */
  kind: 'skill' | 'word';
  found: boolean;
}
export interface JobMatch {
  terms: MatchTerm[];
  found: number;
  /** What the advert says about years of experience, in its own words. */
  years: string | null;
}

const MAX_WORDS = 10;
export const MIN_ADVERT = 120;

export function matchJob(advert: string, cv: string): JobMatch {
  const [wanted, own] = [tidy(advert), tidy(cv)];
  const skills = SKILLS.filter((ways) => mentions(wanted, ways));
  const covered = new Set(skills.flatMap((ways) => ways.flatMap((way) => tidy(way).trim().split(' ')).map(stem)));

  const counts = new Map<string, { word: string; times: number }>();
  for (const word of wanted.trim().split(' ')) {
    if (word.length < 4 || /\d/.test(word) || ORDINARY.has(word) || ORDINARY.has(stem(word))) continue;
    const key = stem(word);
    if (covered.has(key) || ORDINARY.has(key)) continue;
    const seen = counts.get(key);
    if (seen) seen.times += 1; else counts.set(key, { word, times: 1 });
  }
  const ownStems = new Set(own.trim().split(' ').map(stem));
  const words = [...counts].filter(([, { times }]) => times >= 2).sort((a, b) => b[1].times - a[1].times).slice(0, MAX_WORDS);

  const terms: MatchTerm[] = [
    ...skills.map((ways) => ({ term: ways[0], kind: 'skill' as const, found: mentions(own, ways) })),
    ...words.map(([key, { word }]) => ({ term: word, kind: 'word' as const, found: ownStems.has(key) })),
  ];
  const years = /\b(\d{1,2}\s*(?:\+|-|–|to)?\s*\d{0,2}\s*\+?\s*years?)\b/i.exec(advert)?.[1].replace(/\s+/g, ' ').trim() ?? null;
  return { terms, found: terms.filter((term) => term.found).length, years };
}
