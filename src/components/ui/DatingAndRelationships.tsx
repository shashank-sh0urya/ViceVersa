import { useState } from 'react';
import { Check, Heart, MapPin, MessageCircle, Sparkles, Users, X } from 'lucide-react';
import { VENUES } from '../../shared/worldData';
import {
  acceptRelationshipStageProposal,
  proposeRelationshipStage,
  respondToSocialRequest,
  updateCoupleTitle,
} from '../../services/firestoreService';
import type {
  PublicProfile,
  RelationshipRecord,
  RelationshipStage,
  RemotePlayerState,
  SocialRequest,
  SocialRequestKind,
} from '../../types/game';

interface DatingAndRelationshipsProps {
  initialTab: 'dating' | 'social';
  selfUid: string;
  requests: SocialRequest[];
  relationships: RelationshipRecord[];
  knownProfiles: Record<string, PublicProfile>;
  remotePlayers: RemotePlayerState[];
  onClose: () => void;
  onTeleportToVenue: (venueId: string) => void;
  onInviteToVenue: (toUid: string, toName: string, kind: SocialRequestKind, venueId: string) => Promise<void>;
  onOpenChat: (uid: string, name: string) => void;
  onAcceptDateSession: (req: SocialRequest) => void;
}

const STAGE_ORDER: RelationshipStage[] = [
  'friends',
  'getting_closer',
  'dating',
  'virtual_couple',
];

const STAGE_LABELS: Record<RelationshipStage, string> = {
  friends: 'Friends',
  getting_closer: 'Getting Closer',
  dating: 'Dating',
  virtual_couple: 'Virtual Couple',
};

