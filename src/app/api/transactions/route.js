import { NextResponse } from 'next/server';
import { isValidEthAddress } from '@/lib/db';
import { getNetworkConfig } from '@/lib/networks';

function normalizeBlockscoutTx(tx, userAddress) {
  const from = tx.from?.hash || '';
  const to = tx.to?.hash || tx.created_contract?.hash || '';
  const normalizedUser = userAddress.toLowerCase();
  const direction =
    from.toLowerCase() === normalizedUser && to.toLowerCase() === normalizedUser
      ? 'SELF'
      : from.toLowerCase() === normalizedUser
        ? 'OUT'
        : 'IN';

  const status =
    tx.status === 'ok'
      ? 'confirmed'
      : tx.status === 'error'
        ? 'failed'
        : 'pending';

  return {
    hash: tx.hash,
    from,
    to,
    valueWei: tx.value || '0',
    gasFeeWei: tx.fee?.value || '0',
    status,
    timestamp: tx.timestamp ? Math.floor(new Date(tx.timestamp).getTime() / 1000) : null,
    direction,
    method: tx.method || (tx.tx_types?.includes('contract_call') ? 'Contract Call' : 'Transfer'),
  };
}

function normalizeEtherscanTx(tx, userAddress) {
  const from = tx.from || '';
  const to = tx.to || '';
  const normalizedUser = userAddress.toLowerCase();
  const direction =
    from.toLowerCase() === normalizedUser && to.toLowerCase() === normalizedUser
      ? 'SELF'
      : from.toLowerCase() === normalizedUser
        ? 'OUT'
        : 'IN';

  const gasUsed = BigInt(tx.gasUsed || '0');
  const gasPrice = BigInt(tx.gasPrice || '0');
  const gasFeeWei = (gasUsed * gasPrice).toString();
  const status = tx.isError === '1' || tx.txreceipt_status === '0' ? 'failed' : 'confirmed';

  return {
    hash: tx.hash,
    from,
    to,
    valueWei: tx.value || '0',
    gasFeeWei,
    status,
    timestamp: tx.timeStamp ? Number(tx.timeStamp) : null,
    direction,
    method: tx.functionName ? tx.functionName.split('(')[0] : 'Transfer',
  };
}

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const address = searchParams.get('address');
    const chainId = Number(searchParams.get('chainId') || 11155111);

    if (!address || !isValidEthAddress(address)) {
      return NextResponse.json({ error: 'Valid Ethereum address is required' }, { status: 400 });
    }

    const netConfig = getNetworkConfig(chainId);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 7000);

    try {
      if (netConfig?.blockscoutApiUrl) {
        const res = await fetch(
          `${netConfig.blockscoutApiUrl}/addresses/${address}/transactions`,
          { signal: controller.signal, cache: 'no-store' }
        );
        if (res.ok) {
          const data = await res.json();
          const items = Array.isArray(data.items) ? data.items.slice(0, 25) : [];
          return NextResponse.json({
            transactions: items.map((tx) => normalizeBlockscoutTx(tx, address)),
            source: 'blockscout',
          });
        }
      }

      // Fallback: Etherscan v2 unified endpoint (supports Sepolia 11155111, Amoy 80002, Mainnet 1)
      const etherscanUrl = `https://api.etherscan.io/v2/api?chainid=${chainId}&module=account&action=txlist&address=${address}&startblock=0&endblock=99999999&page=1&offset=25&sort=desc`;
      const ethRes = await fetch(etherscanUrl, { signal: controller.signal, cache: 'no-store' });
      if (ethRes.ok) {
        const data = await ethRes.json();
        if (Array.isArray(data.result)) {
          return NextResponse.json({
            transactions: data.result.map((tx) => normalizeEtherscanTx(tx, address)),
            source: 'etherscan',
          });
        }
      }

      return NextResponse.json({
        transactions: [],
        source: 'unavailable',
        warning: 'Explorer transaction feed unavailable or rate-limited for this network.',
      });
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (error) {
    return NextResponse.json({
      transactions: [],
      source: 'unavailable',
      warning: error?.name === 'AbortError' ? 'Explorer request timed out.' : error.message,
    });
  }
}
