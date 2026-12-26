"use client";

import React, { useEffect, useState } from 'react';
import { useWeb3 } from '@/context/Web3Context';
import WalletRequiredPrompt from '@/components/WalletRequiredPrompt';
import { getExplorerAddressUrl } from '@/lib/networks';
import {
  Shield,
  ShieldCheck,
  ShieldAlert,
  Clock,
  Users,
  Sliders,
  ExternalLink,
  AlertTriangle,
  Info,
  PauseCircle
} from 'lucide-react';

const STATE_META = {
  0: {
    label: 'ACTIVE',
    description: 'Owner activity is within the normal window. Inheritance claims are locked.',
    color: 'var(--color-success)',
    bg: 'rgba(16, 185, 129, 0.12)',
    border: 'rgba(16, 185, 129, 0.3)',
  },
  1: {
    label: 'WARNING',
    description: '80%+ of the inactivity period has elapsed. Owner should verify activity soon.',
    color: '#fbbf24',
    bg: 'rgba(245, 158, 11, 0.12)',
    border: 'rgba(245, 158, 11, 0.3)',
  },
  2: {
    label: 'GRACE_PERIOD',
    description: 'Inactivity threshold reached. Grace period is active; claims remain locked.',
    color: '#fb923c',
    bg: 'rgba(249, 115, 22, 0.12)',
    border: 'rgba(249, 115, 22, 0.3)',
  },
  3: {
    label: 'CLAIMABLE',
    description: 'Inactivity and grace periods have elapsed. Registered beneficiaries may claim.',
    color: 'var(--color-danger)',
    bg: 'rgba(239, 68, 68, 0.12)',
    border: 'rgba(239, 68, 68, 0.3)',
  },
  4: {
    label: 'COMPLETED',
    description: 'All beneficiary shares for the current round have been claimed.',
    color: 'var(--color-secondary)',
    bg: 'rgba(6, 182, 212, 0.12)',
    border: 'rgba(6, 182, 212, 0.3)',
  },
};

function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return 'Not configured';
  const days = seconds / 86400;
  if (days >= 1) return `${days.toFixed(1)} days (${seconds.toLocaleString()}s)`;
  const hours = seconds / 3600;
  if (hours >= 1) return `${hours.toFixed(1)} hours (${seconds.toLocaleString()}s)`;
  return `${seconds} seconds`;
}

function formatTimestamp(sec) {
  if (!sec) return 'Not recorded';
  return `${new Date(sec * 1000).toLocaleString()} (Unix: ${sec})`;
}

