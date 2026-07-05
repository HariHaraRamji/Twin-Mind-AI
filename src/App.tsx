import React, { useState, useEffect } from 'react';
import Nav from './components/Nav';
import ConnectedApps from './components/ConnectedApps';
import Automations from './components/Automations';
import DigitalBrain from './components/DigitalBrain';
import { Connections, GmailRule, ExecutionLog } from './types';
import { googleSignIn, logout, initAuth } from './firebase-auth';

export default function App() {
  const [activeTab, setActiveTab] = useState<'apps' | 'automations' | 'brain'>('apps');
  const [connections, setConnections] = useState<Connections>({
    gmail: { connected: false },
    drive: { connected: false },
    github: { connected: false }
  });
  const [rules, setRules] = useState<GmailRule[]>([]);
  const [logs, setLogs] = useState<ExecutionLog[]>([]);
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);

  // Initialize auth listener
  useEffect(() => {
    initAuth(
      async (user, token) => {
        // Sync token back to express backend automatically if connected
        try {
          await fetch('/api/auth/google-token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ accessToken: token, email: user.email })
          });
          fetchConnections();
        } catch (err) {
          console.error('Error syncing google token with server:', err);
        }
      },
      () => {
        // Not logged in or expired
      }
    );
  }, []);

  // Fetch initial stats
  useEffect(() => {
    fetchConnections();
    fetchRules();
    fetchLogs();

    // Setup active polling every 4 seconds for logs/connections to keep frontend completely synchronized
    const interval = setInterval(() => {
      fetchLogs();
      fetchConnections();
    }, 4000);

    return () => clearInterval(interval);
  }, []);

  const fetchConnections = async () => {
    try {
      const res = await fetch('/api/connections');
      if (res.ok) {
        const data = await res.json();
        setConnections(data);
      }
    } catch (err) {
      console.error('Failed to fetch connections:', err);
    }
  };

  const fetchRules = async () => {
    try {
      const res = await fetch('/api/rules');
      if (res.ok) {
        const data = await res.json();
        setRules(data);
      }
    } catch (err) {
      console.error('Failed to fetch rules:', err);
    }
  };

  const fetchLogs = async () => {
    try {
      const res = await fetch('/api/logs');
      if (res.ok) {
        const data = await res.json();
        setLogs(data);
      }
    } catch (err) {
      console.error('Failed to fetch logs:', err);
    }
  };

  const handleConnectGoogle = async () => {
    try {
      setGoogleAuthError(null);
      const result = await googleSignIn();
      if (result) {
        await fetch('/api/auth/google-token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            accessToken: result.accessToken,
            email: result.user.email
          })
        });
        await fetchConnections();
        await fetchLogs();
      }
    } catch (err: any) {
      console.error('Failed Google login popup:', err);
      let errMsg = 'An unexpected error occurred during Google sign-in. Please try again.';
      if (err?.code === 'auth/popup-closed-by-user' || err?.message?.includes('popup-closed-by-user')) {
        errMsg = 'The Google sign-in popup was closed before completing authentication. If you are using the embedded preview, browsers often block popup cookies/communication in cross-origin iframes. Click "Open in New Tab" below to log in successfully, or ensure popups are allowed!';
      } else if (err?.code === 'auth/cancelled-popup-request' || err?.message?.includes('cancelled-popup-request')) {
        errMsg = 'The Google sign-in request was cancelled or blocked by the browser. Click "Open in New Tab" below to run the app in a standalone tab and sign in easily, or disable your pop-up blocker.';
      } else if (err?.message) {
        errMsg = `Google Sign-in failed: ${err.message}. If using the embedded preview, try clicking "Open in New Tab" below to bypass browser iframe constraints.`;
      }
      setGoogleAuthError(errMsg);
    }
  };

  const handleConnectGithub = async (token: string, username?: string) => {
    try {
      const res = await fetch('/api/auth/github-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, username })
      });

      if (res.ok) {
        await fetchConnections();
        await fetchLogs();
      } else {
        throw new Error('Connection failed');
      }
    } catch (err) {
      alert('Failed to connect GitHub with the provided Token. Verify token credentials and retry.');
    }
  };

  const handleDisconnect = async (app: 'google' | 'github') => {
    const confirmDisc = window.confirm(`Are you sure you want to disconnect your ${app === 'google' ? 'Google' : 'GitHub'} account? Automations for this service will immediately pause.`);
    if (!confirmDisc) return;

    try {
      await fetch('/api/auth/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ app })
      });

      if (app === 'google') {
        await logout();
      }

      await fetchConnections();
      await fetchLogs();
    } catch (err) {
      console.error('Failed to disconnect:', err);
    }
  };

  const handleAddRule = async (trigger: string, template: string) => {
    try {
      const res = await fetch('/api/rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trigger, template })
      });
      if (res.ok) {
        await fetchRules();
      }
    } catch (err) {
      console.error('Failed to add rule:', err);
    }
  };

  const handleToggleRule = async (id: string, active: boolean) => {
    try {
      const res = await fetch(`/api/rules/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active })
      });
      if (res.ok) {
        await fetchRules();
      }
    } catch (err) {
      console.error('Failed to toggle rule:', err);
    }
  };

  const handleDeleteRule = async (id: string) => {
    try {
      const res = await fetch(`/api/rules/${id}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        await fetchRules();
      }
    } catch (err) {
      console.error('Failed to delete rule:', err);
    }
  };

  const handleClearLogs = async () => {
    try {
      const res = await fetch('/api/logs/clear', {
        method: 'POST'
      });
      if (res.ok) {
        setLogs([]);
      }
    } catch (err) {
      console.error('Failed to clear logs:', err);
    }
  };

  return (
    <div className="min-h-screen bg-[#050510] text-gray-100 flex flex-col font-sans">
      <Nav activeTab={activeTab} setActiveTab={setActiveTab} connections={connections} />

      <main className="flex-grow">
        {activeTab === 'apps' && (
          <ConnectedApps
            connections={connections}
            onConnectGoogle={handleConnectGoogle}
            onConnectGithub={handleConnectGithub}
            onDisconnect={handleDisconnect}
            googleAuthError={googleAuthError}
            onClearGoogleAuthError={() => setGoogleAuthError(null)}
          />
        )}

        {activeTab === 'automations' && (
          <Automations
            connections={connections}
            rules={rules}
            logs={logs}
            onAddRule={handleAddRule}
            onToggleRule={handleToggleRule}
            onDeleteRule={handleDeleteRule}
            onClearLogs={handleClearLogs}
          />
        )}

        {activeTab === 'brain' && (
          <DigitalBrain />
        )}
      </main>

      <footer className="border-t border-white/5 py-6 px-6 mt-12 bg-black/40 text-center text-xs text-gray-500 font-mono">
        <p>© 2026 TwinMind AI • Fully Autonomous Multimodal Agentic Co-pilot • Secured with Google Vault & Cloud Run</p>
      </footer>
    </div>
  );
}
