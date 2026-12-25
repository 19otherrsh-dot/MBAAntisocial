import type { PracticeTopic } from '../topics';

const problem = (id: string, about: string, title: string, prompt: string, notes: string): PracticeTopic => ({ id: `wb-${id}`, kind: 'whiteboard', about, title, prompt, notes });

/** Problems to think through aloud. Any language, or none. */
export const WHITEBOARD: readonly PracticeTopic[] = [
  problem('first-repeat', 'Code', 'The first visitor to come back',
    'A museum keeps a list of ticket numbers in the order people walk in. Some people leave and come back with the same ticket. Find the first ticket number that appears a second time.',
    `Answers, if they ask: the list can be long, numbers are not in order, and there may be no repeat.

A good path:
- Says the simple way first: compare each with all those before it. Works, and takes time that grows with the square of the list.
- Improves it with a set of tickets seen so far: one pass, extra memory.
- Notices the trap: "first to come back" is the earliest second appearance, not the smallest number, and not the ticket whose first visit was earliest.
Push with: what if the list does not fit in memory? What if only the last hour matters?`),
  problem('brackets', 'Code', 'Is every bracket closed?',
    'A text holds (), [] and {}. Say whether every bracket is closed by the right kind, in the right order.',
    `Answers, if they ask: other characters can be ignored. An empty text is fine.

A good path:
- Tries counting first and finds that ([)] breaks it.
- Reaches for a stack: push what opens, and what closes must match the top.
- Tests three failures: closes too early, wrong kind, and something left open at the end.
Push with: how would you tell the user where the mistake is?`),
  problem('meeting-rooms', 'Code', 'How many rooms?',
    'You are given the start and end times of the day’s classes. How many rooms does the college need so that no two classes share one at the same time?',
    `Answers, if they ask: a room is free the moment a class ends. Times are not sorted.

A good path:
- Draws three overlapping classes and counts by hand.
- Sees that the answer is the most classes running at once.
- Sorts starts and ends apart and walks through them, adding one at a start and taking one away at an end. Or keeps a heap of end times.
- Handles a class ending exactly when another begins.
Push with: which room does each class get?`),
  problem('shortest-way', 'Code', 'Out of the hostel in the fewest corridors',
    'A hostel’s rooms are joined by corridors. From your room, find a way to the gate that uses the fewest corridors.',
    `Answers, if they ask: corridors go both ways and there may be loops. Some rooms may not reach the gate.

A good path:
- Turns it into a graph, and says why.
- Uses breadth-first search and explains why it finds the fewest, and why depth-first may not.
- Marks rooms as visited, and keeps where each was reached from, to rebuild the way.
Push with: corridors now have lengths. What changes?`),
  problem('short-links', 'Design', 'Design a service that shortens links',
    'People paste a long web address and get a short one. Opening the short one takes them to the long one. Design it.',
    `Give, if they ask: a hundred new links a second, ten thousand opened. Links never expire. Nobody needs an account.

A good path:
- Asks about reads against writes before drawing anything.
- Chooses how to make the short code (a counter in base 62, or random and check), and says what each costs.
- Stores code to address, and puts a cache in front, because reads win a hundred to one.
- Says what happens when one machine fails, and how someone might abuse it.
Push with: the counter lives in one place. What if that place goes down?`),
  problem('tank', 'Core', 'Filling the overhead tank',
    'A building’s tank must refill from the ground in 40 minutes each morning. How would you choose the pump?',
    `Give, if they ask: the tank holds 24,000 litres and is 20 m above the sump. Losses in the pipe come to about 5 m. The pump is 60% efficient. Take g as 10.

- Flow: 24 m³ in 2,400 s = 0.01 m³/s.
- Total head: 20 + 5 = 25 m.
- Useful power: 1000 × 10 × 0.01 × 25 = 2,500 W. At 60%, about 4.2 kW at the shaft, so choose the next standard size above.

Look for: units at every step, losses counted, a margin, and a question about what happens when the power fails.`),
  problem('beam', 'Core', 'A shelf that sags',
    'A steel shelf held at both ends bends too much in the middle under its load. You cannot change the load. What are your choices, and which would you try first?',
    `No numbers needed.

- For an evenly loaded beam, the sag grows with the fourth power of the span, and falls with stiffness E and the second moment of area I.
- A support in the middle cuts the span in half, so it does by far the most.
- Next is depth: for a rectangle I grows with the cube of depth, so turning a flat bar on its edge helps a lot.
- A stronger grade of steel barely helps: strength changes, E hardly does. This is the trap.

Look for: naming what matters before choosing, and cost and ease as well as theory.`),
  problem('sensor', 'Electronics', 'The temperature reading that jumps about',
    'A sensor on a long wire gives a reading that jumps by several degrees each second, although the room is steady. Find out why, and fix it.',
    `Give, if they ask: an analogue sensor, three metres of plain wire beside a motor, read by a microcontroller powered over USB.

A good path:
- Does not guess: first replaces the sensor with a fixed voltage, to learn whether the noise is in the sensor, the wire or the board.
- Suspects pick-up from the motor, a shared ground, and a noisy supply used as the reference.
- Fixes in order: twisted or screened wire, a small RC filter at the input, a capacitor by the sensor, a separate reference, and averaging in software last.
Push with: why not just average? (It hides the fault, slows the reading, and does not remove an offset.)`),
];
