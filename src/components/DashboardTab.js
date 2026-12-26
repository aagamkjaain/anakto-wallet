"use client";

import React, { useEffect, useState } from 'react';
import { useWeb3 } from '@/context/Web3Context';
import { getExplorerTxUrl } from '@/lib/networks';
import {
  ShieldCheck,
  ShieldAlert,
  Zap,
  Clock,
  Coins,
  Compass,
  ArrowUpRight,
  ArrowDownLeft,
  RefreshCw,
  ExternalLink,
  History
} from 'lucide-react';
import Web3 from 'web3';

export default function DashboardTab() {
  const {
    account,
    balance,
    contractBalance,
    chainId,
    nativeSymbol,
    lastActivity,
    inactivityPeriod,
    contractAddress,
    transactions,
    txLoading,
    txWarning,
    refreshTransactions,
    connectWallet,
    updateActivityOnChain,
    claimInheritanceOnChain,
    loading,
    error
  } = useWeb3();

  const [timeLeftStr, setTimeLeftStr] = useState("Calculating...");
  const [percentLeft, setPercentLeft] = useState(100);
  const [isTriggered, setIsTriggered] = useState(false);

  const isConfigured = Boolean(lastActivity && inactivityPeriod);

  // Update timer remaining
  useEffect(() => {
    if (!isConfigured) return;

    const updateTimer = () => {
      const nowSeconds = Math.floor(Date.now() / 1000);
      const triggerTime = lastActivity + inactivityPeriod;
      const secondsLeft = triggerTime - nowSeconds;

      if (secondsLeft <= 0) {
        setTimeLeftStr("Triggerable / Inactive");
        setPercentLeft(0);
        setIsTriggered(true);
      } else {
        setIsTriggered(false);
        const days = Math.floor(secondsLeft / (24 * 3600));
        const hours = Math.floor((secondsLeft % (24 * 3600)) / 3600);
        const minutes = Math.floor((secondsLeft % 3600) / 60);
        const seconds = secondsLeft % 60;

        setTimeLeftStr(`${days}d ${hours}h ${minutes}m ${seconds}s`);
        
        const pct = Math.max(0, Math.min(100, (secondsLeft / inactivityPeriod) * 100));
        setPercentLeft(pct);
      }
    };

    const initialTimer = setTimeout(updateTimer, 0);
    const interval = setInterval(updateTimer, 1000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [isConfigured, lastActivity, inactivityPeriod]);

  const displayTimeLeft = isConfigured ? timeLeftStr : "N/A (Contract not configured)";
  const displayPercentLeft = isConfigured ? percentLeft : 100;

  const handlePing = async () => {
    try {
      await updateActivityOnChain();
      alert("Activity verified! The Dead Man's Switch timer has been reset.");
    } catch (e) {
      alert("Failed to update activity: " + e.message);
    }
  };

  const handleClaim = async () => {
    try {
      await claimInheritanceOnChain();
      alert("Inheritance funds distributed to configured nominees!");
    } catch (e) {
      alert("Failed to claim inheritance: " + e.message);
    }
  };

  const formatPeriod = (seconds) => {
    if (!seconds) return "Not configured";
    const days = seconds / (24 * 3600);
    if (days >= 30) {
      return `${(days / 30).toFixed(1)} Months`;
    }
    if (days >= 1) {
      return `${days.toFixed(1)} Days`;
    }
    return `${Math.max(1, Math.round(seconds / 3600))} Hours`;
  };

  const formatTimestamp = (sec) => {
    if (!sec) return "Never";
    return new Date(sec * 1000).toLocaleString();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      
      {/* WALLET CONNECT PROMPT IF NOT CONNECTED */}
      {!account && (
        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '4rem 2rem' }}>
          <Compass size={64} style={{ color: 'var(--color-primary)', marginBottom: '1.5rem' }} />
          <h2 style={{ fontSize: '2rem', marginBottom: '1rem' }}>CONNECT YOUR WALLET</h2>
          <p style={{ color: 'var(--color-text-secondary)', maxWidth: '500px', marginBottom: '2.5rem' }}>
            Connect your MetaMask wallet to view your balances, manage spending limits, configure your inheritance beneficiaries, and check the Dead Man&apos;s Switch activity status.
          </p>
          <button className="btn-primary" onClick={connectWallet}>
            Connect MetaMask
          </button>
          {error && (
            <div style={{
              marginTop: '1.5rem',
              padding: '0.8rem 1.5rem',
              borderRadius: '12px',
              background: 'rgba(239, 68, 68, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.2)',
              color: 'var(--color-danger)',
              fontSize: '14px',
              fontWeight: '500'
            }}>
              {error}
            </div>
          )}
        </div>
      )}

      {/* METRIC CARD GRID */}
      {account && (
        <>
          <div className="grid-cols-2">
            {/* CARD 1: WALLET METRICS */}
            <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '220px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Personal Wallet
                  </span>
                  <h3 style={{ fontSize: '1.8rem', margin: '8px 0 0 0', display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Coins size={28} color="var(--color-primary)" />
                    {balance} {nativeSymbol}
                  </h3>
                </div>
                <div style={{
                  background: 'rgba(168, 85, 247, 0.1)',
                  borderRadius: '12px',
                  padding: '8px',
                  color: 'var(--color-primary)'
                }}>
                  <Zap size={20} />
                </div>
              </div>
              <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.05)', paddingTop: '1rem', marginTop: '1.5rem' }}>
                <p style={{ fontSize: '13px', color: 'var(--color-text-secondary)', wordBreak: 'break-all' }}>
                  <strong>Connected Address:</strong><br />
                  {account}
                </p>
              </div>
            </div>

            {/* CARD 2: CONTRACT WALLET METRICS */}
            <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '220px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Inheritance Smart Contract
                  </span>
                  <h3 style={{ fontSize: '1.8rem', margin: '8px 0 0 0', display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <ShieldCheck size={28} color="var(--color-secondary)" />
                    {contractBalance} {nativeSymbol}
                  </h3>
                </div>
                <div style={{
                  background: 'rgba(6, 182, 212, 0.1)',
                  borderRadius: '12px',
                  padding: '8px',
                  color: 'var(--color-secondary)'
                }}>
                  <ShieldCheck size={20} />
                </div>
              </div>
              <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.05)', paddingTop: '1rem', marginTop: '1.5rem' }}>
                <p style={{ fontSize: '13px', color: 'var(--color-text-secondary)', wordBreak: 'break-all' }}>
                  <strong>Contract Wallet Address:</strong><br />
                  {contractAddress}
                </p>
              </div>
            </div>
          </div>

          {/* DEAD MAN'S SWITCH MONITOR */}
          <div className="glass-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
              <div>
                <h3 style={{ fontSize: '1.4rem', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Clock size={22} color="var(--color-primary)" />
                  Dead Man&apos;s Switch Timer
                </h3>
                <p style={{ color: 'var(--color-text-secondary)' }}>
                  Keeps check of your account activity. If no transactions are detected for the configured period, beneficiaries can claim contract funds.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 12px', borderRadius: '12px', background: isTriggered ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)' }}>
                  {isTriggered ? (
                    <>
                      <ShieldAlert size={16} color="var(--color-danger)" />
                      <span style={{ fontSize: '13px', color: 'var(--color-danger)', fontWeight: '600' }}>INACTIVE</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={16} color="var(--color-success)" />
                      <span style={{ fontSize: '13px', color: 'var(--color-success)', fontWeight: '600' }}>MONITORED ACTIVE</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* COUNTDOWN TIMER & PROGRESS BAR */}
            {inactivityPeriod > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '2rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', fontWeight: '500' }}>
                  <span style={{ color: 'var(--color-text-secondary)' }}>Time remaining until switch trigger:</span>
                  <span style={{ color: isTriggered ? 'var(--color-danger)' : 'white', fontFamily: 'monospace', fontWeight: '700', fontSize: '16px' }}>{displayTimeLeft}</span>
                </div>
                
                {/* PROGRESS CONTAINER */}
                <div style={{
                  height: '14px',
                  width: '100%',
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderRadius: '10px',
                  overflow: 'hidden',
                  position: 'relative'
                }}>
                  <div style={{
                    height: '100%',
                    width: `${displayPercentLeft}%`,
                    background: displayPercentLeft < 20 
                      ? 'linear-gradient(90deg, #ef4444, #f43f5e)' 
                      : displayPercentLeft < 50
                        ? 'linear-gradient(90deg, #f59e0b, #eab308)'
                        : 'linear-gradient(90deg, var(--color-primary), var(--color-secondary))',
                    borderRadius: '10px',
                    transition: 'width 1s linear',
                    boxShadow: '0 0 10px rgba(168, 85, 247, 0.2)'
                  }}></div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  <span>Last Activity: {formatTimestamp(lastActivity)}</span>
                  <span>Inactivity Limit: {formatPeriod(inactivityPeriod)}</span>
                </div>
              </div>
            ) : (
              <div style={{ padding: '1.5rem', background: 'rgba(255,255,255,0.02)', border: '1px dashed rgba(255,255,255,0.06)', borderRadius: '16px', marginBottom: '2rem', textAlign: 'center' }}>
                <p style={{ fontSize: '14px', color: 'var(--color-text-muted)' }}>
                  The contract details cannot be fetched, or the contract is not initialized. Go to the <strong>Beneficiary</strong> tab to configure nominees and start monitoring.
                </p>
              </div>
            )}

            {/* PING / CLAIM BUTTONS */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', flexWrap: 'wrap' }}>
              {isTriggered && parseFloat(contractBalance) > 0 && (
                <button
                  className="btn-secondary"
                  onClick={handleClaim}
                  disabled={loading}
                  style={{ minWidth: '200px', justifyContent: 'center' }}
                >
                  {loading ? "Processing..." : "Claim Inheritance Funds"}
                </button>
              )}
              <button 
                className="btn-primary" 
                onClick={handlePing}
                disabled={loading || isTriggered}
                style={{ minWidth: '180px', justifyContent: 'center' }}
              >
                {loading ? "Ping in progress..." : "Verify Activity (Ping)"}
              </button>
            </div>
          </div>

          {/* TRANSACTION HISTORY */}
          <div className="glass-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
              <div>
                <h3 style={{ fontSize: '1.35rem', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <History size={20} color="var(--color-secondary)" />
                  Transaction History
                </h3>
                <p style={{ color: 'var(--color-text-secondary)', fontSize: '13px' }}>
                  Incoming and outgoing transfers with status, gas fees, and explorer links.
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={refreshTransactions}
                disabled={txLoading}
                style={{ padding: '8px 14px', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <RefreshCw size={14} />
                {txLoading ? "Refreshing..." : "Refresh"}
              </button>
            </div>

            {txWarning && (
              <div style={{
                marginBottom: '1rem',
                padding: '0.75rem 1rem',
                borderRadius: '10px',
                background: 'rgba(245, 158, 11, 0.08)',
                border: '1px solid rgba(245, 158, 11, 0.2)',
                color: '#fde68a',
                fontSize: '12px'
              }}>
                {txWarning}
              </div>
            )}

            {transactions.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-muted)', fontSize: '14px', background: 'rgba(255,255,255,0.02)', borderRadius: '14px' }}>
                {txLoading ? "Loading transactions..." : "No transactions found for this account on the active network."}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {transactions.map((tx) => {
                  const isIncoming = tx.direction === 'IN';
                  const amountEth = tx.valueWei
                    ? parseFloat(Web3.utils.fromWei(tx.valueWei.toString(), 'ether')).toFixed(4)
                    : '0.0000';
                  const gasFeeEth = tx.gasFeeWei && tx.gasFeeWei !== '0'
                    ? parseFloat(Web3.utils.fromWei(tx.gasFeeWei.toString(), 'ether')).toFixed(6)
                    : '0';

                  return (
                    <div
                      key={tx.hash}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '12px',
                        padding: '14px 16px',
                        borderRadius: '14px',
                        background: 'rgba(255, 255, 255, 0.025)',
                        border: '1px solid rgba(255, 255, 255, 0.06)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '10px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: isIncoming ? 'rgba(16, 185, 129, 0.12)' : 'rgba(168, 85, 247, 0.12)',
                          color: isIncoming ? 'var(--color-success)' : 'var(--color-primary)'
                        }}>
                          {isIncoming ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
                        </div>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: '600', fontSize: '14px', color: 'white' }}>
                              {tx.direction} • {tx.method || 'Transfer'}
                            </span>
                            <span style={{
                              fontSize: '11px',
                              padding: '2px 8px',
                              borderRadius: '999px',
                              fontWeight: '600',
                              textTransform: 'uppercase',
                              background: tx.status === 'confirmed'
                                ? 'rgba(16, 185, 129, 0.12)'
                                : tx.status === 'failed'
                                  ? 'rgba(239, 68, 68, 0.12)'
                                  : 'rgba(245, 158, 11, 0.12)',
                              color: tx.status === 'confirmed'
                                ? 'var(--color-success)'
                                : tx.status === 'failed'
                                  ? 'var(--color-danger)'
                                  : '#fbbf24'
                            }}>
                              {tx.status}
                            </span>
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', fontFamily: 'monospace', marginTop: '4px' }}>
                            {tx.hash.substring(0, 10)}...{tx.hash.substring(tx.hash.length - 8)}
                            {tx.timestamp ? ` • ${formatTimestamp(tx.timestamp)}` : ''}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontWeight: '700', fontSize: '14px', color: isIncoming ? 'var(--color-success)' : 'white' }}>
                            {isIncoming ? '+' : '-'}{amountEth} {nativeSymbol}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                            Gas: {gasFeeEth} {nativeSymbol}
                          </div>
                        </div>
                        <a
                          href={getExplorerTxUrl(chainId, tx.hash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="View on block explorer"
                          style={{ color: 'var(--color-secondary)', display: 'inline-flex', alignItems: 'center' }}
                        >
                          <ExternalLink size={16} />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
