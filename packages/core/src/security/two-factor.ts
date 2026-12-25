import { createHash, randomBytes } from 'node:crypto';
import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';
import User from '../models/User';
import StepUp from '../models/StepUp';
import { ApiError } from '../api/errors';
import { open, seal } from './secret-box';
import { APPS } from '../apps';

/**
 * Two-step verification with an authenticator app (TOTP, RFC 6238).
 *
 * Enrolment is two calls: `beginEnrollment` issues a secret and keeps it
 * pending; `confirmEnrollment` turns it on only once the person proves their
 * app produces matching codes. A code is accepted once (replay guard on the
 * 30-second step); recovery codes are single-use and stored only as hashes.
 *
 * Privileged work asks for a *step-up*: a recent proof bound to this session
 * (`StepUp`), so a stolen session cookie alone cannot run the admin console.
 */

const ISSUER = APPS.student.name;
const PERIOD = 30;
/** How long one verification unlocks privileged work in a session. */
export const STEP_UP_HOURS = 12;
const RECOVERY_CODES = 10;

function totpFor(secret: string, label: string) {
  return new OTPAuth.TOTP({
    issuer: ISSUER,
    label,
    algorithm: 'SHA1', // what every authenticator app supports
    digits: 6,
    period: PERIOD,
    secret: OTPAuth.Secret.fromBase32(secret),
  });
}

const hashCode = (code: string) => createHash('sha256').update(normaliseRecovery(code)).digest('hex');
const normaliseRecovery = (code: string) => code.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Ten codes like `k3f9-2mqd`, easy to read aloud and type. */
export function generateRecoveryCodes(count = RECOVERY_CODES): string[] {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789'; // no 0/o, 1/l/i
  return Array.from({ length: count }, () => {
    const bytes = randomBytes(8);
    const chars = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
    return `${chars.slice(0, 4)}-${chars.slice(4)}`;
  });
}

const isTotpShaped = (code: string) => /^\d{6}$/.test(code.replace(/\s/g, ''));

export interface TwoFactorStatus {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesLeft: number;
}

export async function status(userId: string): Promise<TwoFactorStatus> {
  const user = await User.findById(userId).select('twoFactor.enabledAt +twoFactor.recoveryCodes').lean();
  if (!user) throw ApiError.unauthorized();
  return {
    enabled: Boolean(user.twoFactor?.enabledAt),
    enabledAt: user.twoFactor?.enabledAt?.toISOString() ?? null,
    recoveryCodesLeft: user.twoFactor?.recoveryCodes?.length ?? 0,
  };
}

export async function beginEnrollment(userId: string) {
  const user = await User.findById(userId).select('email twoFactor.enabledAt').lean();
  if (!user) throw ApiError.unauthorized();
  if (user.twoFactor?.enabledAt) throw ApiError.conflict('Two-step verification is already on.');

  const secret = new OTPAuth.Secret({ size: 20 }).base32;
  await User.updateOne({ _id: userId }, { $set: { 'twoFactor.pendingSecret': seal(secret) } });

  const uri = totpFor(secret, user.email).toString();
  return {
    /** For typing into an app by hand, grouped for readability. */
    manualKey: secret.match(/.{1,4}/g)!.join(' '),
    qr: await QRCode.toDataURL(uri, { margin: 1, width: 220 }),
  };
}

/** Checks a TOTP code and records its step, so the same code cannot be reused. */
async function acceptTotp(userId: string, secret: string, label: string, code: string): Promise<boolean> {
  const token = code.replace(/\s/g, '');
  const delta = totpFor(secret, label).validate({ token, window: 1 });
  if (delta === null) return false;
  const step = Math.floor(Date.now() / 1000 / PERIOD) + delta;
  // Atomic: of two requests with the same code, exactly one wins.
  const claimed = await User.updateOne(
    {
      _id: userId,
      $or: [{ 'twoFactor.lastUsedStep': { $exists: false } }, { 'twoFactor.lastUsedStep': { $lt: step } }],
    },
    { $set: { 'twoFactor.lastUsedStep': step } }
  );
  return claimed.modifiedCount === 1;
}

export async function confirmEnrollment(userId: string, code: string): Promise<string[]> {
  const user = await User.findById(userId).select('email +twoFactor.pendingSecret twoFactor.enabledAt').lean();
  if (!user) throw ApiError.unauthorized();
  if (user.twoFactor?.enabledAt) throw ApiError.conflict('Two-step verification is already on.');
  const secret = user.twoFactor?.pendingSecret ? open(user.twoFactor.pendingSecret) : null;
  if (!secret) throw ApiError.badRequest('Start setup again: there is no code waiting to be confirmed.');

  if (!(await acceptTotp(userId, secret, user.email, code))) {
    throw new ApiError(422, 'invalid_code', 'That code did not match. Check the time on your phone and try the newest code.');
  }

  const codes = generateRecoveryCodes();
  await User.updateOne(
    { _id: userId },
    {
      $set: {
        'twoFactor.enabledAt': new Date(),
        'twoFactor.secret': seal(secret),
        'twoFactor.recoveryCodes': codes.map(hashCode),
      },
      $unset: { 'twoFactor.pendingSecret': '' },
    }
  );
  return codes;
}

/**
 * True when `code` is a current authenticator code or an unused recovery
 * code. A recovery code is spent by the act of checking it.
 */
export async function verifyCode(userId: string, code: string): Promise<boolean> {
  const user = await User.findById(userId).select('email twoFactor.enabledAt +twoFactor.secret').lean();
  if (!user?.twoFactor?.enabledAt || !user.twoFactor.secret) return false;

  if (isTotpShaped(code)) {
    const secret = open(user.twoFactor.secret);
    return secret ? acceptTotp(userId, secret, user.email, code) : false;
  }

  const spent = await User.updateOne(
    { _id: userId, 'twoFactor.recoveryCodes': hashCode(code) },
    { $pull: { 'twoFactor.recoveryCodes': hashCode(code) } }
  );
  return spent.modifiedCount === 1;
}

export async function regenerateRecoveryCodes(userId: string, code: string): Promise<string[]> {
  if (!(await verifyCode(userId, code))) throw invalidCode();
  const codes = generateRecoveryCodes();
  await User.updateOne({ _id: userId }, { $set: { 'twoFactor.recoveryCodes': codes.map(hashCode) } });
  return codes;
}

/** Turns it off. Requires a code, so a borrowed session cannot do it. */
export async function disable(userId: string, code: string): Promise<void> {
  if (!(await verifyCode(userId, code))) throw invalidCode();
  await clear(userId);
}

/** Removes two-step verification and every step-up grant — e.g. a lost phone. */
export async function clear(userId: string): Promise<void> {
  await User.updateOne({ _id: userId }, { $unset: { twoFactor: '' } });
  await StepUp.deleteMany({ user: userId });
}

export async function grantStepUp(userId: string, sid: string, code: string): Promise<Date> {
  if (!sid) throw ApiError.unauthorized('Sign in again to verify this session.');
  if (!(await verifyCode(userId, code))) throw invalidCode();
  const expiresAt = new Date(Date.now() + STEP_UP_HOURS * 3_600_000);
  await StepUp.create({ user: userId, sid, expiresAt });
  return expiresAt;
}

export async function hasStepUp(userId: string, sid: string | undefined): Promise<boolean> {
  if (!sid) return false;
  return Boolean(await StepUp.exists({ user: userId, sid, expiresAt: { $gt: new Date() } }));
}

const invalidCode = () =>
  new ApiError(422, 'invalid_code', 'That code did not work. Use the newest code from your app, or a recovery code.');
