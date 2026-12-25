import type { PracticeTopic } from '../topics';

const dispute = (id: string, about: string, title: string, prompt: string, notes: string): PracticeTopic => ({ id: `moot-${id}`, kind: 'moot', about, title, prompt, notes });

/**
 * Short invented disputes. No real parties and no citations: finding the law is
 * the students' work. A law teacher should read these before students rely on them.
 */
export const MOOTS: readonly PracticeTopic[] = [
  dispute('hostel-phone', 'Constitutional law', 'The college that read the messages',
    'A public college finds that an exam paper was shared on a hostel’s message group. It orders every resident to unlock their phone for staff to look through, or leave the hostel. Asha refuses and is told to leave. She goes to the High Court. One side is for Asha, the other for the college.',
    `Issues to draw out:
- Is there an expectation of privacy in the phone, and does living in a hostel lessen it?
- Was the order authorised by any rule, for a proper aim, and no wider than it had to be? Everyone’s phone, or only some?
- Was "unlock it or leave" a free choice? Was she heard before she was told to go?

From the bench:
- To Asha: the exam was compromised. What should the college have done instead?
- To the college: under what rule? Would you say the same of letters in a drawer?
Mark down anyone who invents a citation. "I am not aware of a direct authority" is a good answer.`),
  dispute('app-worker', 'Labour law', 'Partner, or employee?',
    'Swift Tiffin calls its delivery riders "partners". Riders choose when to log in, but the app sets the pay, tracks them by the minute, and blocks anyone who refuses three orders in a row. Imran breaks his leg on a delivery and asks for what an employee would get. One side is for Imran, the other for the company.',
    `Issues to draw out:
- What makes someone an employee: the name in the contract, or how the work is really controlled?
- What points each way: free hours and other apps on one side; fixed pay, tracking and penalties on the other.
- If he is neither quite, what follows, and who decides that, a court or Parliament?

From the bench:
- To Imran: he could log off whenever he liked. What employee can?
- To the company: if he is in business for himself, what price can he set?`),
  dispute('biryani', 'Intellectual property', 'Two shops called Noor',
    'Noor Biryani has traded in one town since 1974 and never registered its name. In 2022 a company registers "Noor Kitchens" for restaurants and opens across the state, then asks the old shop to stop using the name. One side is for the old shop, the other for the company.',
    `Issues to draw out:
- Does earlier use protect an unregistered name against someone who registered later?
- Would customers be confused? "Noor" is a common word: how much can anyone own?
- Did the company know? Does the old shop’s protection reach beyond its own town?

From the bench:
- To the old shop: what is your evidence of reputation outside one street?
- To the company: did you look before you registered?`),
  dispute('seat', 'Contract', 'The seat that was paid for twice',
    'A coaching centre takes ₹90,000 for a year’s course. The form says fees are "not refundable for any reason". After two weeks the only physics teacher leaves, and is not replaced for three months. Meera leaves and asks for her money. One side is for Meera, the other for the centre.',
    `Issues to draw out:
- Was having a physics teacher a term of the bargain, and did losing one go to its root?
- Can "for any reason" cover the centre’s own failure? Was the clause brought to her notice, and is it fair to a consumer?
- What has she lost, and must she give credit for two weeks of teaching?

From the bench:
- To Meera: she signed. Why should we rescue her?
- To the centre: if every teacher had left, would you still keep the fee?`),
  dispute('cctv', 'Criminal law', 'What the camera saw',
    'A shop is robbed at night. The police arrest Vikram on the strength of a blurred video from a camera across the road. Its clock was eleven minutes wrong, and the file was copied to a pen drive by the shop owner’s son. One side argues for the prosecution, the other for Vikram.',
    `Issues to draw out:
- What has to be shown before a copy of a recording can be used, and who can vouch for it?
- What does the wrong clock do: keep the evidence out, or only weaken it?
- Is a likeness on a blurred video enough by itself?

From the bench:
- To the prosecution: who has been in charge of this file since that night?
- To the defence: are you saying it is false, or only that it is not proved? Which do you need?`),
];
