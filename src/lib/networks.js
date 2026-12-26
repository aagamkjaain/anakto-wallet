export const SUPPORTED_NETWORKS = {
  11155111: {
    chainId: 11155111,
    chainIdHex: '0xaa36a7',
    name: 'Ethereum Sepolia',
    nativeCurrency: { name: 'Sepolia ETH', symbol: 'ETH', decimals: 18 },
    rpcUrls: ['https://rpc.sepolia.org'],
    explorerName: 'Sepolia Etherscan',
    explorerUrl: 'https://sepolia.etherscan.io',
    blockscoutApiUrl: 'https://eth-sepolia.blockscout.com/api/v2',
    isTestnet: true,
  },
  80002: {
    chainId: 80002,
    chainIdHex: '0x13882',
    name: 'Polygon Amoy',
    nativeCurrency: { name: 'POL', symbol: 'POL', decimals: 18 },
    rpcUrls: ['https://rpc-amoy.polygon.technology'],
    explorerName: 'PolygonScan Amoy',
    explorerUrl: 'https://amoy.polygonscan.com',
    blockscoutApiUrl: null,
    isTestnet: true,
  },
  1: {
    chainId: 1,
    chainIdHex: '0x1',
    name: 'Ethereum Mainnet',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: ['https://eth.llamarpc.com'],
    explorerName: 'Etherscan',
    explorerUrl: 'https://etherscan.io',
    blockscoutApiUrl: 'https://eth.blockscout.com/api/v2',
    isTestnet: false,
  },
  324: {
    chainId: 324,
    chainIdHex: '0x144',
    name: 'zkSync Era Mainnet',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: ['https://mainnet.era.zksync.io'],
    explorerName: 'zkSync Era Explorer',
    explorerUrl: 'https://explorer.zksync.io',
    blockscoutApiUrl: null,
    isTestnet: false,
  },
  300: {
    chainId: 300,
    chainIdHex: '0x12c',
    name: 'zkSync Era Sepolia',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: ['https://sepolia.era.zksync.dev'],
    explorerName: 'zkSync Sepolia Explorer',
    explorerUrl: 'https://sepolia.explorer.zksync.io',
    blockscoutApiUrl: null,
    isTestnet: true,
  },
};

export const PRIMARY_TESTNET_IDS = [11155111, 80002];

export const DEFAULT_EXPECTED_CHAIN_ID = Number(
  process.env.NEXT_PUBLIC_DEFAULT_CHAIN_ID || 11155111
);

export function getNetworkConfig(chainId) {
  const numericId = Number(chainId);
  return SUPPORTED_NETWORKS[numericId] || null;
}

export function isSupportedNetwork(chainId) {
  return Boolean(getNetworkConfig(chainId));
}

export function getExplorerAddressUrl(chainId, address) {
  const net = getNetworkConfig(chainId);
  const base = net ? net.explorerUrl : 'https://sepolia.etherscan.io';
  return `${base}/address/${address}`;
}

export function getExplorerTxUrl(chainId, txHash) {
  const net = getNetworkConfig(chainId);
  const base = net ? net.explorerUrl : 'https://sepolia.etherscan.io';
  return `${base}/tx/${txHash}`;
}

export function getNativeSymbol(chainId) {
  const net = getNetworkConfig(chainId);
  return net ? net.nativeCurrency.symbol : 'ETH';
}

/**
 * Convert raw Web3 / MetaMask / RPC errors into clear user-facing messages.
 */
export function formatWeb3Error(err, fallback = 'An unexpected blockchain error occurred.') {
  if (!err) return fallback;
  const code = err.code ?? err?.cause?.code;
  const msg = (err.message || '').toLowerCase();

  if (code === 4001 || msg.includes('user denied') || msg.includes('user rejected')) {
    return 'Request rejected in wallet.';
  }
  if (code === -32002 || msg.includes('already pending')) {
    return 'A wallet request is already pending. Open MetaMask to complete it.';
  }
  if (msg.includes('insufficient funds')) {
    return 'Insufficient balance to cover the transaction amount and gas fees.';
  }
  if (msg.includes('intrinsic gas too low')) {
    return 'Transaction gas limit is too low.';
  }
  if (msg.includes('invalid address')) {
    return 'Invalid Ethereum address provided.';
  }
  if (msg.includes('execution reverted')) {
    const match = err.message.match(/execution reverted:\s*([^\n"]+)/i);
    if (match && match[1]) {
      return `Smart contract rejected transaction: ${match[1].trim()}`;
    }
    return 'Smart contract execution reverted.';
  }
  return err.message || fallback;
}
