import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { HINDI } from '@campus/core/i18n/hi';
import { languageFor, languagesOn } from '@campus/core/i18n/languages';
import { sayIn } from '@campus/core/i18n/say';

const ROOT = path.join(__dirname, '../../../..');
const filesIn = (dir: string) => readdirSync(path.join(ROOT, dir), { recursive: true, encoding: 'utf8' }).filter((file) => /\.tsx?$/.test(file)).map((file) => path.join(dir, file));
const text = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');
const SOURCES = ['apps/alumni/src', 'packages/ui/src', 'packages/core/src'].flatMap(filesIn).filter((file) => !file.includes('/i18n/'));

test('every phrase a translated screen asks for is there in Hindi', () => {
  const asked = SOURCES.flatMap((file) => [...text(file).matchAll(/\bsay\(\s*'((?:[^'\\]|\\.)*)'/g)].map((match) => match[1]));
  assert.ok(asked.length > 90, 'the phrases were found at all');
  assert.deepEqual([...new Set(asked)].filter((phrase) => !(phrase in HINDI)), []);
});

test('no Hindi is left behind when the English it belongs to is reworded', () => {
  const everything = SOURCES.map(text).join('\n').toLowerCase();
  assert.deepEqual(Object.keys(HINDI).filter((phrase) => !everything.includes(phrase.toLowerCase())), []);
});

test('a translation keeps every gap and every link of the original, and is in Hindi', () => {
  const marks = (phrase: string) => (phrase.match(/\{\w+\}|<\/?\w+>/g) ?? []).sort().join(' ');
  for (const [english, hindi] of Object.entries(HINDI)) {
    assert.equal(marks(hindi), marks(english), english);
    assert.match(hindi, /[\u0900-\u097F]/, english);
  }
});

test('what is not translated is said in English, with its gaps filled', () => {
  const say = sayIn({ 'Hello {name}': 'नमस्ते {name}' });
  assert.equal(say('Hello {name}', { name: 'Asha' }), 'नमस्ते Asha');
  assert.equal(say('Bye {name}', { name: 'Asha' }), 'Bye Asha');
  assert.equal(say('Bye {name}'), 'Bye {name}');
});

test('only a language that is switched on can be chosen, and English always is', () => {
  assert.deepEqual(languagesOn(''), ['en']);
  assert.deepEqual(languagesOn('hi, xx,en'), ['en', 'hi']);
  assert.equal(languageFor('hi', ['en']), 'en');
  assert.equal(languageFor('hi', ['en', 'hi']), 'hi');
  assert.equal(languageFor(undefined, ['en', 'hi']), 'en');
});
