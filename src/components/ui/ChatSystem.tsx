import { useEffect, useRef, useState } from 'react';
import { Ban, Flag, Send, Sparkles, X } from 'lucide-react';
import { auth } from '../../services/firebase';
import {
  blockPlayer,
  sendPrivateMessage,
  subscribeConversationMessages,
  submitSafetyReport,
} from '../../services/firestoreService';
import type { ChatMessage } from '../../types/game';

interface ChatSystemProps {
  selfUid: string;
  partnerUid: string;
  partnerName: string;
  district: string;
  venueName?: string;
  relationshipStage?: string;
  partnerIsTyping: boolean;
  onNotifyTyping: (toUid: string) => void;
  onNotifyMessage: (toUid: string, preview: string) => void;
  onBlocked: (uid: string) => void;
  onClose: () => void;
}

const DEFAULT_STORY_SUGGESTIONS = [
  'Yes! Would you like to explore together?',
  'I was looking for a nice place to hang out.',
  'You seem interesting. Can we talk?',
];

export function ChatSystem({
  selfUid,
  partnerUid,
  partnerName,
  district,
  venueName,
  relationshipStage = 'strangers',
  partnerIsTyping,
  onNotifyTyping,
  onNotifyMessage,
  onBlocked,
  onClose,
}: ChatSystemProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>(DEFAULT_STORY_SUGGESTIONS);
  const [loadingAi, setLoadingAi] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsub = subscribeConversationMessages(selfUid, partnerUid, (msgs) => {
      setMessages(msgs);
    });
    return unsub;
  }, [selfUid, partnerUid]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (textToSend: string, kind: 'text' | 'suggested' = 'text') => {
    const clean = textToSend.trim();
    if (!clean || sending) return;
    setError('');
    setSending(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (token) {
        const modRes = await fetch('/api/ai/moderate-message', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ text: clean }),
        });
        if (modRes.ok) {
          const modData = (await modRes.json()) as { allowed: boolean; reason?: string };
          if (!modData.allowed) {
            setError(modData.reason || 'Message held by safety moderation.');
            setSending(false);
            return;
          }
        }
      }

      await sendPrivateMessage(selfUid, partnerUid, clean, kind);
      onNotifyMessage(partnerUid, clean.slice(0, 60));
      if (kind === 'text') setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleGenerateAiSuggestions = async () => {
    setError('');
    setLoadingAi(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/ai/conversation-suggestions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          district,
          venueName,
          partnerName,
          relationshipStage,
          recentMessages: messages.slice(-6).map((m) => ({
            sender: m.senderId === selfUid ? 'You' : partnerName,
            text: m.text,
          })),
        }),
      });
      const data = (await res.json()) as { suggestions?: string[]; error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not load AI conversation ideas.');
        return;
      }
      if (data.suggestions && data.suggestions.length > 0) {
        setSuggestions(data.suggestions);
      }
    } catch {
      setError('Unable to reach conversation coach.');
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#060913]/80">
      <div className="w-full max-w-xl h-[82vh] max-h-[680px] rounded-2xl bg-[#0b1020] border border-cyan-400/25 flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <h3 className="font-display text-lg font-bold text-white">{partnerName}</h3>
            <p className="text-xs text-slate-400">
              {district} · {relationshipStage.replace('_', ' ')}
              {partnerIsTyping && <span className="ml-2 text-cyan-300">Typing...</span>}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={async () => {
                await blockPlayer(selfUid, partnerUid);
                onBlocked(partnerUid);
                onClose();
              }}
              title="Block"
              className="p-2 rounded-lg text-rose-300 hover:bg-rose-500/15 cursor-pointer"
            >
              <Ban className="w-4 h-4" />
            </button>
            <button
              onClick={async () => {
                await submitSafetyReport({
                  reporterUid: selfUid,
                  reportedUid: partnerUid,
                  reason: 'inappropriate_chat',
                  details: 'Reported from private chat window.',
                });
                setError('Safety report submitted.');
              }}
              title="Report"
              className="p-2 rounded-lg text-amber-300 hover:bg-amber-500/15 cursor-pointer"
            >
              <Flag className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Message Feed */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {messages.length === 0 ? (
            <div className="rounded-xl bg-slate-900/80 border border-white/10 p-4 text-xs text-slate-300 space-y-1.5">
              <p className="font-semibold text-cyan-300">Scene Prompt</p>
              <p>
                You meet {partnerName} in {venueName || district}. Pick a suggested opener below or
                send your own message.
              </p>
            </div>
          ) : (
            messages.map((m) => {
              const isMe = m.senderId === selfUid;
              return (
                <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[80%] px-3.5 py-2.5 rounded-xl text-sm ${
                      isMe
                        ? 'bg-gradient-to-r from-cyan-500 to-sky-500 text-slate-950 font-medium'
                        : 'bg-slate-900 border border-white/10 text-slate-100'
                    }`}
                  >
                    {m.text}
                  </div>
                  <span className="mt-1 text-[10px] text-slate-500">
                    {isMe ? 'Delivered' : partnerName}
                  </span>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {/* Suggested Replies + AI Coach */}
        <div className="px-5 py-3 border-t border-white/10 bg-slate-950/60 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-400">
              Suggested Replies (You choose what to send)
            </span>
            <button
              onClick={handleGenerateAiSuggestions}
              disabled={loadingAi}
              className="flex items-center gap-1.5 text-xs text-fuchsia-300 hover:text-fuchsia-200 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{loadingAi ? 'Thinking...' : 'AI Reply Ideas'}</span>
            </button>
          </div>
          <div className="flex flex-col gap-1.5">
            {suggestions.map((s, idx) => (
              <button
                key={idx}
                disabled={sending}
                onClick={() => handleSend(s, 'suggested')}
                className="text-left px-3 py-2 rounded-lg bg-slate-900/90 border border-white/10 hover:border-cyan-400/50 text-xs text-slate-200 hover:text-white transition-colors cursor-pointer"
              >
                {idx + 1}. &ldquo;{s}&rdquo;
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="px-5 py-2 bg-rose-950/80 border-t border-rose-500/30 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Custom Message Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend(draft, 'text');
          }}
          className="px-5 py-3.5 border-t border-white/10 flex items-center gap-2.5"
        >
          <input
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              onNotifyTyping(partnerUid);
            }}
            maxLength={500}
            placeholder={`Message ${partnerName}...`}
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="px-4 py-2.5 rounded-xl bg-cyan-400 text-slate-950 font-semibold text-sm flex items-center gap-1.5 hover:bg-cyan-300 disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
