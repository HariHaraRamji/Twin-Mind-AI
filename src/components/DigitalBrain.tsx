import React, { useState, useEffect, useRef } from 'react';
import {
  Brain, UploadCloud, Search, FileText, Trash, ChevronRight, Tag,
  Cpu, MessageSquare, AlertCircle, HelpCircle, CheckCircle, Loader2, Sparkles, Network
} from 'lucide-react';
import { BrainDocument, SemanticSearchResponse } from '../types';
import { motion, AnimatePresence } from 'motion/react';

const PRESETS = [
  'What are the core technical skills listed across documents?',
  'Give me a summary of the project goals.',
  'What technologies did the candidate use for React development?'
];

export default function DigitalBrain() {
  const [documents, setDocuments] = useState<BrainDocument[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);

  // Upload state
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Search/QA State
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResponse, setSearchResponse] = useState<SemanticSearchResponse | null>(null);

  // Filter and selection
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [activeDocActionId, setActiveDocActionId] = useState<string | null>(null);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<{ [docId: string]: string }>({});
  const [similarDocs, setSimilarDocs] = useState<{ id: string; name: string; similarity: number }[]>([]);

  useEffect(() => {
    fetchDocuments();
  }, []);

  const fetchDocuments = async () => {
    setIsLoadingDocs(true);
    try {
      const res = await fetch('/api/brain/documents');
      if (res.ok) {
        const data = await res.json();
        setDocuments(data);
      }
    } catch (err) {
      console.error('Error fetching documents:', err);
    } finally {
      setIsLoadingDocs(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      handleFileUpload(files[0]);
    }
  };

  const handleFileSelectChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleFileUpload(files[0]);
    }
  };

  const handleFileUpload = async (file: File) => {
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'docx', 'pptx'].includes(extension || '')) {
      alert('Only PDF, DOCX, and PPTX formats are supported.');
      return;
    }

    setIsUploading(true);
    setUploadProgress(`Uploading "${file.name}"...`);

    const formData = new FormData();
    formData.append('file', file);

    try {
      setUploadProgress('Analyzing document content with Gemini AI...');
      const res = await fetch('/api/brain/upload', {
        method: 'POST',
        body: formData
      });

      if (res.ok) {
        setUploadProgress('Indexing document embedding...');
        await fetchDocuments();
        setUploadProgress('');
      } else {
        const err = await res.json();
        alert(err.error || 'Upload and indexing failed.');
      }
    } catch (err) {
      console.error('Upload failed:', err);
      alert('Network or server error during upload.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteDoc = async (id: string, name: string) => {
    const confirmDelete = window.confirm(`Remove "${name}" from your Digital Brain? This will wipe its summary and vector index.`);
    if (!confirmDelete) return;

    try {
      const res = await fetch(`/api/brain/documents/${id}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setDocuments(docs => docs.filter(d => d.id !== id));
        if (searchResponse?.sources.some(s => s.documentId === id)) {
          setSearchResponse(null);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSemanticSearch = async (queryText: string) => {
    if (!queryText.trim()) return;
    setIsSearching(true);
    setSearchResponse(null);
    try {
      const res = await fetch('/api/brain/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: queryText })
      });

      if (res.ok) {
        const data = await res.json();
        setSearchResponse(data);
      }
    } catch (err) {
      console.error('Semantic search failed:', err);
    } finally {
      setIsSearching(false);
    }
  };

  const handleDocAction = async (docId: string, action: 're-summarize' | 'extract-skills' | 'similar') => {
    setActionSuccessMsg(prev => ({ ...prev, [docId]: 'Processing action via Gemini...' }));
    setSimilarDocs([]);
    try {
      const res = await fetch(`/api/brain/documents/${docId}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action })
      });

      if (res.ok) {
        const data = await res.json();
        if (action === 're-summarize' || action === 'extract-skills') {
          setActionSuccessMsg(prev => ({ ...prev, [docId]: 'Updated successfully!' }));
          await fetchDocuments();
        } else if (action === 'similar') {
          setSimilarDocs(data.similar || []);
          setActionSuccessMsg(prev => ({ ...prev, [docId]: `Found ${data.similar?.length || 0} matching documents!` }));
        }
      } else {
        throw new Error();
      }
    } catch {
      setActionSuccessMsg(prev => ({ ...prev, [docId]: 'Action failed.' }));
    }
  };

  // Get all unique tags from documents
  const allTags = Array.from(
    new Set(documents.flatMap(doc => doc.tags))
  );

  const filteredDocs = selectedTag
    ? documents.filter(doc => doc.tags.includes(selectedTag))
    : documents;

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      {/* Title */}
      <div className="mb-8">
        <h2 className="font-display text-3xl font-bold tracking-tight text-white md:text-4xl">
          Digital <span className="bg-gradient-to-r from-cyan-400 to-purple-500 bg-clip-text text-transparent">Brain Vault</span>
        </h2>
        <p className="mt-2 text-gray-400">
          Upload documents to extract meanings, summarize content, generate tags, and query knowledge across files semantically.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left column: Drag & Drop Upload, and Document Cards List */}
        <div className="lg:col-span-6 space-y-6">
          {/* File Upload zone */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border border-dashed rounded-3xl p-8 text-center bg-[#07071c] hover:bg-[#090924] hover:border-cyan-500/30 transition-all duration-300 cursor-pointer relative overflow-hidden ${
              isDragging ? 'border-cyan-400 bg-cyan-500/5 neon-border-blue' : 'border-white/10'
            }`}
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileSelectChange}
              accept=".pdf,.docx,.pptx"
              className="hidden"
            />
            {isUploading ? (
              <div className="space-y-3">
                <Loader2 className="h-10 w-10 text-cyan-400 animate-spin mx-auto" />
                <h4 className="text-sm font-semibold text-white">Indexing Document</h4>
                <p className="text-xs text-cyan-300 font-mono">{uploadProgress}</p>
              </div>
            ) : (
              <div>
                <UploadCloud className="h-10 w-10 text-cyan-400 mx-auto mb-3" />
                <h4 className="text-sm font-semibold text-white">Upload PDF, DOCX, or PPTX</h4>
                <p className="text-xs text-gray-400 mt-1">Drag and drop file here, or click to browse files</p>
                <p className="text-[10px] text-gray-500 mt-3 font-mono">Max size 25MB • Automated OCR & Vector Embedding</p>
              </div>
            )}
          </div>

          {/* Tags Filter Area */}
          {allTags.length > 0 && (
            <div className="glass-panel p-4 rounded-2xl border border-white/5 space-y-2">
              <span className="text-[10px] font-mono text-gray-400 uppercase tracking-wider block">Filter by AI tags</span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setSelectedTag(null)}
                  className={`text-xs px-2.5 py-1 rounded-md transition ${
                    selectedTag === null ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' : 'bg-white/5 text-gray-400 border border-transparent'
                  }`}
                >
                  All Documents
                </button>
                {allTags.map(tag => (
                  <button
                    key={tag}
                    onClick={() => setSelectedTag(tag === selectedTag ? null : tag)}
                    className={`text-xs px-2.5 py-1 rounded-md transition flex items-center gap-1 border ${
                      tag === selectedTag
                        ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'
                        : 'bg-white/5 text-gray-400 border-transparent hover:border-white/10'
                    }`}
                  >
                    <Tag className="h-3 w-3" /> {tag}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Document list */}
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-gray-400 uppercase font-mono tracking-wider">Indexed Memories</h3>
              <span className="text-xs font-mono text-gray-500">{filteredDocs.length} files matched</span>
            </div>

            {isLoadingDocs ? (
              <div className="p-12 text-center">
                <Loader2 className="h-6 w-6 text-cyan-400 animate-spin mx-auto mb-2" />
                <p className="text-xs text-gray-500">Loading indexed vault...</p>
              </div>
            ) : filteredDocs.length === 0 ? (
              <div className="glass-panel rounded-2xl p-8 text-center text-gray-500 border border-white/5 italic text-sm">
                No indexed files in the brain vault. Drag & drop files above to teach your agent.
              </div>
            ) : (
              <div className="grid gap-4">
                {filteredDocs.map((doc) => (
                  <div key={doc.id} className="glass-panel rounded-2xl p-5 border border-white/5 relative hover:border-white/10 transition duration-300">
                    <div className="flex justify-between items-start gap-4">
                      <div className="flex gap-3 min-w-0">
                        <div className="h-10 w-10 bg-cyan-500/10 text-cyan-400 rounded-xl flex items-center justify-center shrink-0 border border-cyan-500/20">
                          <FileText className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-sm font-semibold text-white truncate">{doc.name}</h4>
                          <p className="text-[10px] font-mono text-gray-500 uppercase mt-0.5">{doc.type} • Indexed {new Date(doc.uploadedAt).toLocaleDateString()}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeleteDoc(doc.id, doc.name)}
                        className="p-1.5 text-gray-500 hover:text-red-400 rounded transition shrink-0 cursor-pointer"
                      >
                        <Trash className="h-4 w-4" />
                      </button>
                    </div>

                    <p className="text-xs text-gray-300 mt-3.5 leading-relaxed bg-black/25 p-3 rounded-xl border border-white/5">
                      {doc.summary}
                    </p>

                    {/* Tags */}
                    <div className="flex flex-wrap gap-1 mt-4">
                      {doc.tags.map(t => (
                        <span key={t} className="text-[10px] font-mono bg-white/5 text-cyan-300 px-2 py-0.5 rounded border border-white/5">
                          #{t}
                        </span>
                      ))}
                    </div>

                    {/* Actions menu toggler */}
                    <div className="mt-4 pt-3 border-t border-white/5 flex flex-wrap justify-between items-center gap-2">
                      <button
                        onClick={() => {
                          setActiveDocActionId(activeDocActionId === doc.id ? null : doc.id);
                          setActionSuccessMsg({});
                          setSimilarDocs([]);
                        }}
                        className="text-xs font-mono text-cyan-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        AI Cognitive Actions <ChevronRight className={`h-3 w-3 transform transition-transform ${activeDocActionId === doc.id ? 'rotate-90' : ''}`} />
                      </button>

                      {actionSuccessMsg[doc.id] && (
                        <span className="text-[10px] font-mono text-cyan-300 bg-cyan-500/5 px-2 py-0.5 rounded">
                          {actionSuccessMsg[doc.id]}
                        </span>
                      )}
                    </div>

                    {/* Actions drawer content */}
                    {activeDocActionId === doc.id && (
                      <div className="mt-3 p-3 bg-black/30 border border-white/5 rounded-xl space-y-3">
                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => handleDocAction(doc.id, 're-summarize')}
                            className="text-[11px] font-semibold py-1 px-2.5 bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 rounded hover:bg-cyan-500/20 transition cursor-pointer"
                          >
                            Re-Summarize
                          </button>
                          <button
                            onClick={() => handleDocAction(doc.id, 'extract-skills')}
                            className="text-[11px] font-semibold py-1 px-2.5 bg-purple-500/10 text-purple-300 border border-purple-500/20 rounded hover:bg-purple-500/20 transition cursor-pointer"
                          >
                            Extract Deep Skills
                          </button>
                          <button
                            onClick={() => handleDocAction(doc.id, 'similar')}
                            className="text-[11px] font-semibold py-1 px-2.5 bg-yellow-500/10 text-yellow-300 border border-yellow-500/20 rounded hover:bg-yellow-500/20 transition cursor-pointer"
                          >
                            Find Similar Docs
                          </button>
                        </div>

                        {similarDocs.length > 0 && (
                          <div className="border-t border-white/5 pt-2 mt-2 space-y-1">
                            <p className="text-[10px] font-mono text-gray-400">Closest semantic nodes (cosine distance):</p>
                            {similarDocs.map((s, idx) => (
                              <div key={idx} className="flex justify-between text-xs text-gray-300">
                                <span className="truncate pr-2">🔗 {s.name}</span>
                                <span className="font-mono text-[10px] text-yellow-400 shrink-0">{(s.similarity * 100).toFixed(1)}% match</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right column: Semantic Cross-Document Search & QA */}
        <div className="lg:col-span-6 space-y-6">
          <div className="glass-panel rounded-3xl p-6 border border-white/5 h-full flex flex-col justify-between min-h-[580px]">
            <div className="space-y-6">
              <div className="pb-4 border-b border-white/5 flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-bold text-white font-display flex items-center gap-2">
                    <Sparkles className="text-purple-400 h-5 w-5" /> Cross-Document QA Engine
                  </h3>
                  <p className="text-xs text-gray-400 mt-1">
                    Query files semantically. AI computes neural matches and synthesizes cited responses.
                  </p>
                </div>
                <Network className="h-6 w-6 text-purple-500 animate-pulse shrink-0" />
              </div>

              {/* Input Box */}
              <div className="relative">
                <input
                  type="text"
                  placeholder="Ask any question about your documents..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSemanticSearch(searchQuery)}
                  className="w-full bg-black/40 border border-white/10 rounded-2xl pl-12 pr-4 py-3.5 text-sm text-white focus:outline-none focus:border-purple-500 placeholder-gray-500"
                />
                <Search className="absolute left-4 top-4 h-5 w-5 text-gray-400" />
              </div>

              {/* Query presets */}
              <div className="space-y-2">
                <span className="text-[10px] font-mono text-gray-400 uppercase tracking-wider block">Suggested Questions</span>
                <div className="flex flex-col gap-2">
                  {PRESETS.map((p, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setSearchQuery(p);
                        handleSemanticSearch(p);
                      }}
                      className="text-left text-xs bg-white/5 hover:bg-[#12122b] text-gray-300 border border-white/5 hover:border-purple-500/20 p-2.5 rounded-xl transition truncate cursor-pointer"
                    >
                      💡 {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* Response output */}
              <div className="space-y-4">
                {isSearching ? (
                  <div className="p-12 text-center space-y-3">
                    <Loader2 className="h-8 w-8 text-purple-400 animate-spin mx-auto" />
                    <p className="text-xs text-gray-400">Performing semantic retrieval across nodes...</p>
                  </div>
                ) : searchResponse ? (
                  <div className="space-y-4">
                    {/* Synthesis answer */}
                    <div className="bg-[#12122b]/50 border border-purple-500/20 rounded-2xl p-5 relative overflow-hidden">
                      <div className="absolute top-0 right-0 h-16 w-16 bg-purple-500/10 blur-xl rounded-full" />
                      <h4 className="text-xs font-mono font-bold text-purple-400 uppercase tracking-wider flex items-center gap-1.5 mb-2">
                        <Cpu className="h-3.5 w-3.5" /> Synthesized Answer
                      </h4>
                      <p className="text-sm text-gray-200 leading-relaxed whitespace-pre-line">
                        {searchResponse.answer}
                      </p>
                    </div>

                    {/* Sources sidebar matching */}
                    <div className="space-y-2">
                      <span className="text-[10px] font-mono text-gray-400 uppercase tracking-wider block">Neural Matches Cited</span>
                      <div className="grid gap-2">
                        {searchResponse.sources.map((s, idx) => (
                          <div key={idx} className="bg-black/30 border border-white/5 rounded-xl p-3 text-[11px]">
                            <div className="flex justify-between items-center mb-1.5">
                              <span className="text-white font-medium truncate pr-2">📄 {s.documentName}</span>
                              <span className="font-mono text-[10px] text-purple-300 bg-purple-500/10 px-1.5 py-0.5 rounded shrink-0">
                                Score: {(s.score * 100).toFixed(1)}%
                              </span>
                            </div>
                            <p className="text-gray-400 italic">"{s.snippet}"</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-black/20 border border-white/5 rounded-2xl p-8 text-center text-gray-500 text-xs flex flex-col items-center justify-center gap-2">
                    <HelpCircle className="h-8 w-8 text-gray-600" />
                    <p>Enter a query above or click a preset to fetch and analyze cross-file knowledge.</p>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-white/5 mt-6 flex justify-between items-center text-[10px] font-mono text-gray-500">
              <span>Vector dimension: 768 (Gemini v2)</span>
              <span>RAG Agent Status: Listening</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
