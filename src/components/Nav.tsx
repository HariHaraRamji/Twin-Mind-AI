import React from 'react';
import { Cpu, Link2, Settings, Zap, Brain } from 'lucide-react';
import { Connections } from '../types';

interface NavProps {
  activeTab: 'apps' | 'automations' | 'brain';
  setActiveTab: (tab: 'apps' | 'automations' | 'brain') => void;
  connections: Connections;
}

export default function Nav({ activeTab, setActiveTab, connections }: NavProps) {
  return (
    <header className="glass-panel sticky top-0 z-50 w-full border-b border-white/5 px-6 py-4">
      <div className="mx-auto flex max-w-7xl items-center justify-between">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-purple-600 to-cyan-500 p-[1px]">
            <div className="flex h-full w-full items-center justify-center rounded-[11px] bg-[#070715]">
              <Cpu className="h-5 w-5 text-cyan-400" />
            </div>
            <div className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-green-500 animate-ping" />
            <div className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-green-500" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight">
              TwinMind <span className="bg-gradient-to-r from-cyan-400 to-purple-500 bg-clip-text text-transparent">AI</span>
            </h1>
            <p className="font-mono text-[9px] text-gray-500 tracking-widest uppercase">Agent Core v1.0</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex items-center bg-[#0d0d22] rounded-full p-1 border border-white/5">
          <button
            onClick={() => setActiveTab('apps')}
            className={`flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-full transition-all duration-300 ${
              activeTab === 'apps'
                ? 'bg-gradient-to-r from-cyan-500/20 to-purple-500/20 text-cyan-300 border border-cyan-500/30'
                : 'text-gray-400 hover:text-white border border-transparent'
            }`}
          >
            <Link2 className="h-4 w-4" />
            Connected Apps
          </button>
          <button
            onClick={() => setActiveTab('automations')}
            className={`flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-full transition-all duration-300 ${
              activeTab === 'automations'
                ? 'bg-gradient-to-r from-cyan-500/20 to-purple-500/20 text-cyan-300 border border-cyan-500/30'
                : 'text-gray-400 hover:text-white border border-transparent'
            }`}
          >
            <Zap className="h-4 w-4" />
            Automations
          </button>
          <button
            onClick={() => setActiveTab('brain')}
            className={`flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-full transition-all duration-300 ${
              activeTab === 'brain'
                ? 'bg-gradient-to-r from-cyan-500/20 to-purple-500/20 text-cyan-300 border border-cyan-500/30'
                : 'text-gray-400 hover:text-white border border-transparent'
            }`}
          >
            <Brain className="h-4 w-4" />
            Digital Brain
          </button>
        </nav>

        {/* Quick Sync / Account Stats */}
        <div className="flex items-center gap-4">
          <div className="hidden md:flex items-center gap-2 rounded-lg bg-[#0d0d22] px-3 py-1.5 border border-white/5">
            <span className="relative flex h-2 w-2">
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${connections.gmail.connected ? 'bg-cyan-400' : 'bg-gray-600'}`} />
              <span className={`relative inline-flex rounded-full h-2 w-2 ${connections.gmail.connected ? 'bg-cyan-500' : 'bg-gray-500'}`} />
            </span>
            <span className="font-mono text-xs text-gray-400">Google Workspace</span>
          </div>

          <div className="hidden md:flex items-center gap-2 rounded-lg bg-[#0d0d22] px-3 py-1.5 border border-white/5">
            <span className="relative flex h-2 w-2">
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${connections.github.connected ? 'bg-purple-400' : 'bg-gray-600'}`} />
              <span className={`relative inline-flex rounded-full h-2 w-2 ${connections.github.connected ? 'bg-purple-500' : 'bg-gray-500'}`} />
            </span>
            <span className="font-mono text-xs text-gray-400">GitHub Agent</span>
          </div>
        </div>
      </div>
    </header>
  );
}
