import { z } from 'zod';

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
