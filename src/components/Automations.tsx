import React, { useState, useEffect } from 'react';
import {
  Mail, Github, HardDrive, Play, Plus, Trash, ToggleLeft, ToggleRight, FolderPlus,
  Search, FileText, Check, AlertCircle, FileSpreadsheet, Send, ArrowRight, Loader2, RefreshCw
} from 'lucide-react';
import { Connections, GmailRule, ExecutionLog } from '../types';
import { motion, AnimatePresence } from 'motion/react';

interface AutomationsProps {
  connections: Connections;
  rules: GmailRule[];
  logs: ExecutionLog[];
  onAddRule: (trigger: string, template: string) => Promise<void>;
  onToggleRule: (id: string, active: boolean) => Promise<void>;
  onDeleteRule: (id: string) => Promise<void>;
  onClearLogs: () => void;
}

export default function Automations({
  connections,
  rules,
  logs,
  onAddRule,
  onToggleRule,
  onDeleteRule,
  onClearLogs
}: AutomationsProps) {
  const [activeSubTab, setActiveSubTab] = useState<'gmail' | 'github' | 'drive'>('gmail');

  // --- Gmail State ---
  const [newTrigger, setNewTrigger] = useState('');
  const [newTemplate, setNewTemplate] = useState('');
  const [isSubmittingRule, setIsSubmittingRule] = useState(false);

  const handleAddRuleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTrigger.trim() || !newTemplate.trim()) return;
    setIsSubmittingRule(true);
    try {
      await onAddRule(newTrigger, newTemplate);
      setNewTrigger('');
      setNewTemplate('');
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmittingRule(false);
    }
  };

  // --- GitHub State ---
  const [repos, setRepos] = useState<{ id: number; name: string; fullName: string }[]>([]);
  const [selectedRepo, setSelectedRepo] = useState('');
  const [commitMessage, setCommitMessage] = useState('Pushed folder contents via TwinMind AI');
  const [selectedFiles, setSelectedFiles] = useState<{ path: string; content: string }[]>([]);
  const [isPushing, setIsPushing] = useState(false);
  const [pushStatus, setPushStatus] = useState<{ status: 'idle' | 'success' | 'error'; message: string }>({ status: 'idle', message: '' });
  const [isLoadingRepos, setIsLoadingRepos] = useState(false);

  useEffect(() => {
    if (connections.github.connected && activeSubTab === 'github') {
      fetchRepos();
    }
  }, [connections.github.connected, activeSubTab]);

  const fetchRepos = async () => {
    setIsLoadingRepos(true);
    try {
      const res = await fetch('/api/github/repos');
      if (res.ok) {
        const data = await res.json();
        setRepos(data);
        if (data.length > 0) setSelectedRepo(data[0].fullName);
      }
    } catch (err) {
      console.error('Failed to load GitHub repos:', err);
    } finally {
      setIsLoadingRepos(false);
    }
  };

  const handleFolderSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const filesList = e.target.files;
    if (!filesList) return;

    const filesArray: { path: string; content: string }[] = [];
    let loadedCount = 0;

    for (let i = 0; i < filesList.length; i++) {
      const file = filesList[i];
      const relativePath = file.webkitRelativePath || file.name;
      const reader = new FileReader();

      reader.onload = (event) => {
        const textContent = event.target?.result as string;
        filesArray.push({
          path: relativePath,
          content: textContent
        });

        loadedCount++;
        if (loadedCount === filesList.length) {
          setSelectedFiles(filesArray);
          setPushStatus({ status: 'idle', message: `Indexed ${filesArray.length} files successfully.` });
        }
      };

      reader.readAsText(file);
    }
  };

  const handlePushToGithub = async () => {
    if (!selectedRepo) {
      setPushStatus({ status: 'error', message: 'Please select a repository first.' });
      return;
    }
    if (selectedFiles.length === 0) {
      setPushStatus({ status: 'error', message: 'Please select a local folder to upload.' });
      return;
    }

    const confirmPush = window.confirm(`Deploy ${selectedFiles.length} files to github repository "${selectedRepo}"? This will overwrite existing files with the same names.`);
    if (!confirmPush) return;

    setIsPushing(true);
    setPushStatus({ status: 'idle', message: 'Publishing files to repository via REST API...' });

    try {
      const res = await fetch('/api/github/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoFullName: selectedRepo,
          files: selectedFiles,
          commitMessage
        })
      });

      if (res.ok) {
        const result = await res.json();
        setPushStatus({
          status: 'success',
          message: `Successfully pushed ${result.filesPushed} files. Commit SHA: ${result.commitSha.substring(0, 7)}`
        });
        setSelectedFiles([]);
      } else {
        const errorText = await res.text();
        throw new Error(errorText || 'Failed to push files.');
      }
    } catch (err: any) {
      setPushStatus({ status: 'error', message: err.message || 'Push failed.' });
    } finally {
      setIsPushing(false);
    }
  };

  // --- Google Drive State ---
  const [driveQuery, setDriveQuery] = useState('');
  const [driveFiles, setDriveFiles] = useState<{ id: string; name: string; mimeType: string; modifiedTime: string }[]>([]);
  const [isSearchingDrive, setIsSearchingDrive] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [folderResult, setFolderResult] = useState<string | null>(null);

  const [activeSummarizeFile, setActiveSummarizeFile] = useState<{ id: string; name: string } | null>(null);
  const [driveSummary, setDriveSummary] = useState('');
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [saveSummaryBack, setSaveSummaryBack] = useState(false);
  const [summarizeSuccessMsg, setSummarizeSuccessMsg] = useState('');

  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [reportSuccessMsg, setReportSuccessMsg] = useState('');

  useEffect(() => {
    if (connections.drive.connected && activeSubTab === 'drive') {
      handleDriveSearch();
    }
  }, [connections.drive.connected, activeSubTab]);

  const handleDriveSearch = async () => {
    setIsSearchingDrive(true);
    try {
      const res = await fetch(`/api/drive/search?q=${encodeURIComponent(driveQuery)}`);
      if (res.ok) {
        const data = await res.json();
        setDriveFiles(data);
      }
    } catch (err) {
      console.error('Failed to search Drive:', err);
    } finally {
      setIsSearchingDrive(false);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;

    setIsCreatingFolder(true);
    setFolderResult(null);
    try {
      const res = await fetch('/api/drive/create-folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderName: newFolderName })
      });
      if (res.ok) {
        const folder = await res.json();
        setFolderResult(`Created folder "${folder.name}"!`);
        setNewFolderName('');
        handleDriveSearch();
      } else {
        throw new Error();
      }
    } catch {
      setFolderResult('Failed to create folder.');
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const handleSummarizePDF = async () => {
    if (!activeSummarizeFile) return;

    setIsSummarizing(true);
    setDriveSummary('');
    setSummarizeSuccessMsg('');
    try {
      const res = await fetch('/api/drive/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileId: activeSummarizeFile.id,
          fileName: activeSummarizeFile.name,
          saveBack: saveSummaryBack
        })
      });

      if (res.ok) {
        const data = await res.json();
        setDriveSummary(data.summary);
        if (data.savedFile) {
          setSummarizeSuccessMsg('Saved summary back to Drive successfully.');
        }
      } else {
        throw new Error();
      }
    } catch {
      setDriveSummary('Failed to summarize file.');
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleSaveAIReport = async () => {
    setIsGeneratingReport(true);
    setReportSuccessMsg('');
    try {
      const res = await fetch('/api/drive/save-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      if (res.ok) {
        const file = await res.json();
        setReportSuccessMsg(`AI Report generated and saved to Google Drive as "${file.name}"!`);
      } else {
        throw new Error();
      }
    } catch {
      setReportSuccessMsg('Failed to save AI report.');
    } finally {
      setIsGeneratingReport(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      {/* Title */}
      <div className="mb-8">
        <h2 className="font-display text-3xl font-bold tracking-tight text-white md:text-4xl">
          Automation <span className="bg-gradient-to-r from-cyan-400 to-purple-500 bg-clip-text text-transparent">Control Room</span>
        </h2>
        <p className="mt-2 text-gray-400">
          Configure real-time agent triggers, push code updates, and run autonomous file workflows.
        </p>
      </div>

      {/* Bento Grid Split - Main Left Panel, Right Exec Log */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Core Control Center */}
        <div className="lg:col-span-8 space-y-6">
          {/* Sub Navigation */}
          <div className="glass-panel p-2 rounded-2xl flex border border-white/5 bg-[#0a0a1a]">
            <button
              onClick={() => setActiveSubTab('gmail')}
              className={`flex-1 py-3 px-4 rounded-xl font-display text-sm font-semibold flex items-center justify-center gap-2 transition ${
                activeSubTab === 'gmail'
                  ? 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/20'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Mail className="h-4 w-4" /> Gmail Reply Agent
            </button>
            <button
              onClick={() => setActiveSubTab('github')}
              className={`flex-1 py-3 px-4 rounded-xl font-display text-sm font-semibold flex items-center justify-center gap-2 transition ${
                activeSubTab === 'github'
                  ? 'bg-purple-500/10 text-purple-300 border border-purple-500/20'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Github className="h-4 w-4" /> GitHub Publisher
            </button>
            <button
              onClick={() => setActiveSubTab('drive')}
              className={`flex-1 py-3 px-4 rounded-xl font-display text-sm font-semibold flex items-center justify-center gap-2 transition ${
                activeSubTab === 'drive'
                  ? 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/20'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <HardDrive className="h-4 w-4" /> Drive Actions
            </button>
          </div>

          {/* Tab Windows */}
          <div className="glass-panel rounded-3xl p-6 min-h-[460px]">
            <AnimatePresence mode="wait">
              {/* --- GMAIL AUTOREPLY PAGE --- */}
              {activeSubTab === 'gmail' && (
                <motion.div
                  key="gmail"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  className="space-y-6"
                >
                  <div className="flex justify-between items-center pb-4 border-b border-white/5">
                    <div>
                      <h3 className="text-xl font-bold text-white font-display">Gmail Auto-Reply Rules</h3>
                      <p className="text-xs text-gray-400 mt-1">
                        Daemon checks unread emails every 20 seconds. Gemini matches plain English triggers.
                      </p>
                    </div>
                    {!connections.gmail.connected && (
                      <span className="text-xs bg-red-500/10 border border-red-500/20 text-red-400 rounded-full px-3 py-1">
                        Gmail App Disconnected
                      </span>
                    )}
                  </div>

                  {/* Add Rule Form */}
                  {connections.gmail.connected && (
                    <form onSubmit={handleAddRuleSubmit} className="bg-white/5 rounded-2xl p-5 border border-white/5 space-y-4">
                      <h4 className="text-sm font-bold text-cyan-400 uppercase font-mono tracking-wider">New Agent Automation Rule</h4>
                      <div className="grid gap-4 md:grid-cols-2">
                        <div>
                          <label className="block text-xs font-medium text-gray-400 mb-1">Trigger (Plain English Condition)</label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. If email mentions job proposal, exam, or career"
                            value={newTrigger}
                            onChange={(e) => setNewTrigger(e.target.value)}
                            className="w-full bg-[#050510] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-400 mb-1">Reply Template / Instructions</label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Say thank you and offer to connect on Monday"
                            value={newTemplate}
                            onChange={(e) => setNewTemplate(e.target.value)}
                            className="w-full bg-[#050510] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={isSubmittingRule}
                        className="w-full py-2 px-4 rounded-xl text-sm font-semibold bg-cyan-600 text-white hover:bg-cyan-500 transition flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {isSubmittingRule ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                        Add Rule & Run Background Agent
                      </button>
                    </form>
                  )}

                  {/* Rules list */}
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold text-gray-400 uppercase font-mono tracking-wider">Active Rules Vault</h4>
                    {rules.length === 0 ? (
                      <p className="text-sm text-gray-500 italic">No rules active. Create one above to launch the reply agent.</p>
                    ) : (
                      <div className="grid gap-3">
                        {rules.map((rule) => (
                          <div key={rule.id} className="bg-[#0c0c20] border border-white/5 rounded-2xl p-4 flex justify-between items-center">
                            <div className="space-y-1 pr-4">
                              <span className="font-mono text-[9px] bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 px-2 py-0.5 rounded">
                                RULE TRIGGER
                              </span>
                              <p className="text-sm text-white font-semibold mt-1">"{rule.trigger}"</p>
                              <p className="text-xs text-gray-400">Reply template: "{rule.template}"</p>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <button
                                onClick={() => onToggleRule(rule.id, !rule.active)}
                                className="text-gray-400 hover:text-white transition"
                              >
                                {rule.active ? (
                                  <ToggleRight className="h-8 w-8 text-cyan-400" />
                                ) : (
                                  <ToggleLeft className="h-8 w-8 text-gray-600" />
                                )}
                              </button>
                              <button
                                onClick={() => onDeleteRule(rule.id)}
                                className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg border border-red-500/20 transition cursor-pointer"
                              >
                                <Trash className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </motion.div>
              )}

              {/* --- GITHUB CO-DEPLOYER PAGE --- */}
              {activeSubTab === 'github' && (
                <motion.div
                  key="github"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  className="space-y-6"
                >
                  <div className="flex justify-between items-center pb-4 border-b border-white/5">
                    <div>
                      <h3 className="text-xl font-bold text-white font-display">Folder-to-Repository Publisher</h3>
                      <p className="text-xs text-gray-400 mt-1">
                        Select an entire directory from your workspace to index and commit directly to GitHub via API.
                      </p>
                    </div>
                  </div>

                  {!connections.github.connected ? (
                    <div className="text-center py-12">
                      <AlertCircle className="h-12 w-12 text-purple-400 mx-auto mb-3" />
                      <p className="text-sm text-gray-400">Connect your GitHub Personal Access Token on the 'Connected Apps' page to enable publishing.</p>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      <div className="grid gap-4 md:grid-cols-2">
                        {/* Dropdown Repo selection */}
                        <div>
                          <label className="block text-xs font-medium text-gray-400 mb-1.5 flex items-center justify-between">
                            <span>Target GitHub Repository</span>
                            <button onClick={fetchRepos} className="text-purple-400 text-[10px] flex items-center gap-1 hover:underline">
                              <RefreshCw className={`h-3 w-3 ${isLoadingRepos ? 'animate-spin' : ''}`} /> Refresh
                            </button>
                          </label>
                          {isLoadingRepos ? (
                            <div className="w-full bg-[#050510] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-gray-400">
                              Loading repositories...
                            </div>
                          ) : (
                            <select
                              value={selectedRepo}
                              onChange={(e) => setSelectedRepo(e.target.value)}
                              className="w-full bg-[#050510] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500"
                            >
                              {repos.length === 0 ? (
                                <option value="">No repositories found</option>
                              ) : (
                                repos.map((repo) => (
                                  <option key={repo.id} value={repo.fullName}>
                                    {repo.fullName}
                                  </option>
                                ))
                              )}
                            </select>
                          )}
                        </div>

                        {/* Commit Msg */}
                        <div>
                          <label className="block text-xs font-medium text-gray-400 mb-1.5">Commit Message</label>
                          <input
                            type="text"
                            value={commitMessage}
                            onChange={(e) => setCommitMessage(e.target.value)}
                            placeholder="Commit message..."
                            className="w-full bg-[#050510] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500"
                          />
                        </div>
                      </div>

                      {/* Folder Picker Widget */}
                      <div className="border border-dashed border-white/10 rounded-2xl p-8 text-center bg-[#070718] relative hover:border-purple-500/30 transition-all duration-300">
                        <input
                          type="file"
                          id="folder-picker"
                          webkitdirectory=""
                          directory=""
                          multiple
                          onChange={handleFolderSelect}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                        <FolderPlus className="h-10 w-10 text-purple-400 mx-auto mb-3" />
                        <h4 className="text-sm font-semibold text-white">Select Project Directory</h4>
                        <p className="text-xs text-gray-400 mt-1">Pick a local folder to read, compile, and push directly</p>
                        {selectedFiles.length > 0 && (
                          <div className="mt-4 inline-flex items-center gap-2 bg-purple-500/10 text-purple-300 border border-purple-500/20 px-3 py-1 rounded-full text-xs font-mono">
                            <Check className="h-3 w-3 text-green-400" /> {selectedFiles.length} files indexed in browser
                          </div>
                        )}
                      </div>

                      {/* Live Logs & Action */}
                      <div className="flex flex-col md:flex-row justify-between items-center gap-4 pt-2">
                        <div className="text-xs font-mono text-gray-400 pr-4">
                          {pushStatus.message && (
                            <span className={pushStatus.status === 'success' ? 'text-green-400' : pushStatus.status === 'error' ? 'text-red-400' : 'text-purple-300'}>
                              {pushStatus.message}
                            </span>
                          )}
                        </div>
                        <button
                          onClick={handlePushToGithub}
                          disabled={isPushing || selectedFiles.length === 0}
                          className="w-full md:w-auto px-6 py-3 rounded-xl font-semibold text-sm bg-gradient-to-r from-purple-600 to-indigo-600 text-white flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-50 transition cursor-pointer"
                        >
                          {isPushing ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" /> Pushing to Branch...
                            </>
                          ) : (
                            <>
                              <Send className="h-4 w-4" /> Push & Deploy Folder
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}

              {/* --- GOOGLE DRIVE INTEGRATIONS --- */}
              {activeSubTab === 'drive' && (
                <motion.div
                  key="drive"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  className="space-y-6"
                >
                  <div className="flex justify-between items-center pb-4 border-b border-white/5">
                    <div>
                      <h3 className="text-xl font-bold text-white font-display">Google Drive Workflows</h3>
                      <p className="text-xs text-gray-400 mt-1">
                        Interact natively with files: browse, summarize PDFs, compile AI reports, and organize directory folders.
                      </p>
                    </div>
                  </div>

                  {!connections.drive.connected ? (
                    <div className="text-center py-12">
                      <AlertCircle className="h-12 w-12 text-cyan-400 mx-auto mb-3" />
                      <p className="text-sm text-gray-400">Please connect Google Drive on the 'Connected Apps' page to execute these actions.</p>
                    </div>
                  ) : (
                    <div className="grid gap-6 md:grid-cols-12">
                      {/* Left: Files Search list */}
                      <div className="md:col-span-7 space-y-4">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Search Google Drive..."
                            value={driveQuery}
                            onChange={(e) => setDriveQuery(e.target.value)}
                            className="flex-1 bg-[#050510] border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
                          />
                          <button
                            onClick={handleDriveSearch}
                            className="px-4 bg-cyan-600 text-white rounded-xl hover:bg-cyan-500 transition cursor-pointer"
                          >
                            <Search className="h-4 w-4" />
                          </button>
                        </div>

                        {/* List */}
                        <div className="bg-black/20 rounded-2xl border border-white/5 overflow-hidden">
                          <div className="px-4 py-2.5 bg-white/5 border-b border-white/5 text-[10px] font-mono text-gray-400 uppercase tracking-wider">
                            Files Available in Drive
                          </div>
                          {isSearchingDrive ? (
                            <div className="p-8 text-center text-xs text-gray-500 flex items-center justify-center gap-2">
                              <Loader2 className="h-4 w-4 animate-spin text-cyan-400" /> Searching files...
                            </div>
                          ) : driveFiles.length === 0 ? (
                            <div className="p-8 text-center text-xs text-gray-500 italic">No files found matching search query.</div>
                          ) : (
                            <div className="divide-y divide-white/5 max-h-[250px] overflow-y-auto">
                              {driveFiles.map((file) => (
                                <div key={file.id} className="p-3 flex items-center justify-between hover:bg-white/5 transition text-xs">
                                  <div className="truncate pr-4">
                                    <p className="text-white font-medium truncate">{file.name}</p>
                                    <p className="text-[10px] text-gray-500 font-mono mt-0.5">{file.mimeType.split('/').pop()?.toUpperCase()} • {new Date(file.modifiedTime).toLocaleDateString()}</p>
                                  </div>
                                  <button
                                    onClick={() => {
                                      setActiveSummarizeFile({ id: file.id, name: file.name });
                                      setDriveSummary('');
                                      setSummarizeSuccessMsg('');
                                    }}
                                    className="px-2.5 py-1 bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 rounded-md hover:bg-cyan-500/20 transition cursor-pointer"
                                  >
                                    Select
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Create Folder form */}
                        <form onSubmit={handleCreateFolder} className="bg-white/5 rounded-2xl p-4 border border-white/5 space-y-3">
                          <h4 className="text-xs font-mono font-bold text-cyan-400 uppercase tracking-wider">Create Drive Directory</h4>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              required
                              placeholder="Folder name..."
                              value={newFolderName}
                              onChange={(e) => setNewFolderName(e.target.value)}
                              className="flex-1 bg-[#050510] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none"
                            />
                            <button
                              type="submit"
                              disabled={isCreatingFolder}
                              className="px-4 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                            >
                              {isCreatingFolder ? <Loader2 className="h-3 w-3 animate-spin" /> : <FolderPlus className="h-3 w-3" />}
                              Create
                            </button>
                          </div>
                          {folderResult && <p className="text-[10px] font-mono text-cyan-300">{folderResult}</p>}
                        </form>
                      </div>

                      {/* Right: Quick actions summarizing PDFs & generating reports */}
                      <div className="md:col-span-5 space-y-4">
                        {/* Summarize card */}
                        <div className="bg-white/5 rounded-2xl p-4 border border-white/5 space-y-3">
                          <h4 className="text-xs font-mono font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-1.5">
                            <FileText className="h-3.5 w-3.5" /> PDF Summary Engine
                          </h4>
                          {activeSummarizeFile ? (
                            <div className="space-y-3">
                              <div className="bg-black/30 p-2.5 rounded-lg border border-white/5">
                                <p className="text-xs text-white font-medium truncate">{activeSummarizeFile.name}</p>
                              </div>
                              <label className="flex items-center gap-2 text-xs text-gray-400 select-none cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={saveSummaryBack}
                                  onChange={(e) => setSaveSummaryBack(e.target.checked)}
                                  className="rounded text-cyan-500 border-white/10 bg-black/40 focus:ring-0 focus:ring-offset-0"
                                />
                                Save summary back as text file
                              </label>
                              <button
                                onClick={handleSummarizePDF}
                                disabled={isSummarizing}
                                className="w-full py-2 bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-semibold rounded-xl hover:brightness-110 active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                {isSummarizing ? (
                                  <>
                                    <Loader2 className="h-3 w-3 animate-spin" /> Analyzing Document...
                                  </>
                                ) : (
                                  <>
                                    <Play className="h-3 w-3" /> Summarize PDF via Gemini
                                  </>
                                )}
                              </button>
                              {summarizeSuccessMsg && <p className="text-[10px] font-mono text-green-400">{summarizeSuccessMsg}</p>}
                            </div>
                          ) : (
                            <p className="text-xs text-gray-500 italic">Select a PDF from the file list to summarize.</p>
                          )}

                          {driveSummary && (
                            <div className="mt-2 bg-[#050510] border border-white/5 p-3 rounded-xl text-[11px] text-gray-300 leading-relaxed max-h-[140px] overflow-y-auto">
                              {driveSummary}
                            </div>
                          )}
                        </div>

                        {/* Save AI Reports Card */}
                        <div className="bg-white/5 rounded-2xl p-4 border border-white/5 space-y-3">
                          <h4 className="text-xs font-mono font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-1.5">
                            <FileSpreadsheet className="h-3.5 w-3.5" /> AI Reports Export
                          </h4>
                          <p className="text-xs text-gray-400 leading-relaxed">
                            Compiles all recent TwinMind AI agent runs, rule logs, and metrics into a beautiful weekly activity report.
                          </p>
                          <button
                            onClick={handleSaveAIReport}
                            disabled={isGeneratingReport}
                            className="w-full py-2 bg-gradient-to-r from-purple-500 to-indigo-600 text-white text-xs font-semibold rounded-xl hover:brightness-110 active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            {isGeneratingReport ? (
                              <>
                                <Loader2 className="h-3 w-3 animate-spin" /> Writing Report...
                              </>
                            ) : (
                              'Export AI Activity Report'
                            )}
                          </button>
                          {reportSuccessMsg && <p className="text-[10px] font-mono text-green-400">{reportSuccessMsg}</p>}
                        </div>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Execution Logs Sidebar Panel (Cross-Automation Log Feed) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="glass-panel rounded-3xl p-6 border border-white/5 h-full flex flex-col justify-between min-h-[530px]">
            <div>
              <div className="flex justify-between items-center pb-4 border-b border-white/5">
                <div>
                  <h3 className="text-lg font-bold text-white font-display">Execution Logs</h3>
                  <p className="text-[10px] text-gray-400">Autonomous systems live feed</p>
                </div>
                {logs.length > 0 && (
                  <button
                    onClick={onClearLogs}
                    className="text-[10px] text-red-400 font-mono hover:underline cursor-pointer"
                  >
                    Clear Feed
                  </button>
                )}
              </div>

              {/* Log feed list */}
              <div className="mt-4 space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {logs.length === 0 ? (
                  <div className="text-center py-12 text-xs text-gray-500 italic">
                    No logged activities yet. Connect accounts and create rules to see live events.
                  </div>
                ) : (
                  logs.map((log) => (
                    <div
                      key={log.id}
                      className={`p-3 rounded-xl border text-[11px] leading-relaxed transition ${
                        log.status === 'success'
                          ? 'bg-green-500/5 border-green-500/10'
                          : 'bg-red-500/5 border-red-500/10'
                      }`}
                    >
                      <div className="flex justify-between items-start mb-1">
                        <span className={`font-mono text-[9px] uppercase font-bold ${
                          log.type === 'gmail_reply' ? 'text-cyan-400' : log.type === 'github_push' ? 'text-purple-400' : 'text-yellow-400'
                        }`}>
                          {log.actionName}
                        </span>
                        <span className="text-[8px] text-gray-500 font-mono">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-gray-300 font-sans mt-1">{log.explanation}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-white/5 mt-4">
              <div className="flex items-center gap-2 text-[10px] text-gray-500 font-mono">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500" />
                </span>
                <span>Rule check heartbeat: Active</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