export default function SecurityTab() {
  const {
    account,
    chainId,
    network,
    networkMismatch,
    nativeSymbol,
    contractAddress,
    contractOwner,
    nominees,
    inactivityPeriod,
    gracePeriod,
    lastActivity,
    inheritanceState,
    isPaused,
    limits,
  } = useWeb3();

  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const timer = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!account) {
    return (
      <WalletRequiredPrompt message="Please connect your MetaMask wallet to inspect the Security Dashboard." />
    );
  }

  // Derive fallback state if connected to an older contract without getInheritanceState()
  const effectiveGrace = gracePeriod || 0;
  let resolvedState = inheritanceState;
  if (resolvedState === null || resolvedState === undefined) {
    if (!lastActivity || !inactivityPeriod || !nominees || nominees.length === 0) {
      resolvedState = 0;
    } else {
      const elapsed = Math.max(0, nowSec - lastActivity);
      const warningStart = Math.floor(inactivityPeriod * 0.8);
      if (elapsed < warningStart) resolvedState = 0;
      else if (elapsed < inactivityPeriod) resolvedState = 1;
      else if (elapsed < inactivityPeriod + effectiveGrace) resolvedState = 2;
      else resolvedState = 3;
    }
  }

  const stateMeta = STATE_META[resolvedState] || STATE_META[0];
  const inactivityDeadline = lastActivity && inactivityPeriod ? lastActivity + inactivityPeriod : 0;
  const finalClaimDeadline =
    inactivityDeadline ? inactivityDeadline + effectiveGrace : 0;

  let graceStatusText = 'Not configured';
  if (inactivityDeadline) {
    if (effectiveGrace === 0) {
      graceStatusText = 'No grace period configured on this contract';
    } else if (nowSec < inactivityDeadline) {
      graceStatusText = `Upcoming (starts after inactivity deadline; ${formatDuration(effectiveGrace)})`;
    } else if (nowSec < finalClaimDeadline) {
      const remaining = finalClaimDeadline - nowSec;
      graceStatusText = `Active now (${Math.ceil(remaining / 60)} min remaining)`;
    } else {
      graceStatusText = 'Elapsed';
    }
  }

  const isOwner =
    contractOwner && account.toLowerCase() === contractOwner.toLowerCase();
  const isRegisteredNominee =
    Array.isArray(nominees) &&
    nominees.some((n) => n.toLowerCase() === account.toLowerCase());

  const roleLabel = isOwner
    ? 'Contract Owner'
    : isRegisteredNominee
      ? 'Registered Beneficiary'
      : 'External Account';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
      {/* INHERITANCE STATE BANNER */}
      <div
        className="glass-panel"
        style={{
          borderColor: stateMeta.border,
          background: stateMeta.bg,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          {resolvedState >= 3 ? (
            <ShieldAlert size={32} color={stateMeta.color} />
          ) : (
            <ShieldCheck size={32} color={stateMeta.color} />
          )}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--color-text-secondary)', fontWeight: '600' }}>
                Inheritance Status
              </span>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: '700',
                  padding: '3px 10px',
                  borderRadius: '999px',
                  background: stateMeta.bg,
                  border: `1px solid ${stateMeta.border}`,
                  color: stateMeta.color,
                }}
              >
                {stateMeta.label}
              </span>
              {isPaused && (
                <span
                  style={{
                    fontSize: '12px',
                    fontWeight: '700',
                    padding: '3px 10px',
                    borderRadius: '999px',
                    background: 'rgba(239, 68, 68, 0.15)',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    color: 'var(--color-danger)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <PauseCircle size={12} /> PAUSED
                </span>
              )}
            </div>
            <p style={{ margin: '6px 0 0 0', fontSize: '14px', color: 'white' }}>
              {stateMeta.description}
            </p>
          </div>
        </div>

        {/* STATE MACHINE STEPPER */}
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {[0, 1, 2, 3, 4].map((idx) => {
            const meta = STATE_META[idx];
            const isCurrent = idx === resolvedState;
            return (
              <span
                key={idx}
                style={{
                  fontSize: '11px',
                  fontWeight: isCurrent ? '700' : '500',
                  padding: '4px 8px',
                  borderRadius: '8px',
                  border: `1px solid ${isCurrent ? meta.border : 'rgba(255,255,255,0.08)'}`,
                  background: isCurrent ? meta.bg : 'rgba(255,255,255,0.02)',
                  color: isCurrent ? meta.color : 'var(--color-text-muted)',
                }}
              >
                {meta.label}
              </span>
            );
          })}
        </div>
      </div>

      {/* IDENTITY & NETWORK GRID */}
      <div className="grid-cols-2">
        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h3 style={{ fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Shield size={18} color="var(--color-primary)" />
            Wallet & Network Identity
          </h3>
          <div style={{ fontSize: '13px', color: 'var(--color-text-secondary)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div>
              <strong>Connected Wallet ({roleLabel}):</strong>
              <div style={{ fontFamily: 'monospace', color: 'white', wordBreak: 'break-all', marginTop: '2px' }}>
                {account}
              </div>
            </div>
            <div>
              <strong>Current Network:</strong>
              <div style={{ color: networkMismatch ? '#fbbf24' : 'white', marginTop: '2px' }}>
                {network || 'Unknown'} {chainId ? `(Chain ID: ${chainId})` : ''}
                {networkMismatch && ' — Unsupported / Mismatched Network'}
              </div>
            </div>
            <div>
              <strong>Contract Address:</strong>
              <div style={{ fontFamily: 'monospace', color: 'white', wordBreak: 'break-all', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span>{contractAddress}</span>
                <a
                  href={getExplorerAddressUrl(chainId, contractAddress)}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--color-secondary)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontFamily: 'var(--font-sans)', fontSize: '12px' }}
                >
                  Explorer <ExternalLink size={12} />
                </a>
              </div>
            </div>
            <div>
              <strong>Contract Owner Address:</strong>
              <div style={{ fontFamily: 'monospace', color: 'white', wordBreak: 'break-all', marginTop: '2px' }}>
                {contractOwner || 'Unavailable on current network'}
              </div>
            </div>
          </div>
        </div>

        {/* TIMELINE & DEADLINES */}
        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h3 style={{ fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Clock size={18} color="var(--color-secondary)" />
            Deadlines & Grace Period
          </h3>
          <div style={{ fontSize: '13px', color: 'var(--color-text-secondary)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div>
              <strong>Inactivity Duration:</strong>
              <div style={{ color: 'white', marginTop: '2px' }}>{formatDuration(inactivityPeriod)}</div>
            </div>
            <div>
              <strong>Last Activity Timestamp:</strong>
              <div style={{ color: 'white', marginTop: '2px' }}>{formatTimestamp(lastActivity)}</div>
            </div>
            <div>
              <strong>Next Deadline (Inactivity Threshold):</strong>
              <div style={{ color: 'white', marginTop: '2px' }}>{formatTimestamp(inactivityDeadline)}</div>
            </div>
            <div>
              <strong>Final Claimable Deadline (After Grace):</strong>
              <div style={{ color: 'white', marginTop: '2px' }}>{formatTimestamp(finalClaimDeadline)}</div>
            </div>
            <div>
              <strong>Grace-Period Status:</strong>
              <div style={{ color: 'white', marginTop: '2px' }}>{graceStatusText}</div>
            </div>
          </div>
        </div>
      </div>

      {/* BENEFICIARIES & LIMITS GRID */}
      <div className="grid-cols-2">
        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h3 style={{ fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Users size={18} color="var(--color-primary)" />
            Registered Beneficiaries ({nominees ? nominees.length : 0} / 5)
          </h3>
          {nominees && nominees.length > 0 ? (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {nominees.map((addr, idx) => (
                <li
                  key={addr}
                  style={{
                    fontFamily: 'monospace',
                    fontSize: '12px',
                    color: 'white',
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.06)',
                    padding: '8px 12px',
                    borderRadius: '10px',
                    wordBreak: 'break-all',
                  }}
                >
                  {idx + 1}. {addr}
                  {addr.toLowerCase() === account.toLowerCase() ? ' (You)' : ''}
                </li>
              ))}
            </ul>
          ) : (
            <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', margin: 0 }}>
              No beneficiaries registered on-chain.
            </p>
          )}
        </div>

        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h3 style={{ fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sliders size={18} color="var(--color-secondary)" />
            Transaction Limit Configuration
          </h3>
          <div style={{ fontSize: '13px', color: 'var(--color-text-secondary)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div>
              <strong>Lower Limit (Warning & Confirmation):</strong>
              <div style={{ color: 'white', marginTop: '2px' }}>
                {limits?.lowerLimit !== null && limits?.lowerLimit !== undefined
                  ? `${limits.lowerLimit} ${nativeSymbol}`
                  : 'Not set'}
              </div>
            </div>
            <div>
              <strong>Upper Limit (UI Send Block):</strong>
              <div style={{ color: 'white', marginTop: '2px' }}>
                {limits?.upperLimit !== null && limits?.upperLimit !== undefined
                  ? `${limits.upperLimit} ${nativeSymbol}`
                  : 'Not set'}
              </div>
            </div>
            <div
              style={{
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(245, 158, 11, 0.08)',
                border: '1px solid rgba(245, 158, 11, 0.2)',
                color: '#fde68a',
                fontSize: '12px',
                display: 'flex',
                gap: '8px',
                alignItems: 'flex-start',
              }}
            >
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>
                Spending limits are stored in local SQLite and enforced in this UI only. They do not restrict direct transactions signed outside this application.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* HONEST SECURITY ASSUMPTIONS & LIMITATIONS */}
      <div
        className="glass-panel"
        style={{
          background: 'rgba(255, 255, 255, 0.02)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          gap: '12px',
          alignItems: 'flex-start',
        }}
      >
        <Info size={20} color="var(--color-secondary)" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div style={{ fontSize: '13px', color: 'var(--color-text-secondary)', lineHeight: '1.55' }}>
          <strong style={{ color: 'white' }}>Security Scope & Limitations:</strong>{' '}
          On-chain inactivity is only a time-based heuristic and does not verify real-world death or incapacity. State transitions rely on block timestamps, and this contract has not undergone an independent third-party mainnet security audit.
        </div>
      </div>
    </div>
  );
}
