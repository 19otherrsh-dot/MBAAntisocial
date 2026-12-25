import type { PracticeTopic } from '../topics';

const patient = (id: string, about: string, title: string, prompt: string, notes: string): PracticeTopic => ({ id: `cp-${id}`, kind: 'case_presentation', about, title, prompt, notes });

/**
 * Invented patients, for practising how to ask, present and reason. Textbook
 * pictures only, and no treatment or doses. A clinical teacher should read
 * these before students rely on them.
 */
export const CLINICAL: readonly PracticeTopic[] = [
  patient('breathless', 'General medicine', 'Breathless on the stairs',
    'A 58-year-old shopkeeper has become breathless on climbing one flight of stairs over the past three months. Take the history, then present.',
    `You are the patient. Say only what you are asked.
- It is worse lying flat: you sleep on three pillows and have woken twice at night gasping.
- Your ankles swell by evening. No cough to speak of, no fever, no chest pain now.
- You had "a heart attack" four years ago and stopped your tablets last year because you felt well.
- You smoked for twenty years and stopped after that. High blood pressure runs in the family.

As examiner, look for: orthopnoea and night-time breathlessness asked for by name, the stopped tablets, and heart failure offered first with reasons, against chest disease and anaemia.
Ask: which finding on examination would support you most? What would make you doubt it? What would you want to know first, and why?`),
  patient('tummy', 'Surgery', 'A pain that moved',
    'A 19-year-old student came in with a pain in the belly since last night. Take the history, then present.',
    `You are the patient. Say only what you are asked.
- It began around the navel and moved to the lower right side this morning. Moving and coughing make it worse.
- You do not want to eat, and you were sick once. You feel a little hot.
- Bowels normal yesterday. No trouble passing urine.
- If asked, and only if asked properly and in private: you are a woman, and your last period was two weeks ago and normal.

As examiner, look for: the pain that moved, loss of appetite, and a last menstrual period asked for with tact. Appendicitis first, and at least two others for this patient.
Ask: why does the pain move? What must never be missed in a young woman with this pain?`),
  patient('thirsty-child', 'Paediatrics', 'The child who is always thirsty',
    'A mother brings her 9-year-old, who has been drinking and passing a great deal of water for three weeks. Take the history from the mother, then present.',
    `You are the mother. Say only what you are asked.
- He gets up at night to drink, and has begun to wet the bed, which he had stopped years ago.
- His clothes are loose although he eats more than before.
- Since yesterday he is tired, his tummy hurts, and he was sick this morning.
- Nobody else in the family has anything like it.

As examiner, look for: weight loss despite eating, the bed-wetting, and noticing that yesterday changed how urgent this is.
Ask: why is he thirsty? Which part of the story worries you most, and what would you do first: ask more, or call for help?`),
  patient('cough', 'Community medicine', 'A cough for a month',
    'A 34-year-old construction worker has had a cough for a month. He lives in one room with five others. Take the history, then present.',
    `You are the patient. Say only what you are asked.
- The cough brings up phlegm, twice with a streak of blood. You sweat at night and have lost weight.
- A cousin who shared the room "had a long treatment for the chest" last year.
- You bought tablets from a shop for a week. They did not help.
- You are worried about losing wages if you are told to stay at home.

As examiner, look for: tuberculosis thought of early, the contact, the people in the room, and the wages taken seriously.
Ask: who else needs to be seen? What would stop him finishing treatment, and what could be done about it?`),
  patient('headache', 'General medicine', 'Another headache',
    'A 26-year-old teacher has had headaches for two years, and one more today. Take the history, then present.',
    `You are the patient. Say only what you are asked.
- One side, throbbing, for half a day, two or three times a month. Light hurts, and you feel sick.
- Before some of them you see zigzag lines for a quarter of an hour.
- Today’s is the same as the others. No fever, no stiff neck, no weakness, no injury.
- You take painkillers from the shop most days now "to be safe".

As examiner, look for: the warning signs asked about one by one, and the daily painkillers.
Ask: which answers would have made you act at once? What might the daily painkillers be doing?`),
  patient('sad', 'Psychiatry', 'Not himself',
    'A 21-year-old engineering student is brought by a friend, who says he "is not himself". Take the history from him, then present.',
    `You are the patient. Speak slowly. Say only what you are asked.
- For two months nothing has been enjoyable. You wake at four and cannot sleep again. You have stopped going to class.
- You eat little. You feel you have let your family down over your marks.
- If asked directly, and kindly: yes, you have thought that it would be easier not to be here. You have made no plan. You have not told anyone.
- If you are not asked directly, do not mention it.

As examiner, look for: asking about self-harm plainly and without hurry, thanking him for saying it, and not leaving him alone with it.
Ask: does asking about suicide put the idea in someone’s head? (It does not.) Who do you tell, and when?

If this case is close to home for anyone in the group, stop and choose another. Tele-MANAS, on 14416, is free and open day and night.`),
];
