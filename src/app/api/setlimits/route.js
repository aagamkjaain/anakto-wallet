import { NextResponse } from 'next/server';
import { upsertLimits, validateLimitsPayload } from '@/lib/db';

export async function POST(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  const validation = validateLimitsPayload(body);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const { address, lowerLimit, upperLimit } = validation.data;
    const saved = await upsertLimits(address, lowerLimit, upperLimit);
    return NextResponse.json({ success: true, ...saved });
  } catch (error) {
    console.error('Database error in setlimits:', error);
    return NextResponse.json({ error: 'Failed to save spending limits' }, { status: 500 });
  }
}
