import React, { useState } from 'react';
import { Mail, Github, HardDrive, Key, CheckCircle, XCircle, AlertTriangle, HelpCircle, ArrowRight, ShieldCheck } from 'lucide-react';
import { Connections } from '../types';
import { motion } from 'motion/react';

interface ConnectedAppsProps {
  connections: Connections;
  onConnectGoogle: () => void;
  onConnectGithub: (token: string, username?: string) => void;
  onDisconnect: (app: 'google' | 'github') => void;
  googleAuthError?: string | null;
  onClearGoogleAuthError?: () => void;
}

export default function ConnectedApps({
  connections,
  onConnectGoogle,
  onConnectGithub,
  onDisconnect,
  googleAuthError,
  onClearGoogleAuthError,
}: ConnectedAppsProps) {
  const [githubToken, setGithubToken] = useState('');
  const [githubUser, setGithubUser] = useState('');
  const [showGithubForm, setShowGithubForm] = useState(false);
  const [isSubmittingGithub, setIsSubmittingGithub] = useState(false);

  const handleConnectGithub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!githubToken.trim()) return;

    setIsSubmittingGithub(true);
    try {
      await onConnectGithub(githubToken, githubUser || undefined);
      setGithubToken('');
      setGithubUser('');
      setShowGithubForm(false);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmittingGithub(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      {/* Page Title */}
      <div className="mb-12">
        <h2 className="font-display text-3xl font-bold tracking-tight text-white md:text-4xl">
          Connected <span className="bg-gradient-to-r from-cyan-400 to-purple-500 bg-clip-text text-transparent">Applications</span>
        </h2>
        <p className="mt-2 text-gray-400">
          Authorize agents to access your tools and coordinate complex multi-app automations safely with permission.
        </p>
      </div>

      {/* Google Authentication Iframe Helper Banner */}
      {googleAuthError && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 p-5 bg-amber-500/10 border border-amber-500/20 rounded-3xl text-amber-200 flex items-start gap-4 text-sm relative overflow-hidden shadow-lg"
        >
          {/* Subtle glow */}
          <div className="absolute -top-10 -right-10 h-24 w-24 rounded-full bg-amber-500/10 blur-xl pointer-events-none" />

          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5 animate-pulse" />
          <div className="flex-1">
            <span className="font-semibold text-white block mb-1">Google Connection Hint (Browser Iframe Constraint)</span>
            <p className="leading-relaxed text-amber-200/90">{googleAuthError}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                onClick={onConnectGoogle}
                className="text-xs font-semibold bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 px-3.5 py-1.5 rounded-xl border border-amber-500/30 transition cursor-pointer"
              >
                Retry Sign In
              </button>
              <button
                onClick={() => window.open(window.location.href, '_blank')}
                className="text-xs font-semibold bg-white/10 hover:bg-white/15 text-white px-3.5 py-1.5 rounded-xl border border-white/10 transition cursor-pointer flex items-center gap-1"
              >
                Open in New Tab <ArrowRight className="h-3.5 w-3.5" />
              </button>
              {onClearGoogleAuthError && (
                <button
                  onClick={onClearGoogleAuthError}
                  className="text-xs font-medium text-amber-400 hover:text-amber-300 px-2 py-1.5 transition cursor-pointer"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* Connection Cards Grid */}
      <div className="grid gap-6 md:grid-cols-3">
        {/* Gmail Connection Card */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className={`glass-panel rounded-3xl p-6 relative overflow-hidden flex flex-col justify-between min-h-[340px] transition-all duration-300 ${
            connections.gmail.connected ? 'neon-border-blue' : 'hover:border-white/10'
          }`}
        >
          {/* Ambient Glow */}
          <div className="absolute -top-10 -right-10 h-32 w-32 rounded-full bg-cyan-500/10 blur-2xl pointer-events-none" />

          <div>
            <div className="flex justify-between items-start mb-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-500/10 border border-cyan-500/20">
                <Mail className="h-6 w-6 text-cyan-400" />
              </div>
              <span
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono border ${
                  connections.gmail.connected
                    ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'
                    : 'bg-white/5 text-gray-400 border-white/5'
                }`}
              >
                {connections.gmail.connected ? (
                  <>
                    <CheckCircle className="h-3 w-3" /> Connected
                  </>
                ) : (
                  <>
                    <XCircle className="h-3 w-3" /> Inactive
                  </>
                )}
              </span>
            </div>

            <h3 className="text-xl font-bold text-white font-display mb-2">Gmail Auto-Reply</h3>
            <p className="text-sm text-gray-400 leading-relaxed mb-4">
              Reads recent unread messages and matches triggers using Gemini to auto-draft & send professional replies.
            </p>
          </div>

          <div className="mt-auto">
            {connections.gmail.connected ? (
              <div className="space-y-4">
                <div className="font-mono text-[11px] text-gray-500 bg-white/5 rounded-xl p-3 border border-white/5">
                  <p className="text-gray-400">Connected to: <span className="text-cyan-300 font-semibold">{connections.gmail.email}</span></p>
                  <p className="mt-1">Last Sync: {connections.gmail.lastSync ? new Date(connections.gmail.lastSync).toLocaleTimeString() : 'Awaiting'}</p>
                </div>
                <button
                  onClick={() => onDisconnect('google')}
                  className="w-full py-2.5 px-4 rounded-xl text-sm font-medium bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/20 transition-all cursor-pointer"
                >
                  Disconnect Account
                </button>
              </div>
            ) : (
              <button
                onClick={onConnectGoogle}
                className="w-full py-2.5 px-4 rounded-xl text-sm font-medium bg-gradient-to-r from-cyan-500 to-blue-600 text-white hover:brightness-110 active:scale-95 transition-all shadow-[0_0_15px_rgba(6,182,212,0.3)] font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                Connect Gmail <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </motion.div>

        {/* Google Drive Connection Card */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1 }}
          className={`glass-panel rounded-3xl p-6 relative overflow-hidden flex flex-col justify-between min-h-[340px] transition-all duration-300 ${
            connections.drive.connected ? 'neon-border-blue' : 'hover:border-white/10'
          }`}
        >
          {/* Ambient Glow */}
          <div className="absolute -top-10 -right-10 h-32 w-32 rounded-full bg-cyan-500/10 blur-2xl pointer-events-none" />

          <div>
            <div className="flex justify-between items-start mb-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-500/10 border border-cyan-500/20">
                <HardDrive className="h-6 w-6 text-cyan-400" />
              </div>
              <span
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono border ${
                  connections.drive.connected
                    ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'
                    : 'bg-white/5 text-gray-400 border-white/5'
                }`}
              >
                {connections.drive.connected ? (
                  <>
                    <CheckCircle className="h-3 w-3" /> Connected
                  </>
                ) : (
                  <>
                    <XCircle className="h-3 w-3" /> Inactive
                  </>
                )}
              </span>
            </div>

            <h3 className="text-xl font-bold text-white font-display mb-2">Google Drive Agent</h3>
            <p className="text-sm text-gray-400 leading-relaxed mb-4">
              Allows file indexing, folder creation, auto-summarizing PDFs, and exporting automation reports directly.
            </p>
          </div>

          <div className="mt-auto">
            {connections.drive.connected ? (
              <div className="space-y-4">
                <div className="font-mono text-[11px] text-gray-500 bg-white/5 rounded-xl p-3 border border-white/5">
                  <p className="text-gray-400">Connected to: <span className="text-cyan-300 font-semibold">{connections.drive.email}</span></p>
                  <p className="mt-1">Last Sync: {connections.drive.lastSync ? new Date(connections.drive.lastSync).toLocaleTimeString() : 'Awaiting'}</p>
                </div>
                <button
                  onClick={() => onDisconnect('google')}
                  className="w-full py-2.5 px-4 rounded-xl text-sm font-medium bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/20 transition-all cursor-pointer"
                >
                  Disconnect Account
                </button>
              </div>
            ) : (
              <button
                onClick={onConnectGoogle}
                className="w-full py-2.5 px-4 rounded-xl text-sm font-medium bg-gradient-to-r from-cyan-500 to-blue-600 text-white hover:brightness-110 active:scale-95 transition-all shadow-[0_0_15px_rgba(6,182,212,0.3)] font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                Connect Google Drive <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </motion.div>

        {/* GitHub Connection Card */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.2 }}
          className={`glass-panel rounded-3xl p-6 relative overflow-hidden flex flex-col justify-between min-h-[340px] transition-all duration-300 ${
            connections.github.connected ? 'neon-border-purple' : 'hover:border-white/10'
          }`}
        >
          {/* Ambient Glow */}
          <div className="absolute -top-10 -right-10 h-32 w-32 rounded-full bg-purple-500/10 blur-2xl pointer-events-none" />

          <div>
            <div className="flex justify-between items-start mb-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-500/10 border border-purple-500/20">
                <Github className="h-6 w-6 text-purple-400" />
              </div>
              <span
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono border ${
                  connections.github.connected
                    ? 'bg-purple-500/10 text-purple-400 border-purple-500/20'
                    : 'bg-white/5 text-gray-400 border-white/5'
                }`}
              >
                {connections.github.connected ? (
                  <>
                    <CheckCircle className="h-3 w-3" /> Connected
                  </>
                ) : (
                  <>
                    <XCircle className="h-3 w-3" /> Inactive
                  </>
                )}
              </span>
            </div>

            <h3 className="text-xl font-bold text-white font-display mb-2">GitHub Agent</h3>
            <p className="text-sm text-gray-400 leading-relaxed mb-4">
              Commits and pushes in-browser folder contents directly to repositories via the GitHub REST API.
            </p>
          </div>

          <div className="mt-auto">
            {connections.github.connected ? (
              <div className="space-y-4">
                <div className="font-mono text-[11px] text-gray-500 bg-white/5 rounded-xl p-3 border border-white/5">
                  <p className="text-gray-400">Account: <span className="text-purple-300 font-semibold">{connections.github.email}</span></p>
                  <p className="mt-1">Last Sync: {connections.github.lastSync ? new Date(connections.github.lastSync).toLocaleTimeString() : 'Awaiting'}</p>
                </div>
                <button
                  onClick={() => onDisconnect('github')}
                  className="w-full py-2.5 px-4 rounded-xl text-sm font-medium bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/20 transition-all cursor-pointer"
                >
                  Disconnect Repos
                </button>
              </div>
            ) : showGithubForm ? (
              <form onSubmit={handleConnectGithub} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-mono text-purple-300 mb-1">GitHub Username</label>
                  <input
                    type="text"
                    value={githubUser}
                    onChange={(e) => setGithubUser(e.target.value)}
                    placeholder="e.g.octocat"
                    className="w-full bg-[#050510] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono text-purple-300 mb-1 flex items-center gap-1">
                    <Key className="h-3 w-3" /> Personal Access Token (repo scope)
                  </label>
                  <input
                    type="password"
                    value={githubToken}
                    onChange={(e) => setGithubToken(e.target.value)}
                    placeholder="ghp_********************"
                    required
                    className="w-full bg-[#050510] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGithubForm(false)}
                    className="flex-1 py-1.5 rounded-xl text-xs bg-white/5 hover:bg-white/10 text-gray-400 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingGithub}
                    className="flex-1 py-1.5 rounded-xl text-xs bg-purple-600 hover:bg-purple-500 text-white font-medium transition cursor-pointer"
                  >
                    {isSubmittingGithub ? 'Connecting...' : 'Authorize'}
                  </button>
                </div>
              </form>
            ) : (
              <button
                onClick={() => setShowGithubForm(true)}
                className="w-full py-2.5 px-4 rounded-xl text-sm font-medium bg-gradient-to-r from-purple-600 to-indigo-600 text-white hover:brightness-110 active:scale-95 transition-all shadow-[0_0_15px_rgba(124,58,237,0.3)] font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                Connect GitHub <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </motion.div>
      </div>

      {/* Security notice */}
      <div className="mt-12 glass-panel rounded-3xl p-6 border border-white/5 flex flex-col md:flex-row gap-4 items-center">
        <div className="h-12 w-12 rounded-full bg-green-500/10 flex items-center justify-center border border-green-500/20 shrink-0">
          <ShieldCheck className="h-6 w-6 text-green-400" />
        </div>
        <div>
          <h4 className="text-white font-bold font-display">GDPR & Security Compliant Vault</h4>
          <p className="text-sm text-gray-400 mt-1">
            TwinMind AI implements in-memory credential caching and direct secure API routing. All third-party secrets remain fully isolated within our server environment and are never exposed to client logs.
          </p>
        </div>
      </div>
    </div>
  );
}
