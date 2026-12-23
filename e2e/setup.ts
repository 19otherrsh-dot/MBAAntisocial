import { execSync } from 'node:child_process';
import path from 'node:path';
import { saveSessions } from '@campus/core/testing/sessions';
import { ALUMNI, authFile, STUDENT } from './places';

export const STUDENTS = { sneha: 'sneha@iima.ac.in', arjun: 'arjun@iima.ac.in', meera: 'meera@iima.ac.in', tanvi: 'tanvi@iima.ac.in' } as const;
export const ALUMS = { lakshmi: 'lakshmi@example.com', ishaan: 'ishaan@example.com' } as const;
export type Someone = keyof typeof STUDENTS | keyof typeof ALUMS;

export default async function setup() {
  execSync('npm run seed', { stdio: 'inherit', cwd: path.join(__dirname, '..') });
  const shared = { password: 'seedpassword123', file: authFile };
  await saveSessions(STUDENTS, { ...shared, baseURL: STUDENT });
  await saveSessions(ALUMS, { ...shared, baseURL: ALUMNI });
}
