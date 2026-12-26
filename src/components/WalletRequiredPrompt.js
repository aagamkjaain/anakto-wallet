"use client";

import React from 'react';

export default function WalletRequiredPrompt({ message }) {
  return (
    <div className="glass-panel text-center" style={{ padding: '3rem 2rem', textAlign: 'center' }}>
      <p style={{ fontSize: '16px', color: 'var(--color-text-secondary)' }}>
        {message}
      </p>
    </div>
  );
}
