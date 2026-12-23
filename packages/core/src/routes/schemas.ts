import { z } from 'zod';

export const objectId = z.string().regex(/^[0-9a-f]{24}$/i, 'That does not look like a valid id.');
export const httpsLink = z.string().trim().url('Enter a full link including https://').max(500).refine((value) => value.startsWith('https://'), 'Links must use https.');

/** Request bodies for the sign-in routes every app has. */
export const newPassword = z
  .string()
  .min(10, 'Use at least 10 characters — length beats punctuation.')
  .max(200, 'That password is too long.');
const emailAddress = z.string().trim().toLowerCase().email('Enter a valid email address.');
const emailedToken = z.string().trim().min(20, 'That link is incomplete.').max(200);

export const verifyEmailSchema = z.object({ token: emailedToken });
export const emailOnlySchema = z.object({ email: emailAddress });
export const resetPasswordSchema = z.object({ token: emailedToken, password: newPassword });
