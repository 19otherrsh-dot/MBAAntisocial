/** Something to do regularly whether or not anyone asked: letting go of unpaid places, sending reminders. Each is safe to run at any time, as often as you like. */
export interface Chore {
  name: string;
  run(): Promise<unknown>;
}

/** Does them all. One going wrong does not stop the others. Says which did. */
export async function runChores(chores: readonly Chore[]): Promise<string[]> {
  const failed: string[] = [];
  for (const { name, run } of chores) {
    try {
      await run();
    } catch (error) {
      failed.push(name);
      console.error(JSON.stringify({ level: 'error', msg: 'chore failed', chore: name, error: String(error) }));
    }
  }
  return failed;
}
