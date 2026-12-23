import { NextResponse } from 'next/server';
import { isCronAuthorized } from '@/lib/cron';
import User from '@/models/User';
import Resource from '@/models/Resource';
import InterviewSlot from '@/models/InterviewSlot';
import connectDB from '@/lib/mongodb';
import { env } from '@/lib/env';
import { sendEmail } from '@/lib/email';
import { pluralise } from '@/lib/utils';

export async function GET(request: Request) {
  if (!isCronAuthorized(request)) {
    return new NextResponse('Unauthorized', { status: 401 });
  }

  if (!env.emailConfigured) {
    return NextResponse.json(
      { error: 'Email is not configured. Set RESEND_API_KEY to enable the digest.' },
      { status: 503 }
    );
  }

  try {
    await connectDB();

    // 1. Fetch users opted into digest
    const users = await User.find({
      'notificationPrefs.digest': true,
      suspendedAt: { $exists: false },
    }).lean();

    if (users.length === 0) {
      return NextResponse.json({ success: true, message: 'No users opted in' });
    }

    // Process campus by campus
    const campuses = [...new Set(users.map((u) => u.campus))];
    let sentCount = 0;

    for (const campus of campuses) {
      const campusUsers = users.filter((u) => u.campus === campus);

      // Fetch top 3 resources from the last 7 days
      const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const topResources = await Resource.find({
        campus,
        createdAt: { $gte: oneWeekAgo },
        hiddenAt: { $exists: false },
      })
        .sort({ upvoteCount: -1 })
        .limit(3)
        .select('title course upvoteCount')
        .lean();

      // Fetch open mock sessions
      const openSessionsCount = await InterviewSlot.countDocuments({
        campus,
        status: 'available',
        startAt: { $gte: new Date() },
      });

      if (topResources.length === 0 && openSessionsCount === 0) {
        continue; // Nothing interesting to report for this campus
      }

      // Send emails
      for (const user of campusUsers) {
        // `sendEmail` reports a failure rather than throwing, so one bad address
        // does not stop the rest of the campus.
        const sent = await sendEmail({
          to: user.email,
          subject: 'Your weekly campus digest',
          intro: `Hi ${user.name.split(' ')[0]} — this week at ${campus}.`,
          sections: [
            ...(topResources.length > 0
              ? [
                  {
                    heading: 'Most useful new notes',
                    lines: topResources.map((r) => `${r.title} (${r.course}) — ${pluralise(r.upvoteCount, 'upvote')}`),
                  },
                ]
              : []),
            ...(openSessionsCount > 0
              ? [{ heading: 'Mock sessions', lines: [`${pluralise(openSessionsCount, 'open slot')} to book`] }]
              : []),
          ],
          action: { label: 'Book a session', url: `${env.APP_URL}/sessions` },
          footnote: 'You asked for this weekly summary. Turn it off in your profile, under Notifications.',
        });
        if (sent) sentCount++;
      }
    }

    return NextResponse.json({ success: true, sentCount });
  } catch (error) {
    console.error('Digest Cron Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
