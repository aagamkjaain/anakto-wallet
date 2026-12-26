"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import Web3 from 'web3';
import {
  getNetworkConfig,
  isSupportedNetwork,
  getNativeSymbol,
  formatWeb3Error,
} from '@/lib/networks';

const Web3Context = createContext();

const contractAddress =
  process.env.NEXT_PUBLIC_CONTRACT_ADDRESS ||
  "0xDA0bab807633f07f013f94DD0E6A4F96F8742B53";
const contractABI = [
  {
    inputs: [],
    stateMutability: "nonpayable",
    type: "constructor",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "uint256",
        name: "timestamp",
        type: "uint256",
      },
    ],
    name: "ActivityUpdated",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "address[]",
        name: "nominees",
        type: "address[]",
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "amountPerNominee",
        type: "uint256",
      },
    ],
    name: "FundsTransferred",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: "address[]",
        name: "nominees",
        type: "address[]",
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "inactivityPeriod",
        type: "uint256",
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "gracePeriod",
        type: "uint256",
      },
    ],
    name: "NomineesUpdated",
    type: "event",
  },
  {
    inputs: [
      { internalType: "address[]", name: "_nominees", type: "address[]" },
      {
        internalType: "uint256",
        name: "_inactivityPeriod",
        type: "uint256",
      },
    ],
    name: "setNomineesAndPeriod",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      { internalType: "address[]", name: "_nominees", type: "address[]" },
      {
        internalType: "uint256",
        name: "_inactivityPeriod",
        type: "uint256",
      },
      {
        internalType: "uint256",
        name: "_gracePeriod",
        type: "uint256",
      },
    ],
    name: "setNomineesAndPeriods",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [],
    name: "updateActivity",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [],
    name: "cancelInheritance",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint256", name: "amount", type: "uint256" }],
    name: "withdraw",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [],
    name: "claimShare",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint256", name: "round", type: "uint256" }],
    name: "retryFailedWithdrawal",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [],
    name: "pause",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [],
    name: "unpause",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [],
    name: "paused",
    outputs: [{ internalType: "bool", name: "", type: "bool" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "getInheritanceState",
    outputs: [{ internalType: "uint8", name: "", type: "uint8" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "getGracePeriod",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "address", name: "", type: "address" }],
    name: "isNominee",
    outputs: [{ internalType: "bool", name: "", type: "bool" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "getNominees",
    outputs: [{ internalType: "address[]", name: "", type: "address[]" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "getInactivityPeriod",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "lastActivity",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "owner",
    outputs: [{ internalType: "address", name: "", type: "address" }],
    stateMutability: "view",
    type: "function",
  }
];

export function Web3Provider({ children }) {
  const [account, setAccount] = useState(null);
  const [balance, setBalance] = useState("0");
  const [contractBalance, setContractBalance] = useState("0");
  const [chainId, setChainId] = useState(null);
  const [network, setNetwork] = useState("");
  const [loading, setLoading] = useState(false);
  const [web3Instance, setWeb3Instance] = useState(null);
  const [contractInstance, setContractInstance] = useState(null);

  // Contract state
  const [nominees, setNominees] = useState([]);
  const [inactivityPeriod, setInactivityPeriod] = useState(0);
  const [gracePeriod, setGracePeriod] = useState(0);
  const [lastActivity, setLastActivity] = useState(0);
  const [contractOwner, setContractOwner] = useState("");
  const [inheritanceState, setInheritanceState] = useState(null);
  const [isPaused, setIsPaused] = useState(false);

  // Transaction history state
  const [transactions, setTransactions] = useState([]);
  const [txLoading, setTxLoading] = useState(false);
  const [txWarning, setTxWarning] = useState("");

  // Database limits state
  const [limits, setLimits] = useState({ lowerLimit: null, upperLimit: null });
  const [error, setError] = useState(null);

  const networkMismatch = Boolean(chainId && !isSupportedNetwork(chainId));
  const nativeSymbol = getNativeSymbol(chainId);

  // Disconnect function
  const disconnectWallet = useCallback(() => {
    setAccount(null);
    setBalance("0");
    setContractBalance("0");
    setChainId(null);
    setNetwork("");
    setWeb3Instance(null);
    setContractInstance(null);
    setNominees([]);
    setInactivityPeriod(0);
    setGracePeriod(0);
    setLastActivity(0);
    setContractOwner("");
    setInheritanceState(null);
    setIsPaused(false);
    setTransactions([]);
    setTxWarning("");
    setLimits({ lowerLimit: null, upperLimit: null });
    setError(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('wallet_connected');
    }
  }, []);

  // Fetch SQLite limits
  const fetchDbLimits = useCallback(async (userAddress) => {
    try {
      const res = await fetch(`/api/getlimits?address=${encodeURIComponent(userAddress)}`);
      if (res.ok) {
        const data = await res.json();
        setLimits({
          lowerLimit: data.lowerLimit,
          upperLimit: data.upperLimit
        });
      }
    } catch (err) {
      console.error("Failed to fetch limits from database:", err);
    }
  }, []);

  // Fetch and merge transaction history (explorer + local session txs)
  const refreshTransactions = useCallback(async (userAddress, activeChainId) => {
    if (!userAddress || !activeChainId) return;
    setTxLoading(true);
    setTxWarning("");
    const storageKey = `anakto_tx_history_${activeChainId}_${userAddress.toLowerCase()}`;
    let localTxs = [];
    if (typeof window !== 'undefined') {
      try {
        localTxs = JSON.parse(localStorage.getItem(storageKey) || '[]');
      } catch {
        localTxs = [];
      }
    }

    try {
      const res = await fetch(
        `/api/transactions?address=${encodeURIComponent(userAddress)}&chainId=${activeChainId}`
      );
      const data = await res.json();
      const remoteTxs = Array.isArray(data.transactions) ? data.transactions : [];
      if (data.warning) {
        setTxWarning(data.warning);
      }

      const byHash = new Map();
      for (const tx of [...localTxs, ...remoteTxs]) {
        if (tx?.hash && !byHash.has(tx.hash.toLowerCase())) {
          byHash.set(tx.hash.toLowerCase(), tx);
        }
      }
      const merged = Array.from(byHash.values()).sort(
        (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
      );
      setTransactions(merged);
    } catch (err) {
      console.error("Failed to fetch transaction history:", err);
      setTransactions(localTxs);
      setTxWarning("Unable to reach block explorer API; showing local session transactions.");
    } finally {
      setTxLoading(false);
    }
  }, []);

  const recordLocalTransaction = useCallback((userAddress, activeChainId, txEntry) => {
    if (typeof window === 'undefined' || !userAddress || !activeChainId || !txEntry?.hash) return;
    const storageKey = `anakto_tx_history_${activeChainId}_${userAddress.toLowerCase()}`;
    try {
      const existing = JSON.parse(localStorage.getItem(storageKey) || '[]');
      const filtered = existing.filter(
        (item) => item.hash?.toLowerCase() !== txEntry.hash.toLowerCase()
      );
      const updated = [txEntry, ...filtered].slice(0, 25);
      localStorage.setItem(storageKey, JSON.stringify(updated));
      setTransactions((prev) => {
        const rest = prev.filter((item) => item.hash?.toLowerCase() !== txEntry.hash.toLowerCase());
        return [txEntry, ...rest];
      });
    } catch (e) {
      console.error("Failed to cache local transaction:", e);
    }
  }, []);

  // Refresh balance & contract data
  const refreshData = useCallback(async (web3Obj, userAddress, contractObj) => {
    if (!web3Obj || !userAddress) return;

    try {
      // 1. Get user balance
      const balWei = await web3Obj.eth.getBalance(userAddress);
      const balEth = web3Obj.utils.fromWei(balWei, "ether");
      setBalance(parseFloat(balEth).toFixed(4));

      // 2. Get contract balance
      const contractBalWei = await web3Obj.eth.getBalance(contractAddress);
      const contractBalEth = web3Obj.utils.fromWei(contractBalWei, "ether");
      setContractBalance(parseFloat(contractBalEth).toFixed(4));

      // 3. Get network name & chainId
      const rawChainId = await web3Obj.eth.getChainId();
      const numericChainId = Number(rawChainId);
      setChainId(numericChainId);
      const netCfg = getNetworkConfig(numericChainId);
      setNetwork(netCfg ? netCfg.name : `Unsupported Chain (${numericChainId})`);

      // 4. Read contract variables if contract is initialized
      const activeContract = contractObj || contractInstance;
      if (activeContract) {
        try {
          const ownerAddr = await activeContract.methods.owner().call();
          setContractOwner(ownerAddr);

          const lastAct = await activeContract.methods.lastActivity().call();
          setLastActivity(Number(lastAct));

          const period = await activeContract.methods.getInactivityPeriod().call();
          setInactivityPeriod(Number(period));

          const nomList = await activeContract.methods.getNominees().call();
          setNominees(nomList);

          try {
            const grace = await activeContract.methods.getGracePeriod().call();
            setGracePeriod(Number(grace));
          } catch {
            setGracePeriod(0);
          }

          try {
            const stateVal = await activeContract.methods.getInheritanceState().call();
            setInheritanceState(Number(stateVal));
          } catch {
            setInheritanceState(null);
          }

          try {
            const pausedVal = await activeContract.methods.paused().call();
            setIsPaused(Boolean(pausedVal));
          } catch {
            setIsPaused(false);
          }
        } catch (contractErr) {
          console.error("Error reading from contract. Is it deployed on this chain?", contractErr);
        }
      }

      refreshTransactions(userAddress, numericChainId);
    } catch (error) {
      console.error("Failed to refresh Web3 data:", error);
    }
  }, [contractInstance, refreshTransactions]);

  // Connect wallet function
  const connectWallet = useCallback(async () => {
    if (typeof window === "undefined" || !window.ethereum) {
      setError("MetaMask is not installed. Please install MetaMask to use Anakto Wallet.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const web3 = new Web3(window.ethereum);
      setWeb3Instance(web3);

      const accounts = await window.ethereum.request({
        method: "eth_requestAccounts",
      });

      if (!accounts || accounts.length === 0) {
        throw new Error("No wallet accounts returned. Please unlock MetaMask.");
      }

      const userAddress = accounts[0];
      setAccount(userAddress);

      const contract = new web3.eth.Contract(contractABI, contractAddress);
      setContractInstance(contract);

      await refreshData(web3, userAddress, contract);
      await fetchDbLimits(userAddress);

      localStorage.setItem('wallet_connected', 'true');
    } catch (err) {
      console.error("Failed to connect wallet:", err);
      setError(formatWeb3Error(err, "Failed to connect wallet."));
    } finally {
      setLoading(false);
    }
  }, [refreshData, fetchDbLimits]);

  // Switch active EVM network in MetaMask
  const switchNetwork = useCallback(async (targetChainId) => {
    if (typeof window === "undefined" || !window.ethereum) {
      setError("MetaMask is not installed.");
      return false;
    }
    const net = getNetworkConfig(targetChainId);
    if (!net) {
      setError(`Unsupported target chain ID: ${targetChainId}`);
      return false;
    }

    setLoading(true);
    setError(null);
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: net.chainIdHex }],
      });
      return true;
    } catch (err) {
      if (err?.code === 4902) {
        try {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [
              {
                chainId: net.chainIdHex,
                chainName: net.name,
                nativeCurrency: net.nativeCurrency,
                rpcUrls: net.rpcUrls,
                blockExplorerUrls: [net.explorerUrl],
              },
            ],
          });
          return true;
        } catch (addErr) {
          setError(formatWeb3Error(addErr, `Failed to add ${net.name}.`));
          return false;
        }
      }
      setError(formatWeb3Error(err, `Failed to switch to ${net.name}.`));
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto connect if previously approved
  useEffect(() => {
    if (typeof window !== "undefined" && window.ethereum && localStorage.getItem('wallet_connected') === 'true') {
      const initConnect = async () => {
        try {
          const web3 = new Web3(window.ethereum);
          setWeb3Instance(web3);
          const accounts = await web3.eth.getAccounts();
          if (accounts.length > 0) {
            setAccount(accounts[0]);
            const contract = new web3.eth.Contract(contractABI, contractAddress);
            setContractInstance(contract);
            refreshData(web3, accounts[0], contract);
            fetchDbLimits(accounts[0]);
          }
        } catch (e) {
          console.error("Auto connect failed", e);
        }
      };
      initConnect();
    }
  }, [refreshData, fetchDbLimits]);

  // Listen to chain and account change events
  useEffect(() => {
    if (typeof window !== 'undefined' && window.ethereum) {
      const handleAccountsChanged = (accounts) => {
        if (accounts.length > 0) {
          setAccount(accounts[0]);
          if (web3Instance && contractInstance) {
            refreshData(web3Instance, accounts[0], contractInstance);
            fetchDbLimits(accounts[0]);
          }
        } else {
          disconnectWallet();
        }
      };

      const handleChainChanged = () => {
        if (account) {
          const web3 = new Web3(window.ethereum);
          setWeb3Instance(web3);
          const contract = new web3.eth.Contract(contractABI, contractAddress);
          setContractInstance(contract);
          refreshData(web3, account, contract);
        }
      };

      window.ethereum.on('accountsChanged', handleAccountsChanged);
      window.ethereum.on('chainChanged', handleChainChanged);

      return () => {
        if (window.ethereum.removeListener) {
          window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
          window.ethereum.removeListener('chainChanged', handleChainChanged);
        }
      };
    }
  }, [web3Instance, contractInstance, refreshData, fetchDbLimits, disconnectWallet]);

  // Update Nominees on contract
  const setNomineesOnChain = async (nomineeAddresses, inactivitySeconds) => {
    if (!contractInstance || !account) {
      throw new Error("Wallet not connected");
    }
    setLoading(true);
    try {
      const result = await contractInstance.methods
        .setNomineesAndPeriod(nomineeAddresses, inactivitySeconds)
        .send({ from: account });
      await refreshData(web3Instance, account, contractInstance);
      return result;
    } finally {
      setLoading(false);
    }
  };

  // Ping smart contract to update activity
  const updateActivityOnChain = async () => {
    if (!contractInstance || !account) {
      throw new Error("Wallet not connected");
    }
    setLoading(true);
    try {
      const result = await contractInstance.methods
        .updateActivity()
        .send({ from: account });
      await refreshData(web3Instance, account, contractInstance);
      return result;
    } finally {
      setLoading(false);
    }
  };

  // Trigger pull-based inheritance claim for the connected nominee
  const claimInheritanceOnChain = async () => {
    if (!contractInstance || !account) {
      throw new Error("Wallet not connected");
    }
    setLoading(true);
    try {
      const result = await contractInstance.methods
        .claimShare()
        .send({ from: account });
      await refreshData(web3Instance, account, contractInstance);
      return result;
    } finally {
      setLoading(false);
    }
  };

  // Withdraw ETH from contract (owner only)
  const withdrawFromContract = async (amountEth) => {
    if (!contractInstance || !web3Instance || !account) {
      throw new Error("Wallet not connected");
    }
    setLoading(true);
    try {
      const amountWei = web3Instance.utils.toWei(amountEth.toString(), 'ether');
      const result = await contractInstance.methods
        .withdraw(amountWei)
        .send({ from: account });
      await refreshData(web3Instance, account, contractInstance);
      return result;
    } finally {
      setLoading(false);
    }
  };

  // Set limits in database
  const setLimitsInDb = async (lower, upper) => {
    if (!account) {
      throw new Error("Wallet not connected");
    }
    setLoading(true);
    try {
      const res = await fetch('/api/setlimits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: account,
          lowerLimit: lower,
          upperLimit: upper
        })
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "Failed to save limits");
      }
      setLimits({ lowerLimit: lower, upperLimit: upper });
      return true;
    } finally {
      setLoading(false);
    }
  };

  // Estimate gas for ETH/POL transfer preview
  const estimateTransferGas = useCallback(async (toAddress, amountEth, toContract = false) => {
    if (!web3Instance || !account) {
      throw new Error("Wallet not connected");
    }
    const target = toContract ? contractAddress : toAddress;
    if (!web3Instance.utils.isAddress(target)) {
      throw new Error("Invalid recipient Ethereum address");
    }
    const valueWei = web3Instance.utils.toWei(amountEth.toString(), 'ether');
    const [gasLimit, gasPrice] = await Promise.all([
      web3Instance.eth.estimateGas({ from: account, to: target, value: valueWei }),
      web3Instance.eth.getGasPrice(),
    ]);
    const feeWei = BigInt(gasLimit) * BigInt(gasPrice);
    const estimatedFeeEth = web3Instance.utils.fromWei(feeWei.toString(), 'ether');
    return {
      gasLimit: gasLimit.toString(),
      gasPriceWei: gasPrice.toString(),
      estimatedFeeEth: parseFloat(estimatedFeeEth).toFixed(6),
    };
  }, [web3Instance, account]);

  // Send ETH
  const sendEth = async (toAddress, amountEth, toContract = false) => {
    if (!web3Instance || !account) {
      throw new Error("Wallet not connected");
    }
    const target = toContract ? contractAddress : toAddress;
    if (!web3Instance.utils.isAddress(target)) {
      throw new Error("Invalid recipient Ethereum address");
    }
    setLoading(true);
    try {
      const amountWei = web3Instance.utils.toWei(amountEth.toString(), 'ether');
      const txConfig = {
        from: account,
        to: target,
        value: amountWei
      };
      const tx = await web3Instance.eth.sendTransaction(txConfig);
      const txHash = tx.transactionHash || tx.hash;
      const gasUsed = BigInt(tx.gasUsed || 0);
      const effectiveGasPrice = BigInt(tx.effectiveGasPrice || 0);
      const gasFeeWei = (gasUsed * effectiveGasPrice).toString();

      recordLocalTransaction(account, chainId, {
        hash: txHash,
        from: account,
        to: target,
        valueWei: amountWei.toString(),
        gasFeeWei,
        status: tx.status === false || tx.status === 0n ? 'failed' : 'confirmed',
        timestamp: Math.floor(Date.now() / 1000),
        direction: 'OUT',
        method: toContract ? 'Contract Deposit' : 'Transfer',
      });

      await refreshData(web3Instance, account, contractInstance);
      return tx;
    } catch (err) {
      throw new Error(formatWeb3Error(err, "Transaction failed."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Web3Context.Provider value={{
      account,
      balance,
      contractBalance,
      chainId,
      network,
      networkMismatch,
      nativeSymbol,
      loading,
      nominees,
      inactivityPeriod,
      gracePeriod,
      lastActivity,
      contractOwner,
      inheritanceState,
      isPaused,
      limits,
      transactions,
      txLoading,
      txWarning,
      error,
      setError,
      contractAddress,
      connectWallet,
      disconnectWallet,
      switchNetwork,
      refreshData: () => refreshData(web3Instance, account, contractInstance),
      refreshTransactions: () => refreshTransactions(account, chainId),
      setNomineesOnChain,
      updateActivityOnChain,
      claimInheritanceOnChain,
      withdrawFromContract,
      setLimitsInDb,
      estimateTransferGas,
      sendEth
    }}>
      {children}
    </Web3Context.Provider>
  );
}

export function useWeb3() {
  const context = useContext(Web3Context);
  if (!context) {
    throw new Error("useWeb3 must be used within Web3Provider");
  }
  return context;
}
