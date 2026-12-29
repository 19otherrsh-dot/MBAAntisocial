/**
 * Demo University: a whole made-up college, for showing to one that is
 * thinking about joining. Run it again before each call and everything anyone
 * did in the last one is gone:
 *
 *   npm run demo                 # builds it, or puts it back as it was
 *   npm run demo -- --remove     # takes it away
 *
 * It only ever touches this one college, so it can live beside real ones. The
 * people in it have addresses nobody can own. Where it goes, and everyone's
 * password, can be kept in `.env.demo`. See DEMO.md.
 */
import './load-demo-env';
import mongoose from 'mongoose';
import connectDB from '@campus/core/mongodb';
import { build, remove } from './demo/build';
import { demoPassword } from './demo-password';
import { FARAH, NIKHIL, STAFF } from './demo/people';
import { MEHER } from './demo/alumni';

(async () => {
  if (process.argv.includes('--remove')) {
    await connectDB();
    await remove();
    return console.log('Demo University is gone.');
  }
  const password = demoPassword('DEMO_PASSWORD', 'seedpassword123');
  await connectDB();
  console.log(`Building Demo University in “${mongoose.connection.name}” on ${mongoose.connection.host}…`);
  const { students, alumni, visitors } = await build(password);
  console.log(`Ready: ${students} students and ${alumni} alumni.\n`);
  for (const [who, email] of [['Placement office', STAFF.placement.email], ['Alumni office', STAFF.alumni.email], ['College admin', STAFF.admin.email], ['Student', NIKHIL.email], ['Senior', FARAH.email], ['Alum', MEHER.email]]) console.log(`  ${who.padEnd(18)}${email}`);
  console.log(process.env.DEMO_PASSWORD ? '\nEveryone’s password is your DEMO_PASSWORD.' : `\nEveryone’s password is ${password}`);
  if (visitors > 0) console.log(`${visitors} ${visitors === 1 ? 'account' : 'accounts'} with a real address ${visitors === 1 ? 'is' : 'are'} in it too, and ${visitors === 1 ? 'was' : 'were'} left alone. An admin can suspend them under People.`);
})()
  .catch((error: Error) => { console.error(error.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
