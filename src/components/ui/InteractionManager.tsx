import { useState } from 'react';
import {
  Ban,
  Car,
  Coffee,
  Flag,
  Gift,
  Hand,
  Heart,
  MessageCircle,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { submitSafetyReport, blockPlayer } from '../../services/firestoreService';
import type { PublicProfile, RemotePlayerState, SocialRequestKind } from '../../types/game';

interface InteractionManagerProps {
  selfUid: string;
  targetPlayer: RemotePlayerState;
  targetProfile: PublicProfile | null;
  onClose: () => void;
  onWave: (uid: string) => void;
  onSayHello: (uid: string) => void;
  onSendRequest: (uid: string, name: string, kind: SocialRequestKind, locationId?: string) => Promise<void>;
  onOpenChat: (uid: string, name: string) => void;
  onSendGift: (uid: string, name: string) => Promise<void>;
  onBlocked: (uid: string) => void;
}

export function InteractionManager({
  selfUid,
  targetPlayer,
  targetProfile,
  onClose,
  onWave,
  onSayHello,
  onSendRequest,
  onOpenChat,
  onSendGift,
  onBlocked,
}: InteractionManagerProps) {
  const [busy, setBusy] = useState('');
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState<'harassment' | 'spam' | 'inappropriate_chat' | 'underage_concern' | 'position_spoofing' | 'other'>('harassment');
  const [reportDetails, setReportDetails] = useState('');
  const [feedback, setFeedback] = useState('');

  const actions: Array<{
    id: string;
    label: string;
    icon: React.ReactNode;
    onClick: () => Promise<void> | void;
  }> = [
    {
      id: 'wave',
      label: 'Wave',
      icon: <Hand className="w-4 h-4 text-cyan-300" />,
      onClick: () => {
        onWave(targetPlayer.uid);
        setFeedback(`Waved at ${targetPlayer.username}`);
      },
    },
    {
      id: 'hello',
      label: 'Say Hello',
      icon: <Sparkles className="w-4 h-4 text-sky-300" />,
      onClick: () => {
        onSayHello(targetPlayer.uid);
        setFeedback(`Said hello to ${targetPlayer.username}`);
      },
    },
    {
      id: 'friend',
      label: 'Send Friend Request',
      icon: <UserPlus className="w-4 h-4 text-emerald-300" />,
      onClick: async () => {
        await onSendRequest(targetPlayer.uid, targetPlayer.username, 'friend', targetPlayer.district);
        setFeedback('Friend request sent (requires mutual acceptance).');
      },
    },
    {
      id: 'chat',
      label: 'Request Conversation',
      icon: <MessageCircle className="w-4 h-4 text-cyan-300" />,
      onClick: () => {
        onOpenChat(targetPlayer.uid, targetPlayer.username);
        onClose();
      },
    },
    {
      id: 'gift',
      label: 'Send Virtual Gift (50 VC)',
      icon: <Gift className="w-4 h-4 text-amber-300" />,
      onClick: async () => {
        await onSendGift(targetPlayer.uid, targetPlayer.username);
        setFeedback(`Sent a Sunset Rose gift to ${targetPlayer.username}`);
      },
    },
    {
      id: 'cafe',
      label: 'Invite to Starlight Café',
      icon: <Coffee className="w-4 h-4 text-pink-300" />,
      onClick: async () => {
        await onSendRequest(targetPlayer.uid, targetPlayer.username, 'cafe_date', 'starlight_cafe');
        setFeedback('Café invitation sent.');
      },
    },
    {
      id: 'ride',
      label: 'Invite for a City Ride',
      icon: <Car className="w-4 h-4 text-purple-300" />,
      onClick: async () => {
        await onSendRequest(targetPlayer.uid, targetPlayer.username, 'city_ride', targetPlayer.district);
        setFeedback('City ride invite sent.');
      },
    },
    {
      id: 'date',
      label: 'Request a Virtual Date',
      icon: <Heart className="w-4 h-4 text-fuchsia-400" />,
      onClick: async () => {
        await onSendRequest(targetPlayer.uid, targetPlayer.username, 'rooftop_date', 'skyline_rooftop');
        setFeedback('Virtual date invitation sent.');
      },
    },
  ];

  const handleBlock = async () => {
    setBusy('block');
    try {
      await blockPlayer(selfUid, targetPlayer.uid);
      onBlocked(targetPlayer.uid);
      onClose();
    } finally {
      setBusy('');
    }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('report');
    try {
      await submitSafetyReport({
        reporterUid: selfUid,
        reportedUid: targetPlayer.uid,
        reason: reportReason,
        details: reportDetails || 'Reported via interaction menu',
      });
      setShowReport(false);
      setFeedback('Safety report submitted.');
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#060913]/80">
      <div className="w-full max-w-md rounded-2xl bg-[#0b1020] border border-cyan-400/25 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-display text-xl font-bold text-white">{targetPlayer.username}</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {targetPlayer.district} · {targetPlayer.status}
            </p>
            {targetProfile?.bio && (
              <p className="mt-2 text-xs text-slate-300">{targetProfile.bio}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {feedback && (
          <div className="mt-3 px-3 py-2 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-xs text-cyan-200">
            {feedback}
          </div>
        )}

        {!showReport ? (
          <>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {actions.map((act) => (
                <button
                  key={act.id}
                  disabled={Boolean(busy)}
                  onClick={async () => {
                    setBusy(act.id);
                    try {
                      await act.onClick();
                    } finally {
                      setBusy('');
                    }
                  }}
                  className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 hover:border-cyan-400/40 text-xs font-medium text-slate-200 hover:text-white transition-colors text-left cursor-pointer"
                >
                  {act.icon}
                  <span className="truncate">{act.label}</span>
                </button>
              ))}
            </div>

            <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between text-xs">
              <button
                onClick={handleBlock}
                disabled={busy === 'block'}
                className="flex items-center gap-1.5 text-rose-300 hover:text-rose-200 cursor-pointer"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Block Player</span>
              </button>
              <button
                onClick={() => setShowReport(true)}
                className="flex items-center gap-1.5 text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Report Player</span>
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleReport} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Reason</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value as typeof reportReason)}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-white/15 text-xs text-white"
              >
                <option value="harassment">Harassment or Unwanted Behavior</option>
                <option value="spam">Spam or Scamming</option>
                <option value="inappropriate_chat">Inappropriate Chat</option>
                <option value="underage_concern">Underage Concern</option>
                <option value="position_spoofing">Position Spoofing</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Details</label>
              <textarea
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                rows={3}
                maxLength={400}
                required
                placeholder="Describe what happened..."
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-white/15 text-xs text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReport(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-xs text-slate-300 cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={busy === 'report'}
                className="px-4 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-semibold cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
