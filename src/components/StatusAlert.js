"use client";

import React from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info } from 'lucide-react';

const VARIANTS = {
  success: {
    bg: 'rgba(16, 185, 129, 0.1)',
    border: 'rgba(16, 185, 129, 0.25)',
    color: 'var(--color-success)',
    Icon: CheckCircle2,
  },
  error: {
    bg: 'rgba(239, 68, 68, 0.1)',
    border: 'rgba(239, 68, 68, 0.25)',
    color: 'var(--color-danger)',
    Icon: AlertCircle,
  },
  warning: {
    bg: 'rgba(245, 158, 11, 0.1)',
    border: 'rgba(245, 158, 11, 0.25)',
    color: '#fbbf24',
    Icon: AlertTriangle,
  },
  info: {
    bg: 'rgba(6, 182, 212, 0.08)',
    border: 'rgba(6, 182, 212, 0.22)',
    color: 'var(--color-secondary)',
    Icon: Info,
  },
};

export default function StatusAlert({ variant = 'info', message, children }) {
  if (!message && !children) return null;
  const style = VARIANTS[variant] || VARIANTS.info;
  const Icon = style.Icon;

  return (
    <div
      role="alert"
      aria-live="polite"
      style={{
        padding: '0.9rem 1rem',
        borderRadius: '12px',
        background: style.bg,
        border: `1px solid ${style.border}`,
        color: style.color,
        fontSize: '13px',
        display: 'flex',
        alignItems: 'flex-start',
        gap: '10px',
        lineHeight: '1.5',
      }}
    >
      <Icon size={17} style={{ flexShrink: 0, marginTop: '2px' }} />
      <div style={{ flex: 1 }}>
        {message && <div>{message}</div>}
        {children}
      </div>
    </div>
  );
}
