"use client";

import React, { useState } from 'react';
import { useWeb3 } from '@/context/Web3Context';
import { 
  LayoutDashboard, 
  ArrowUpRight, 
  ArrowDownLeft, 
  Sliders, 
  Users, 
  Info, 
  LogOut, 
  Wallet,
  Globe,
  AlertTriangle,
  ShieldCheck,
  Menu,
  X
} from 'lucide-react';

// Import Tab Components
import DashboardTab from '@/components/DashboardTab';
import SendTab from '@/components/SendTab';
import ReceiveTab from '@/components/ReceiveTab';
import LimitsTab from '@/components/LimitsTab';
import BeneficiaryTab from '@/components/BeneficiaryTab';
import SecurityTab from '@/components/SecurityTab';
import AboutTab from '@/components/AboutTab';

export default function Home() {
  const {
    account,
    network,
    networkMismatch,
    connectWallet,
    disconnectWallet,
    switchNetwork,
    loading
  } = useWeb3();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isLoggedOut, setIsLoggedOut] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'deposit', label: 'Send / Deposit', icon: ArrowUpRight },
    { id: 'receive', label: 'Receive', icon: ArrowDownLeft },
    { id: 'setlimit', label: 'Set Limit', icon: Sliders },
    { id: 'beneficiary', label: 'Beneficiary', icon: Users },
    { id: 'security', label: 'Security', icon: ShieldCheck },
  ];

  const handleLogout = () => {
    disconnectWallet();
    setIsLoggedOut(true);
  };

  const handleGoBack = () => {
    setIsLoggedOut(false);
    setActiveTab('dashboard');
  };

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
  };

  if (isLoggedOut) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', padding: '1.5rem' }}>
        <div className="glass-panel" style={{ textAlign: 'center', padding: '2.5rem', width: '100%', maxWidth: '460px' }}>
          <LogOut size={56} style={{ margin: '0 auto 1.25rem', color: 'var(--color-primary)' }} />
          <h2 style={{ fontSize: '1.75rem', marginBottom: '0.75rem' }}>Wallet Disconnected</h2>
          <p style={{ marginBottom: '2rem', fontSize: '14px' }}>
            You have disconnected your wallet session. Reconnect to resume managing assets and inheritance settings.
          </p>
          <button className="btn-primary" onClick={handleGoBack}>
            Reconnect Wallet
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {mobileMenuOpen && (
        <div
          className="sidebar-overlay open"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* SIDEBAR */}
      <aside className={`app-sidebar ${mobileMenuOpen ? 'open' : ''}`} aria-label="Primary Navigation">
        {/* BRAND LOGO */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2.5rem', paddingLeft: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              background: 'linear-gradient(135deg, var(--color-primary), var(--color-secondary))',
              borderRadius: '12px',
              width: '38px',
              height: '38px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Wallet size={20} color="white" />
            </div>
            <h1 style={{ fontSize: '1.6rem', margin: 0 }}>ANAKTO</h1>
          </div>
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        {/* SIDEBAR NAVIGATION */}
        <nav style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {menuItems.map((item) => {
            const IconComponent = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleSelectTab(item.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: '14px',
                  border: 'none',
                  background: isActive
                    ? 'rgba(168, 85, 247, 0.14)'
                    : 'transparent',
                  borderLeft: isActive ? '3px solid var(--color-primary)' : '3px solid transparent',
                  color: isActive ? 'white' : 'var(--color-text-secondary)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontSize: '14px',
                  fontWeight: isActive ? '600' : '500',
                  transition: 'background 0.2s ease, color 0.2s ease'
                }}
              >
                <IconComponent
                  size={18}
                  color={isActive ? 'var(--color-primary)' : 'var(--color-text-secondary)'}
                />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* BOTTOM BUTTONS */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '1.25rem' }}>
          <button
            type="button"
            aria-current={activeTab === 'aboutus' ? 'page' : undefined}
            onClick={() => handleSelectTab('aboutus')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              width: '100%',
              padding: '11px 14px',
              borderRadius: '14px',
              border: 'none',
              background: activeTab === 'aboutus' ? 'rgba(255, 255, 255, 0.06)' : 'transparent',
              color: activeTab === 'aboutus' ? 'white' : 'var(--color-text-secondary)',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: activeTab === 'aboutus' ? '600' : '500',
              transition: 'background 0.2s ease'
            }}
          >
            <Info size={18} />
            About Us
          </button>

          <button
            type="button"
            onClick={handleLogout}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              width: '100%',
              padding: '11px 14px',
              borderRadius: '14px',
              border: 'none',
              background: 'transparent',
              color: 'var(--color-danger)',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: '500',
              transition: 'background 0.2s ease'
            }}
          >
            <LogOut size={18} />
            Disconnect
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <main className="app-main">
        {/* HEADER BAR */}
        <header style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          borderBottom: '1px solid rgba(255, 255, 255, 0.07)',
          paddingBottom: '1.25rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              <Menu size={20} />
            </button>
            <div>
              <span style={{ fontSize: '11px', fontWeight: '600', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--color-primary)' }}>
                Dead Man&apos;s Switch Vault
              </span>
              <h2 style={{ margin: '2px 0 0 0', fontSize: '1.5rem', fontFamily: 'var(--font-sans)', fontWeight: '700' }}>
                {activeTab === 'dashboard' && 'Overview'}
                {activeTab === 'deposit' && 'Send & Deposit'}
                {activeTab === 'receive' && 'Receive Assets'}
                {activeTab === 'setlimit' && 'Spending Limits'}
                {activeTab === 'beneficiary' && 'Nominees & Switch Settings'}
                {activeTab === 'security' && 'Security Dashboard'}
                {activeTab === 'aboutus' && 'About the Creators'}
              </h2>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            {account && (
              <div className="status-badge" style={networkMismatch ? { borderColor: 'rgba(245, 158, 11, 0.4)' } : undefined}>
                <Globe size={14} color={networkMismatch ? '#fbbf24' : 'var(--color-text-secondary)'} />
                <span>{network || "Ethereum"}</span>
                <span className={`status-dot ${networkMismatch ? 'warning' : 'active'}`}></span>
              </div>
            )}

            {account ? (
              <div
                aria-label="Connected wallet address"
                style={{
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  padding: '8px 16px',
                  borderRadius: '999px',
                  fontSize: '13px',
                  color: 'white',
                  fontWeight: '600',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <span className="status-dot active" aria-hidden="true"></span>
                <span>{account.substring(0, 6)}...{account.substring(account.length - 4)}</span>
              </div>
            ) : (
              <button type="button" className="btn-primary" onClick={connectWallet} disabled={loading}>
                {loading ? 'Connecting...' : 'Connect MetaMask'}
              </button>
            )}
          </div>
        </header>

        {/* NETWORK MISMATCH BANNER */}
        {account && networkMismatch && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
            padding: '1rem 1.25rem',
            borderRadius: '16px',
            background: 'rgba(245, 158, 11, 0.1)',
            border: '1px solid rgba(245, 158, 11, 0.3)',
            color: '#fde68a'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px' }}>
              <AlertTriangle size={18} color="#fbbf24" style={{ flexShrink: 0 }} />
              <span>
                <strong>Network Mismatch:</strong> {network} is not a supported network. Switch to a supported testnet:
              </span>
            </div>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => switchNetwork(11155111)}
                disabled={loading}
                style={{ padding: '8px 14px', fontSize: '13px' }}
              >
                Switch to Sepolia
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => switchNetwork(80002)}
                disabled={loading}
                style={{ padding: '8px 14px', fontSize: '13px' }}
              >
                Switch to Polygon Amoy
              </button>
            </div>
          </div>
        )}

        {/* TAB VIEWS */}
        <div style={{ flex: 1 }}>
          {activeTab === 'dashboard' && <DashboardTab />}
          {activeTab === 'deposit' && <SendTab />}
          {activeTab === 'receive' && <ReceiveTab />}
          {activeTab === 'setlimit' && <LimitsTab />}
          {activeTab === 'beneficiary' && <BeneficiaryTab />}
          {activeTab === 'security' && <SecurityTab />}
          {activeTab === 'aboutus' && <AboutTab />}
        </div>
      </main>
    </div>
  );
}
