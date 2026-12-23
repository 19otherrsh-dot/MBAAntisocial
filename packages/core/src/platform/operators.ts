import User from '../models/User';
import { recordAudit } from '../audit';

/**
 * Who runs the platform. Deliberately not reachable from any screen: the first
 * operator has to be named by someone with the server's settings, and so does
 * every later one. See `npm run platform:grant`.
 */
export async function setOperator(email: string, operator: boolean): Promise<{ name: string; changed: boolean }> {
  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('name campus platformRole').lean();
  if (!user) throw new Error(`Nobody has signed up as ${email}. Create the account in the app first.`);
  if ((user.platformRole === 'operator') === operator) return { name: user.name, changed: false };
  await User.updateOne({ _id: user._id }, operator ? { $set: { platformRole: 'operator' } } : { $unset: { platformRole: 1 } });
  await recordAudit({
    actor: { id: String(user._id), campus: user.campus, name: 'Server command', role: 'server' },
    action: operator ? 'platform.granted' : 'platform.revoked',
    target: { type: 'user', id: String(user._id), label: user.name },
  });
  return { name: user.name, changed: true };
}
