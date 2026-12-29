import CollegeUnit from '@campus/core/models/CollegeUnit';
import LessonProgress from '@campus/core/models/LessonProgress';
import LessonStat from '@campus/core/models/LessonStat';
import { lessonName } from '@campus/core/lessons/college';
import { courseOf, itemsOf, keyOf } from '@campus/core/lessons/course';
import { choose, fill, judge, match, order, type Exercise } from '@campus/core/lessons/types';
import { insert } from '../bulk';
import { ago, Chance, DEMO, idOf } from './made-up';
import { NIKHIL, type Student } from './people';

/** What the demo's own placement office wrote: the sort of thing only a college knows about itself. */
const keyed = (exercises: readonly Exercise[]): Exercise[] => exercises.map((exercise, index) => ({ ...exercise, key: `q${index + 1}` }));
const SEASON = {
  _id: idOf('unit:season'), title: 'Placement season here', about: 'How it works at Demo University', portals: [], live: true,
  lessons: [
    {
      key: 'rules', title: 'The rules, in five minutes',
      exercises: keyed([
        choose('How many offers may you hold at once in our season?', ['One', 'Two', 'As many as you get', 'None until the last day'], 'Accept one and you are out of the running for the rest, so that someone else gets a turn.'),
        judge('You can skip a test you have signed up for, as long as you tell a friend.', false, 'Tell the placement office before six the evening before. Missing two without a word keeps you out for a fortnight.'),
        fill('Shortlists go up on the board outside the placement office by ___ the evening before.', ['eight', 'midnight', 'noon'], 'They are on your Today page at the same time.'),
        order('A company comes to campus. What happens, in order?', ['The talk', 'The test', 'The shortlist', 'The interviews', 'The offers'], 'Some skip the test. Nobody skips the talk, so be at it.'),
        match('Match the question to who can answer it.', [['Can I change my slot?', 'The placement office'], ['Is my CV any good?', 'A senior in your field'], ['What did they ask last year?', 'The question bank'], ['Is my letter genuine?', 'The company itself']]),
        choose('Your interview clashes with an exam. What do you do first?', ['Write to the placement office the day you find out', 'Skip the exam', 'Skip the interview', 'Hope that one of them moves'], 'They can move a slot with two days’ notice. They cannot do it from the corridor.'),
      ]),
    },
    {
      key: 'day', title: 'The day itself',
      exercises: keyed([
        choose('When should you be in the waiting hall?', ['Thirty minutes before your slot', 'At the time of your slot', 'Two hours before', 'When they call you'], 'Panels run early as often as they run late.'),
        judge('You may bring your phone into the interview room.', false, 'Leave it at the desk by the door. It is switched off and labelled.'),
        fill('Bring ___ printed copies of your CV.', ['three', 'no', 'ten'], 'One for each person on a usual panel, and one for you.'),
        match('Match the room to what happens there.', [['Seminar hall', 'Company talks'], ['Computer lab', 'Tests'], ['Placement block', 'Interviews'], ['Library, ground floor', 'Group practice']]),
        choose('The panel asks something you do not know. What is best?', ['Say so, then say how you would find out', 'Guess with confidence', 'Change the subject', 'Say nothing'], 'They ask until you run out. How you run out is the test.'),
      ]),
    },
  ],
};
const DRAFT = {
  _id: idOf('unit:clubs'), title: 'Finding your feet', about: 'For first years, before the first exam', portals: [], live: false,
  lessons: [{ key: 'who', title: 'Who to ask about what', exercises: keyed([judge('The mentor office is only for people who are failing.', false, 'It is for anyone with a question. Go early.'), choose('Where do you take a wrong mark?', ['Your subject coordinator, within a week', 'The principal', 'The class group', 'Nowhere'], 'After a week the lists are closed.')]) }],
};

/** How much of the class gets each question right the first time. The office's own are chosen, to show what it is for: two rules nobody has understood. */
const OWN_SHARES = [[0.83, 0.38, 0.9, 0.77, 0.86, 0.42], [0.74, 0.92, 0.88, 0.81, 0.66]];
const usual = (chance: Chance): number => (chance.yes(0.07) ? 0.44 + chance.next() * 0.14 : 0.6 + chance.next() * 0.36);

export async function addLearning(students: readonly Student[]): Promise<void> {
  const chance = new Chance(41);
  await insert(CollegeUnit, [SEASON, DRAFT].map((unit) => ({ ...unit, campus: DEMO, createdAt: ago(48), updatedAt: ago(12) })));

  const own = SEASON.lessons.map((lesson) => ({ id: lessonName(SEASON, lesson), exercises: lesson.exercises }));
  const stats = own.map((lesson, index) => ({ lesson: { ...lesson, title: '' }, people: 184 - index * 47, shares: OWN_SHARES[index] }));
  // Fewer the further along a path it is, in every field.
  const counted = new Set<string>();
  for (const portal of ['engineering', 'management', 'arts', 'medicine', 'law'] as const) {
    const class_ = students.filter((student) => student.portal === portal).length;
    courseOf(portal).flatMap(({ lessons }) => lessons).slice(0, 9).forEach((lesson, index) => {
      if (counted.has(lesson.id)) return;
      counted.add(lesson.id);
      stats.push({ shares: lesson.exercises.map(() => usual(chance)), lesson: { id: lesson.id, title: lesson.title, exercises: [...lesson.exercises] }, people: Math.round(class_ * Math.max(0.14, 0.86 - index * 0.09)) });
    });
  }
  await insert(LessonStat, stats.map(({ lesson, people, shares }) => ({
    campus: DEMO, lesson: lesson.id, people,
    right: Object.fromEntries(itemsOf(lesson).map((item, index) => [keyOf(item.ref), Math.round(people * shares[index])])),
  })));

  await addProgress(students.filter(({ keen }) => keen > 0.6), own.map(({ id }) => id));
}

/** Where people have got to on their own paths. Nikhil is part of the way through, with a couple of mistakes to put right. */
async function addProgress(students: readonly Student[], own: readonly string[]): Promise<void> {
  const chance = new Chance(43);
  const rows = students.flatMap(({ _id, email, portal, keen }) => {
    const isNikhil = email === NIKHIL.email;
    const [first, second] = courseOf(portal);
    const done = isNikhil ? [own[0], ...first.lessons.map(({ id }) => id), second.lessons[0].id] : [own[0], ...first.lessons.slice(0, chance.between(1, 3)).map(({ id }) => id)];
    return done.map((lesson, index) => {
      const refs = [...first.lessons, ...second.lessons].filter(({ id }) => id === lesson).flatMap(itemsOf).map(({ ref }) => ref);
      const missed = isNikhil && index >= done.length - 2 ? [refs[2]] : [];
      const when = ago(Math.max(1, 16 - index * 3));
      return { user: _id, lesson, stars: missed.length ? 2 : keen > 0.8 && chance.yes(0.6) ? 3 : 2, times: 1, missed, createdAt: when, updatedAt: when };
    });
  });
  await insert(LessonProgress, rows);
}
