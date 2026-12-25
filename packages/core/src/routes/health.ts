import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { databaseTrouble } from '../database-trouble';
import { env } from '../env';
import connectDB from '../mongodb';

/**
 * Liveness and readiness for load balancers and uptime monitors.
 *
 * Public and cheap: one database ping, no user data. Answers 503 when the
 * database is unreachable so an orchestrator can route around this instance.
 */
export async function GET() {
  const started = Date.now();
  try {
    await connectDB();
    await mongoose.connection.db?.admin().ping();
    return NextResponse.json(
      { status: 'ok', db: 'ok', latencyMs: Date.now() - started, uptimeSeconds: Math.round(process.uptime()) },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      // On the rehearsal site, what to do about it. The live one keeps that to its own log.
      { status: 'degraded', db: 'unreachable', ...(env.isStaging ? { fix: databaseTrouble(error) } : {}) },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
