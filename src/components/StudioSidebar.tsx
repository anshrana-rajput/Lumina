import {
  BookMarked,
  BookOpen,
  Check,
  Code2,
  Copy,
  Cpu,
  Download,
  GitFork,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { StudyCard, ToolActivity, TranscriptEntry } from '../types/copilot';

interface StudioSidebarProps {
  transcript: TranscriptEntry[];
  studyCards: StudyCard[];
  toolActivities: ToolActivity[];
  isConnected: boolean;
  onCreateManualCard: (card: Omit<StudyCard, 'id' | 'createdAt'>) => void;
  onDeleteCard: (id: string) => void;
  onLoadMaterial: (preset: 'circuit' | 'tree' | 'code') => void;
  onSendQuickPrompt: (prompt: string) => void;
}

const PRACTICE_MATERIALS: Array<{
  id: 'circuit' | 'tree' | 'code';
  title: string;
  tag: string;
  summary: string;
  prompt: string;
  icon: typeof Cpu;
}> = [
  {
    id: 'circuit',
    title: '5V LED Circuit Safety Check',
    tag: 'Hardware Lab',
    summary: '5V Arduino Pin 9 wired directly to a 2V / 20mA LED. Spot the missing resistor & calculate Ohm’s law.',
    prompt: 'Look at this LED circuit on my board. Why is it unsafe and what resistor value should I add? Save a formula card.',
    icon: Cpu,
  },
  {
    id: 'tree',
    title: 'Binary Tree Traversal & Depth',
    tag: 'DSA Hard Mode',
    summary: 'Interactive 6-node binary tree diagram. Practice recursion, max depth, or inverting the tree step by step.',
    prompt: 'Guide me through finding the max depth and inverting this binary tree without giving away the code yet.',
    icon: GitFork,
  },
  {
    id: 'code',
    title: 'Async JavaScript Race Bug',
    tag: 'Code Pad',
    summary: 'Editable `fetchUsers(ids)` function using `forEach(async ...)` that always returns an empty array.',
    prompt: 'Inspect my Code Pad, highlight the bug line, explain why results is empty, and save the fix as a card.',
    icon: Code2,
  },
];

export function StudioSidebar({
  transcript,
  studyCards,
  toolActivities,
  isConnected,
  onCreateManualCard,
  onDeleteCard,
  onLoadMaterial,
  onSendQuickPrompt,
}: StudioSidebarProps) {
  const [tab, setTab] = useState<'materials' | 'transcript' | 'cards'>('materials');
  const [prevCardCount, setPrevCardCount] = useState(studyCards.length);
  const [prevTranscriptCount, setPrevTranscriptCount] = useState(transcript.length);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showNewCardForm, setShowNewCardForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<StudyCard['category']>('concept');
  const [newSummary, setNewSummary] = useState('');
  const [newCode, setNewCode] = useState('');

  useEffect(() => {
    if (studyCards.length > prevCardCount) {
      setTab('cards');
    }
    setPrevCardCount(studyCards.length);
  }, [prevCardCount, studyCards.length]);

  useEffect(() => {
    if (transcript.length > prevTranscriptCount && prevTranscriptCount === 0) {
      setTab('transcript');
    }
    setPrevTranscriptCount(transcript.length);
  }, [prevTranscriptCount, transcript.length]);

  const handleCopyCard = async (card: StudyCard) => {
    const content = [
      `## ${card.title} (${card.category})`,
      card.summary,
      card.codeOrSteps ? `\n\`\`\`\n${card.codeOrSteps}\n\`\`\`` : '',
    ]
      .filter(Boolean)
      .join('\n');
    await navigator.clipboard?.writeText(content);
    setCopiedId(card.id);
    window.setTimeout(() => setCopiedId((cur) => (cur === card.id ? null : cur)), 1500);
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newSummary.trim()) return;
    onCreateManualCard({
      title: newTitle.trim(),
      category: newCategory,
      summary: newSummary.trim(),
      codeOrSteps: newCode.trim() || undefined,
    });
    setNewTitle('');
    setNewSummary('');
    setNewCode('');
    setShowNewCardForm(false);
  };

  const exportMarkdown = () => {
    const lines: string[] = ['# Lumina Live Session Notes\n'];
    if (studyCards.length > 0) {
      lines.push('## Saved Study & Debug Cards\n');
      for (const c of studyCards) {
        lines.push(`### [${c.category.toUpperCase()}] ${c.title}\n${c.summary}\n`);
        if (c.codeOrSteps) {
          lines.push('```\n' + c.codeOrSteps + '\n```\n');
        }
      }
    }
    if (transcript.length > 0) {
      lines.push('## Live Transcript\n');
      for (const t of transcript) {
        lines.push(`- **${t.speaker.toUpperCase()}**: ${t.text}`);
      }
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lumina-notes-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <aside className="sidebar-panel" aria-label="Practice Materials, Transcript, and Study Cards">
      <div className="sidebar-tabs sidebar-tabs-3" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'materials'}
          className={`btn btn-compact ${tab === 'materials' ? 'btn-active' : ''}`}
          onClick={() => setTab('materials')}
        >
          <BookOpen size={14} aria-hidden="true" />
          <span>Materials</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'transcript'}
          className={`btn btn-compact ${tab === 'transcript' ? 'btn-active' : ''}`}
          onClick={() => setTab('transcript')}
        >
          <MessageSquare size={14} aria-hidden="true" />
          <span>Chat ({transcript.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'cards'}
          className={`btn btn-compact ${tab === 'cards' ? 'btn-active' : ''}`}
          onClick={() => setTab('cards')}
        >
          <BookMarked size={14} aria-hidden="true" />
          <span>Cards ({studyCards.length})</span>
        </button>
      </div>

      <div className="sidebar-scroll">
        {tab === 'materials' && (
          <div className="materials-list">
            <p className="materials-intro">
              Load a practice exercise onto the board or Code Pad, then start your live session and
              ask Lumina to guide or review your work.
            </p>
            {PRACTICE_MATERIALS.map((mat) => {
              const Icon = mat.icon;
              return (
                <article key={mat.id} className="material-card">
                  <div className="material-card-head">
                    <span className="material-title-row">
                      <Icon size={15} aria-hidden="true" />
                      <strong>{mat.title}</strong>
                    </span>
                    <span className="pill-subtle">{mat.tag}</span>
                  </div>
                  <p className="study-card-summary">{mat.summary}</p>
                  <div className="material-actions">
                    <button
                      type="button"
                      className="btn btn-compact"
                      onClick={() => onLoadMaterial(mat.id)}
                    >
                      Load on Stage
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-compact"
                      disabled={!isConnected}
                      title={
                        isConnected
                          ? 'Load material and ask Lumina'
                          : 'Start Live Session first to ask Lumina'
                      }
                      onClick={() => {
                        onLoadMaterial(mat.id);
                        window.setTimeout(() => onSendQuickPrompt(mat.prompt), 250);
                      }}
                    >
                      <Send size={12} aria-hidden="true" />
                      Ask Lumina
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {tab === 'transcript' && (
          <>
            {transcript.length === 0 ? (
              <div className="empty-state">
                <p>
                  Click <strong>Start Live Session</strong> below, write or draw on the board, or
                  load an exercise from <strong>Materials</strong>.
                </p>
                <p style={{ marginBottom: 0 }}>
                  Try saying: <em>&ldquo;What’s wrong here? Create a card with the fix.&rdquo;</em>
                </p>
              </div>
            ) : (
              transcript.map((item) => (
                <div key={item.id} className={`transcript-msg ${item.speaker}`}>
                  <div className="transcript-role">
                    <span>
                      {item.speaker === 'user'
                        ? 'You'
                        : item.speaker === 'gemini'
                          ? 'Lumina'
                          : 'System'}
                    </span>
                    <time dateTime={new Date(item.timestamp).toISOString()}>
                      {new Date(item.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </time>
                  </div>
                  <div>{item.text}</div>
                </div>
              ))
            )}

            {toolActivities.length > 0 && (
              <details style={{ marginTop: 'auto', paddingTop: '0.5rem' }}>
                <summary className="tool-summary-toggle">
                  <Wrench size={13} aria-hidden="true" />
                  Live Tool Activity ({toolActivities.length})
                </summary>
                <div className="tool-activity-list">
                  {toolActivities.map((act) => (
                    <div key={act.id} className="tool-activity-item">
                      <code>{act.name}</code>
                      <div style={{ color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                        <code>{act.argsSummary}</code>
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </>
        )}

        {tab === 'cards' && (
          <>
            <div className="cards-toolbar">
              <button
                type="button"
                className="btn btn-primary btn-compact"
                onClick={() => setShowNewCardForm((v) => !v)}
              >
                {showNewCardForm ? <X size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                {showNewCardForm ? 'Close' : 'New Card'}
              </button>
              <button
                type="button"
                className="btn btn-compact"
                onClick={exportMarkdown}
                disabled={studyCards.length === 0 && transcript.length === 0}
              >
                <Download size={14} aria-hidden="true" />
                Export .md
              </button>
            </div>

            {showNewCardForm && (
              <form className="inline-card-form" onSubmit={handleManualSubmit}>
                <input
                  type="text"
                  className="text-input"
                  placeholder="Card title (e.g., 220Ω LED Resistor)"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  required
                />
                <select
                  className="select-field"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as StudyCard['category'])}
                  aria-label="Card category"
                >
                  <option value="concept">Concept</option>
                  <option value="fix">Fix</option>
                  <option value="formula">Formula</option>
                  <option value="checklist">Checklist</option>
                </select>
                <textarea
                  rows={2}
                  className="text-input"
                  placeholder="Summary or key takeaway..."
                  value={newSummary}
                  onChange={(e) => setNewSummary(e.target.value)}
                  required
                />
                <textarea
                  rows={2}
                  className="text-input"
                  placeholder="Optional code, formula, or steps..."
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                />
                <button type="submit" className="btn btn-primary btn-compact">
                  Save Card
                </button>
              </form>
            )}

            {studyCards.length === 0 && !showNewCardForm ? (
              <div className="empty-state">
                <p style={{ marginBottom: 0 }}>
                  No cards yet. Ask Lumina <em>&ldquo;create a card for this&rdquo;</em> during a
                  live session or click <strong>+ New Card</strong> above.
                </p>
              </div>
            ) : (
              studyCards.map((card) => (
                <article key={card.id} className="study-card">
                  <div className="study-card-head">
                    <strong>{card.title}</strong>
                    <div className="study-card-actions">
                      <span className={`category-tag cat-${card.category}`}>{card.category}</span>
                      <button
                        type="button"
                        className="btn btn-compact"
                        onClick={() => void handleCopyCard(card)}
                        aria-label={`Copy ${card.title}`}
                        title="Copy markdown"
                      >
                        {copiedId === card.id ? (
                          <Check size={13} aria-hidden="true" />
                        ) : (
                          <Copy size={13} aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        className="btn btn-compact"
                        onClick={() => onDeleteCard(card.id)}
                        aria-label={`Delete ${card.title}`}
                        title="Delete card"
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <p className="study-card-summary">{card.summary}</p>
                  {card.codeOrSteps && (
                    <pre role="region" aria-label={`${card.title} snippet`} tabIndex={0}>
                      <code>{card.codeOrSteps}</code>
                    </pre>
                  )}
                </article>
              ))
            )}
          </>
        )}
      </div>
    </aside>
  );
}
