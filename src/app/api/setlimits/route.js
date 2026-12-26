import { NextResponse } from 'next/server';
import { isValidEthAddress, upsertLimits } from '@/lib/db';

export async function POST(req) {
  try {
    const body = await req.json();
    const { address, lowerLimit, upperLimit } = body ?? {};

    if (!address) {
      return NextResponse.json({ error: 'Address is required' }, { status: 400 });
    }

    if (!isValidEthAddress(address)) {
      return NextResponse.json({ error: 'Invalid Ethereum address format' }, { status: 400 });
    }

    const lower = Number(lowerLimit);
    const upper = Number(upperLimit);

    if (!Number.isFinite(lower) || !Number.isFinite(upper)) {
      return NextResponse.json({ error: 'Lower and upper limits must be valid numbers' }, { status: 400 });
    }

    if (lower < 0 || upper < 0) {
      return NextResponse.json({ error: 'Limits must be non-negative' }, { status: 400 });
    }

    if (lower >= upper) {
      return NextResponse.json({ error: 'Lower limit must be strictly less than upper limit' }, { status: 400 });
    }

    await upsertLimits(address, lower, upper);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Database error in setlimits:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
