import { NextResponse } from 'next/server';
import { getLimitsByAddress, isValidEthAddress } from '@/lib/db';

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const address = searchParams.get('address');

    if (!address) {
      return NextResponse.json({ error: 'Address parameter is required' }, { status: 400 });
    }

    if (!isValidEthAddress(address)) {
      return NextResponse.json({ error: 'Invalid Ethereum address format' }, { status: 400 });
    }

    const limits = await getLimitsByAddress(address);
    return NextResponse.json(limits);
  } catch (error) {
    console.error('Database error in getlimits:', error);
    return NextResponse.json({ error: 'Failed to retrieve spending limits' }, { status: 500 });
  }
}