export function DatingAndRelationships({
  initialTab,
  selfUid,
  requests,
  relationships,
  knownProfiles,
  remotePlayers,
  onClose,
  onTeleportToVenue,
  onInviteToVenue,
  onOpenChat,
  onAcceptDateSession,
}: DatingAndRelationshipsProps) {
  const [tab, setTab] = useState<'dating' | 'social'>(initialTab);
  const [selectedPartner, setSelectedPartner] = useState<string>('');
  const [coupleDraft, setCoupleDraft] = useState('');
  const [feedback, setFeedback] = useState('');

  const pendingIncoming = requests.filter((r) => r.toUid === selfUid && r.status === 'pending');

  const getPartnerUid = (rel: RelationshipRecord) => (rel.uidA === selfUid ? rel.uidB : rel.uidA);
  const getPartnerName = (uid: string) =>
    remotePlayers.find((p) => p.uid === uid)?.username ||
    knownProfiles[uid]?.username ||
    `Citizen ${uid.slice(0, 6)}`;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#060913]/82">
      <div className="w-full max-w-4xl max-h-[88vh] rounded-2xl bg-[#0b1020] border border-cyan-400/25 flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-4">
            <h2 className="font-display text-xl font-bold text-white">Social &amp; Dating</h2>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-white/10">
              <button
                onClick={() => setTab('social')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                  tab === 'social' ? 'bg-cyan-400/20 text-cyan-200' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Friends &amp; Relationships</span>
              </button>
              <button
                onClick={() => setTab('dating')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                  tab === 'dating' ? 'bg-fuchsia-400/20 text-fuchsia-200' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Heart className="w-3.5 h-3.5" />
                <span>Date Venues</span>
              </button>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {feedback && (
          <div className="mx-6 mt-4 px-3.5 py-2 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-xs text-cyan-200">
            {feedback}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {tab === 'social' ? (
            <>
              {/* Pending Invitations */}
              <section>
                <h3 className="text-sm font-semibold text-white mb-3">
                  Incoming Invitations ({pendingIncoming.length})
                </h3>
                {pendingIncoming.length === 0 ? (
                  <p className="text-xs text-slate-400">No pending invitations right now.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {pendingIncoming.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-xl bg-slate-900/90 border border-white/10 p-4 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-white">{req.fromName}</p>
                          <p className="text-xs text-cyan-300 mt-0.5 capitalize">
                            {req.kind.replace('_', ' ')}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={async () => {
                              await respondToSocialRequest(req, 'declined');
                              setFeedback('Invitation declined.');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-300 hover:text-white cursor-pointer"
                          >
                            Decline
                          </button>
                          <button
                            onClick={async () => {
                              await respondToSocialRequest(req, 'accepted');
                              onAcceptDateSession(req);
                              setFeedback(`Accepted ${req.fromName}'s invitation.`);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-cyan-400 text-slate-950 text-xs font-semibold hover:bg-cyan-300 cursor-pointer"
                          >
                            Accept
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Mutual Relationships */}
              <section>
                <h3 className="text-sm font-semibold text-white mb-3">
                  Connections &amp; Relationships ({relationships.length})
                </h3>
                {relationships.length === 0 ? (
                  <div className="rounded-xl bg-slate-900/60 border border-white/10 p-5 text-xs text-slate-400">
                    Approach another player in Vice City Bay and send a friend request or date
                    invitation to build a mutual relationship.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {relationships.map((rel) => {
                      const pUid = getPartnerUid(rel);
                      const pName = getPartnerName(pUid);
                      const curIdx = STAGE_ORDER.indexOf(rel.stage);
                      const nextStage =
                        curIdx >= 0 && curIdx < STAGE_ORDER.length - 1
                          ? STAGE_ORDER[curIdx + 1]
                          : null;

                      return (
                        <div
                          key={rel.id}
                          className="rounded-xl bg-slate-900/90 border border-white/10 p-5 space-y-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <h4 className="font-display text-base font-bold text-white">
                                {pName}
                                {rel.coupleTitle && (
                                  <span className="ml-2 text-xs font-sans text-fuchsia-300">
                                    · {rel.coupleTitle}
                                  </span>
                                )}
                              </h4>
                              <p className="text-xs text-slate-400 mt-0.5">
                                {STAGE_LABELS[rel.stage]} ·{' '}
                                <span className="font-mono-tabular text-cyan-300">
                                  {rel.affinityPoints} Affinity
                                </span>
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => {
                                  onOpenChat(pUid, pName);
                                  onClose();
                                }}
                                className="px-3 py-1.5 rounded-lg bg-slate-800 border border-white/10 text-xs text-white flex items-center gap-1.5 hover:border-cyan-400/50 cursor-pointer"
                              >
                                <MessageCircle className="w-3.5 h-3.5 text-cyan-300" />
                                <span>Chat</span>
                              </button>

                              {rel.pendingStageProposal && rel.proposalBy !== selfUid ? (
                                <button
                                  onClick={() => acceptRelationshipStageProposal(rel)}
                                  className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-fuchsia-400 to-cyan-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>
                                    Accept: {STAGE_LABELS[rel.pendingStageProposal as RelationshipStage]}
                                  </span>
                                </button>
                              ) : rel.pendingStageProposal && rel.proposalBy === selfUid ? (
                                <span className="text-xs text-amber-300">
                                  Waiting for {pName} to accept {STAGE_LABELS[rel.pendingStageProposal as RelationshipStage]}
                                </span>
                              ) : (
                                nextStage && (
                                  <button
                                    onClick={async () => {
                                      await proposeRelationshipStage(selfUid, pUid, nextStage);
                                      setFeedback(`Proposed moving to ${STAGE_LABELS[nextStage]} with ${pName}.`);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-fuchsia-500/20 border border-fuchsia-400/40 text-xs text-fuchsia-200 hover:bg-fuchsia-500/30 cursor-pointer"
                                  >
                                    Propose: {STAGE_LABELS[nextStage]}
                                  </button>
                                )
                              )}
                            </div>
                          </div>

                          {/* Progression Track */}
                          <div className="grid grid-cols-4 gap-2">
                            {STAGE_ORDER.map((st, idx) => (
                              <div
                                key={st}
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] text-center border ${
                                  idx <= curIdx
                                    ? 'bg-cyan-400/15 border-cyan-400/40 text-cyan-200 font-medium'
                                    : 'bg-slate-950/60 border-white/5 text-slate-500'
                                }`}
                              >
                                {STAGE_LABELS[st]}
                              </div>
                            ))}
                          </div>

                          {/* Shared Memories & Couple Title */}
                          {rel.sharedMemories.length > 0 && (
                            <div className="text-xs text-slate-400 space-y-1">
                              <p className="text-slate-300 font-medium">Shared Memories</p>
                              {rel.sharedMemories.slice(-3).map((m, i) => (
                                <p key={i}>· {m}</p>
                              ))}
                            </div>
                          )}

                          {rel.stage === 'virtual_couple' && (
                            <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                              <input
                                value={coupleDraft}
                                onChange={(e) => setCoupleDraft(e.target.value)}
                                placeholder="Customize couple title (e.g. Sunset Cruisers)"
                                maxLength={40}
                                className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-xs text-white"
                              />
                              <button
                                onClick={async () => {
                                  if (!coupleDraft.trim()) return;
                                  await updateCoupleTitle(selfUid, pUid, coupleDraft.trim());
                                  setCoupleDraft('');
                                  setFeedback('Couple title updated.');
                                }}
                                className="px-3 py-1.5 rounded-lg bg-cyan-400 text-slate-950 text-xs font-semibold cursor-pointer"
                              >
                                Save Title
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          ) : (
            /* Date Venues Tab */
            <div className="space-y-4">
              {remotePlayers.length > 0 && (
                <div className="rounded-xl bg-slate-900/80 border border-white/10 p-4 flex flex-wrap items-center gap-3">
                  <span className="text-xs font-medium text-slate-300">
                    Select Online Player to Invite:
                  </span>
                  <select
                    value={selectedPartner}
                    onChange={(e) => setSelectedPartner(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-xs text-white"
                  >
                    <option value="">Choose a player...</option>
                    {remotePlayers.map((p) => (
                      <option key={p.uid} value={p.uid}>
                        {p.username} ({p.district})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {VENUES.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-xl bg-slate-900/90 border border-white/10 p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <h4 className="font-display text-base font-bold text-white">{v.name}</h4>
                        <Sparkles className="w-4 h-4" style={{ color: v.accent }} />
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{v.description}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          onTeleportToVenue(v.id);
                          onClose();
                        }}
                        className="flex-1 py-2 px-3 rounded-lg bg-slate-800 border border-white/10 text-xs font-medium text-slate-200 hover:text-white flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5 text-cyan-300" />
                        <span>Visit Venue</span>
                      </button>
                      <button
                        disabled={!selectedPartner}
                        onClick={async () => {
                          const target = remotePlayers.find((p) => p.uid === selectedPartner);
                          if (!target) return;
                          await onInviteToVenue(target.uid, target.username, v.kind, v.id);
                          setFeedback(`Sent ${v.name} date invite to ${target.username}.`);
                        }}
                        className="flex-1 py-2 px-3 rounded-lg bg-fuchsia-500/25 border border-fuchsia-400/40 text-xs font-semibold text-fuchsia-200 hover:bg-fuchsia-500/35 disabled:opacity-40 cursor-pointer"
                      >
                        Invite Partner
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
