import assert from 'node:assert/strict';
import { test } from 'node:test';
import { databaseTrouble } from '@campus/core/database-trouble';

test('someone setting up a site is told what to do about the database, and never shown its address', () => {
  const said = (message: string) => databaseTrouble(new Error(message));
  assert.match(said('bad auth : authentication failed'), /password/);
  assert.match(said('querySrv ENOTFOUND _mongodb._tcp.cluster0.abcde.mongodb.net'), /not right/);
  assert.match(said("Could not connect to any servers in your MongoDB Atlas cluster. One common reason is that you're trying to access the database from an IP that isn't whitelisted."), /0\.0\.0\.0\/0/);
  assert.match(said('connect ECONNREFUSED 10.0.0.1:27017'), /0\.0\.0\.0\/0/);
  assert.doesNotMatch(said('failed for mongodb+srv://staging:hunter2@cluster0.abcde.mongodb.net'), /hunter2|cluster0/);
});
