import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AiMeter } from '@campus/core/ai-usage/meter';
import { campusMonthly, personDaily } from '@campus/core/ai-usage/quotas';
import type { QuotaStore, UsageLog } from '@campus/core/ai-usage/store';
import type { ApiError } from '@campus/core/api/errors';
import { zonedTime } from '@campus/core/time';

class MemoryStore implements QuotaStore {
  counts = new Map<string, number>();
  async take(key: string, limit: number) {
    const used = this.counts.get(key) ?? 0;
    if (used >= limit) return false;
    this.counts.set(key, used + 1);
    return true;
  }
  async give(key: string) {
    this.counts.set(key, (this.counts.get(key) ?? 0) - 1);
  }
  async used(key: string) {
    return this.counts.get(key) ?? 0;
  }
}

class MemoryLog implements UsageLog {
  calls = 0;
  inputTokens = 0;
  async call() {
    this.calls += 1;
  }
  async tokens(_caller: unknown, _feature: unknown, _now: unknown, count: { inputTokens?: number }) {
    this.inputTokens += count.inputTokens ?? 0;
  }
}

const caller = { id: 'u1', campus: 'IIM Ahmedabad' };
const setup = (person: number, campus: number) => {
  const store = new MemoryStore();
  const log = new MemoryLog();
  return { store, log, meter: new AiMeter([personDaily(person), campusMonthly(campus)], store, log) };
};

test('AI limit: the model is not called once a person has used their allowance', async () => {
  const { meter, log } = setup(2, 100);
  let modelCalls = 0;
  const ask = () => meter.run(caller, 'interview', async () => (modelCalls += 1));
  await ask();
  await ask();
  await assert.rejects(ask(), (error: ApiError) => {
    assert.equal(error.status, 429);
    assert.equal(error.code, 'ai_limit_reached');
    assert.match(error.message, /2 AI replies for today/);
    return true;
  });
  assert.equal(modelCalls, 2, 'the third request cost nothing');
  assert.equal(log.calls, 2);
});

test('AI limit: a campus refusal does not use up the person’s allowance', async () => {
  const { meter } = setup(5, 1);
  await meter.run({ id: 'other', campus: caller.campus }, 'roast', async () => 'ok');
  await assert.rejects(meter.run(caller, 'roast', async () => 'ok'), /campus has used its AI allowance/);
  const [person, campus] = await meter.status(caller);
  assert.equal(person.left, 5);
  assert.equal(campus.left, 0);
});

test('AI limit: a failed call is handed back and not logged', async () => {
  const { meter, log } = setup(1, 1);
  await assert.rejects(
    meter.run(caller, 'debrief', async () => {
      throw new Error('provider down');
    }),
    /provider down/
  );
  assert.equal(log.calls, 0);
  assert.equal(await meter.run(caller, 'debrief', async () => 'answered'), 'answered');
});

test('AI limit: tokens are logged, and a broken log never breaks an answer', async () => {
  const { meter, log } = setup(3, 3);
  await meter.run(caller, 'interview', async (report) => report({ inputTokens: 120, outputTokens: 40 }));
  assert.equal(log.inputTokens, 120);
  log.call = async () => {
    throw new Error('database blinked');
  };
  assert.equal(await meter.run(caller, 'interview', async () => 'fine'), 'fine');
});

test('AI limit: days and months turn over at campus midnight, including December', () => {
  const late = zonedTime({ year: 2026, month: 12, day: 31, hour: 23, minute: 30 });
  const day = personDaily(1).window(caller, late);
  const month = campusMonthly(1).window(caller, late);
  assert.equal(day.key, 'person:u1:2026-12-31');
  assert.equal(month.key, 'campus:IIM Ahmedabad:2026-12');
  const newYear = zonedTime({ year: 2027, month: 1, day: 1 }).getTime();
  assert.equal(day.resetsAt.getTime(), newYear);
  assert.equal(month.resetsAt.getTime(), newYear);
});
