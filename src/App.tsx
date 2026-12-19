import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth } from './services/firebase';
import {
  fetchPublicProfile,
  fetchUserAccount,
  respondToSocialRequest,
  sendPrivateMessage,
  sendSocialRequest,
  subscribeBlocks,
  subscribeIncomingAndOutgoingRequests,
  subscribeRelationships,
  updatePrivateAccount,
  updatePublicProfile,
} from './services/firestoreService';
import { MultiplayerManager } from './services/MultiplayerManager';
import { DEFAULT_AVATAR, VENUES } from './shared/worldData';
import { audioEngine } from './utils/proceduralAudio';
import type { LocalPlayerTelemetry, PlayerInputState } from './components/3d/PlayerAndCamera';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { UserAuthentication } from './components/ui/UserAuthentication';
import { MainMenu, type MenuModalTab } from './components/ui/MainMenu';
import { MobileControls } from './components/ui/MobileControls';
import { GameHUD } from './components/ui/GameHUD';
import { InteractionManager } from './components/ui/InteractionManager';
import { ChatSystem } from './components/ui/ChatSystem';
import { DatingAndRelationships } from './components/ui/DatingAndRelationships';
import { GarageAndMarketplace } from './components/ui/GarageAndMarketplace';
import { CityMapModal } from './components/ui/CityMapModal';
import type {
  ActiveDateSession,
  PrivateAccount,
  PublicProfile,
  QualityPreset,
  RelationshipRecord,
  RemotePlayerState,
  SocialRequest,
  SocialRequestKind,
  TimeOfDay,
} from './types/game';

type ActiveModal = MenuModalTab | 'map' | null;

const GameWorld = lazy(() =>
  import('./components/3d/GameWorld').then((module) => ({ default: module.GameWorld })),
);
const CharacterCustomizer = lazy(() =>
  import('./components/ui/CharacterCustomizer').then((module) => ({
    default: module.CharacterCustomizer,
  })),
);

function ViceverseApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [account, setAccount] = useState<PrivateAccount | null>(null);
  const [needsRegistration, setNeedsRegistration] = useState(false);

  const [inWorld, setInWorld] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('sunset');
  const [isMuted, setIsMuted] = useState(false);
  const [mobileControlsEnabled, setMobileControlsEnabled] = useState(() =>
    typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0),
  );

  // Multiplayer & Social Live State
  const mpRef = useRef<MultiplayerManager | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [remotePlayers, setRemotePlayers] = useState<RemotePlayerState[]>([]);
  const [knownProfiles, setKnownProfiles] = useState<Record<string, PublicProfile>>({});
  const [requests, setRequests] = useState<SocialRequest[]>([]);
  const [relationships, setRelationships] = useState<RelationshipRecord[]>([]);
  const [blockedUids, setBlockedUids] = useState<string[]>([]);

  // Active Interactions
  const [selectedPlayerUid, setSelectedPlayerUid] = useState<string | null>(null);
  const [chatTarget, setChatTarget] = useState<{ uid: string; name: string } | null>(null);
  const [typingFromUid, setTypingFromUid] = useState<string | null>(null);
  const [activeDate, setActiveDate] = useState<ActiveDateSession | null>(null);
  const [activeEmote, setActiveEmote] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // 3D Simulation Refs
  const inputRef = useRef<PlayerInputState>({
    moveX: 0,
    moveY: 0,
    sprint: false,
    jumpRequested: false,
    cameraYaw: 0.4,
    cameraPitch: 0.35,
  });
  const teleportRequestRef = useRef<{ x: number; z: number } | null>(null);
  const spawnPersonalVehicleRef = useRef(false);
  const toggleVehicleRef = useRef(false);
  const boardPassengerRef = useRef<string | null>(null);

  const [telemetry, setTelemetry] = useState<LocalPlayerTelemetry>({
    x: 88,
    y: 0,
    z: -16,
    rotY: 0,
    speed: 0,
    district: 'Ocean Boulevard',
    inVehicleId: null,
    nearVenueId: null,
    nearPlayerUid: null,
    nearVehicleId: null,
    passengerOfUid: null,
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  // 1. Firebase Auth Readiness Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setAccount(null);
        setNeedsRegistration(false);
        setInWorld(false);
        setAuthReady(true);
        return;
      }

      try {
        const res = await fetchUserAccount(user.uid);
        if (res.publicProfile && res.privateAccount) {
          setProfile(res.publicProfile);
          setAccount(res.privateAccount);
          setNeedsRegistration(false);
        } else {
          setNeedsRegistration(true);
        }
      } catch {
        setNeedsRegistration(true);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // 2. Firestore Live Subscriptions (only after Auth + Registration)
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile || !account) return;
    const uid = firebaseUser.uid;
    const unsubReqs = subscribeIncomingAndOutgoingRequests(uid, setRequests);
    const unsubRels = subscribeRelationships(uid, setRelationships);
    const unsubBlocks = subscribeBlocks(uid, setBlockedUids);
    return () => {
      unsubReqs();
      unsubRels();
      unsubBlocks();
    };
  }, [authReady, firebaseUser, profile?.uid, account?.uid]);

  // 3. Authoritative WebSocket Multiplayer Session
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile || !account) return;

    let cancelled = false;
    const mp = new MultiplayerManager();
    mpRef.current = mp;

    mp.onConnectionChange = (c) => {
      if (!cancelled) setWsConnected(c);
    };

    mp.onPlayersChanged = (map) => {
      if (!cancelled) setRemotePlayers(Array.from(map.values()));
    };

    mp.onSignal = (msg) => {
      if (cancelled) return;
      if (msg.type === 'direct:signal' && msg.fromUid) {
        if (msg.signal === 'wave') {
          audioEngine.playNotificationChime();
          showToast(`${msg.fromName} waved at you!`);
        } else if (msg.signal === 'hello') {
          audioEngine.playNotificationChime();
          showToast(`${msg.fromName}: "Hey! Are you exploring Vice City Bay too?"`);
        } else if (msg.signal === 'typing') {
          setTypingFromUid(msg.fromUid);
          window.setTimeout(() => setTypingFromUid(null), 2200);
        } else if (msg.signal === 'chat_notify') {
          audioEngine.playNotificationChime();
          showToast(`New message from ${msg.fromName}`);
        } else if (msg.signal === 'date_accepted' && msg.payload) {
          const p = msg.payload as { venueId?: string; kind?: SocialRequestKind };
          const venue = VENUES.find((v) => v.id === p.venueId);
          if (venue) {
            teleportRequestRef.current = { x: venue.position[0], z: venue.position[2] };
          }
          setActiveDate({
            partnerUid: msg.fromUid,
            partnerName: msg.fromName || 'Partner',
            venueId: p.venueId || 'starlight_cafe',
            kind: p.kind || 'cafe_date',
            startedAt: Date.now(),
            moments: [],
          });
          showToast(`${msg.fromName} accepted! Starting shared experience.`);
        } else if (msg.signal === 'ride_accepted') {
          boardPassengerRef.current = msg.fromUid;
          showToast(`Joined ${msg.fromName}'s vehicle.`);
        } else if (msg.signal === 'date_moment' && msg.payload) {
          showToast(`${msg.fromName}: ${String(msg.payload)}`);
        }
      } else if (msg.type === 'position:reconcile' && typeof msg.x === 'number' && typeof msg.z === 'number') {
        teleportRequestRef.current = { x: msg.x, z: msg.z };
      } else if (msg.type === 'error' && msg.message) {
        showToast(msg.message);
      }
    };

    firebaseUser.getIdToken().then((token) => {
      if (cancelled) return;
      mp.connect({
        token,
        uid: firebaseUser.uid,
        username: profile.username,
        avatar: profile.avatar,
        vehicleColor: profile.equippedVehicleColor,
        x: 88,
        z: -16,
      });
    });

    return () => {
      cancelled = true;
      mp.disconnect();
      mpRef.current = null;
    };
  }, [authReady, firebaseUser?.uid, Boolean(profile && account)]);

  // Fetch public bio/profile when inspecting a player
  useEffect(() => {
    if (!selectedPlayerUid || knownProfiles[selectedPlayerUid]) return;
    void fetchPublicProfile(selectedPlayerUid).then((p) => {
      if (p) {
        setKnownProfiles((prev) => ({ ...prev, [selectedPlayerUid]: p }));
      }
    });
  }, [selectedPlayerUid, knownProfiles]);

  // Global keyboard shortcuts (M = City Map, Esc = Close modal / Main Menu)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyM' && inWorld && !chatTarget && !selectedPlayerUid) {
        setActiveModal((m) => (m === 'map' ? null : 'map'));
      } else if (e.code === 'Escape') {
        if (selectedPlayerUid) setSelectedPlayerUid(null);
        else if (chatTarget) setChatTarget(null);
        else if (activeModal) setActiveModal(null);
        else if (inWorld) setInWorld(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inWorld, activeModal, chatTarget, selectedPlayerUid]);

  const handleSyncNetwork = useCallback(
    (payload: {
      x: number;
      y: number;
      z: number;
      rotY: number;
      animState: 'idle' | 'walk' | 'run' | 'jump' | 'dance' | 'wave' | 'sit' | 'drive';
      inVehicleId: string | null;
      isDriver: boolean;
      passengerOfUid: string | null;
      speed: number;
      venueTeleport?: boolean;
    }) => {
      if (!mpRef.current || !account) return;
      mpRef.current.sendMove({
        ...payload,
        status: account.privacyShowOnline ? 'online' : 'idle',
        vehicleColor: profile?.equippedVehicleColor || '#06b6d4',
      });
    },
    [account?.privacyShowOnline, profile?.equippedVehicleColor],
  );

  const handleAcceptRequest = useCallback(
    async (req: SocialRequest, decision: 'accepted' | 'declined') => {
      await respondToSocialRequest(req, decision);
      if (decision === 'accepted') {
        if (req.kind === 'city_ride') {
          boardPassengerRef.current = req.fromUid;
          mpRef.current?.sendDirectSignal(req.fromUid, 'ride_accepted');
          showToast(`Riding with ${req.fromName}! Press F anytime to exit.`);
        } else if (req.kind !== 'friend' && req.kind !== 'relationship_upgrade') {
          const venue = VENUES.find((v) => v.id === req.locationId) || VENUES[0];
          teleportRequestRef.current = { x: venue.position[0], z: venue.position[2] };
          setActiveDate({
            partnerUid: req.fromUid,
            partnerName: req.fromName,
            venueId: venue.id,
            kind: req.kind,
            startedAt: Date.now(),
            moments: [],
          });
          mpRef.current?.sendDirectSignal(req.fromUid, 'date_accepted', {
            venueId: venue.id,
            kind: req.kind,
          });
          showToast(`Date started at ${venue.name}!`);
        } else {
          showToast(`You and ${req.fromName} are now connected!`);
        }
      }
    },
    [showToast],
  );

  const pendingIncoming = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.toUid === firebaseUser?.uid &&
          r.status === 'pending' &&
          !blockedUids.includes(r.fromUid),
      ),
    [requests, firebaseUser?.uid, blockedUids],
  );

  const selectedPlayer = useMemo(
    () => (selectedPlayerUid ? remotePlayers.find((p) => p.uid === selectedPlayerUid) || null : null),
    [selectedPlayerUid, remotePlayers],
  );

  const activeChatRel = useMemo(() => {
    if (!chatTarget || !firebaseUser) return undefined;
    return relationships.find(
      (r) =>
        (r.uidA === firebaseUser.uid && r.uidB === chatTarget.uid) ||
        (r.uidB === firebaseUser.uid && r.uidA === chatTarget.uid),
    );
  }, [chatTarget, firebaseUser, relationships]);

  const isModalOpen = Boolean(activeModal || selectedPlayerUid || chatTarget);

  if (!authReady) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-[#070913] text-slate-100">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-400 to-fuchsia-500 flex items-center justify-center font-display font-bold text-slate-950 text-xl">
          V
        </div>
        <h1 className="font-display text-2xl font-bold tracking-wider mt-4 text-white">VICEVERSE</h1>
        <p className="text-xs text-slate-400 mt-1">Loading Vice City Bay...</p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#070913]">
      {/* Keep the interface responsive while the 3D world downloads separately. */}
      <Suspense
        fallback={
          <div
            className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center bg-[#080b18] text-slate-200"
            role="status"
            aria-live="polite"
          >
            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-950/60 px-5 py-4 backdrop-blur-xl">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-cyan-200/30 border-t-cyan-200" />
              <span>
                <span className="block text-xs font-semibold tracking-wide text-white">Preparing Vice City Bay</span>
                <span className="mt-0.5 block text-[10px] text-slate-400">Loading the 3D world…</span>
              </span>
            </div>
          </div>
        }
      >
        <GameWorld
          isMenuMode={!inWorld || !profile || !account}
          isModalOpen={isModalOpen}
          timeOfDay={timeOfDay}
          quality={account?.qualityPreset || 'medium'}
          selfUid={firebaseUser?.uid || ''}
          username={profile?.username || 'Citizen'}
          avatar={profile?.avatar || DEFAULT_AVATAR}
          equippedVehicleId={profile?.equippedVehicleId || 'breeze_cabrio'}
          equippedVehicleColor={profile?.equippedVehicleColor || '#06b6d4'}
          activeEmote={activeEmote}
          inputRef={inputRef}
          teleportRequestRef={teleportRequestRef}
          spawnPersonalVehicleRef={spawnPersonalVehicleRef}
          toggleVehicleRef={toggleVehicleRef}
          boardPassengerRef={boardPassengerRef}
          remotePlayers={remotePlayers}
          blockedUids={blockedUids}
          onTelemetry={setTelemetry}
          onSyncNetwork={handleSyncNetwork}
          onSelectRemotePlayer={(uid) => setSelectedPlayerUid(uid)}
          onInteractVenue={() => setActiveModal('dating')}
        />
      </Suspense>

      {/* Gate 1: Sign-In & 18+ Registration */}
      {(!firebaseUser || needsRegistration || !profile || !account) && (
        <UserAuthentication
          firebaseUser={firebaseUser}
          needsRegistration={needsRegistration}
          onRegistered={(pub, priv) => {
            setProfile(pub);
            setAccount(priv);
            setNeedsRegistration(false);
          }}
        />
      )}

      {/* Gate 2: Cinematic Main Menu */}
      {firebaseUser && profile && account && !inWorld && !activeModal && (
        <MainMenu
          profile={profile}
          account={account}
          onlineCount={remotePlayers.length + 1}
          timeOfDay={timeOfDay}
          onChangeTimeOfDay={setTimeOfDay}
          onStartPlaying={() => {
            setInWorld(true);
            audioEngine.startAmbientMusic();
          }}
          onOpenSection={(tab) => setActiveModal(tab)}
          onSignOut={() => {
            audioEngine.stopAmbientMusic();
            void signOut(auth);
          }}
        />
      )}

      {/* Gate 3: In-Game HUD & Mobile Controls */}
      {firebaseUser && profile && account && inWorld && (
        <>
          <GameHUD
            profile={profile}
            account={account}
            telemetry={telemetry}
            remotePlayers={remotePlayers.filter((p) => !blockedUids.includes(p.uid))}
            pendingRequests={pendingIncoming}
            activeDate={activeDate}
            wsConnected={wsConnected}
            isMuted={isMuted}
            onToggleMute={() => {
              const next = !isMuted;
              setIsMuted(next);
              audioEngine.setMuted(next);
            }}
            onTriggerEmote={(em) => {
              const next = activeEmote === em ? null : em;
              setActiveEmote(next);
              mpRef.current?.sendEmote(next);
              if (next) {
                window.setTimeout(() => {
                  setActiveEmote((curr) => (curr === next ? null : curr));
                }, 4000);
              }
            }}
            onOpenNearbyPlayer={(uid) => setSelectedPlayerUid(uid)}
            onOpenModal={(m) => setActiveModal(m)}
            onOpenMainMenu={() => setInWorld(false)}
            onRespondRequest={handleAcceptRequest}
            onOpenChatWith={(uid, name) => setChatTarget({ uid, name })}
            onDateMoment={(moment) => {
              if (!activeDate) return;
              mpRef.current?.sendDirectSignal(activeDate.partnerUid, 'date_moment', moment);
              showToast(`Moment shared with ${activeDate.partnerName}: ${moment}`);
            }}
            onEndDate={() => setActiveDate(null)}
            onSpawnVehicle={() => {
              spawnPersonalVehicleRef.current = true;
              showToast('Your vehicle has arrived nearby.');
            }}
          />

          {mobileControlsEnabled && !isModalOpen && (
            <MobileControls
              inputRef={inputRef}
              inVehicle={Boolean(telemetry.inVehicleId)}
              canInteract={Boolean(telemetry.nearPlayerUid || telemetry.nearVenueId)}
              onJump={() => {
                inputRef.current.jumpRequested = true;
              }}
              onToggleVehicle={() => {
                toggleVehicleRef.current = true;
              }}
              onInteract={() => {
                if (telemetry.nearPlayerUid) setSelectedPlayerUid(telemetry.nearPlayerUid);
                else if (telemetry.nearVenueId) setActiveModal('dating');
              }}
            />
          )}
        </>
      )}

      {/* Modals */}
      {firebaseUser && profile && account && activeModal === 'customize' && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 text-sm text-slate-300">
              Opening character studio…
            </div>
          }
        >
          <CharacterCustomizer
            initialAvatar={profile.avatar}
            initialUsername={profile.username}
            initialBio={profile.bio}
            ownedOutfits={account.ownedOutfits}
            onSave={async (data) => {
              await updatePublicProfile(firebaseUser.uid, {
                username: data.username,
                bio: data.bio,
                avatar: data.avatar,
              });
              setProfile((p) => (p ? { ...p, ...data } : p));
              mpRef.current?.sendProfileUpdate({
                username: data.username,
                avatar: data.avatar,
                vehicleColor: profile.equippedVehicleColor,
              });
              showToast('Appearance saved.');
            }}
            onClose={() => setActiveModal(null)}
          />
        </Suspense>
      )}

      {firebaseUser && profile && account && (activeModal === 'social' || activeModal === 'dating') && (
        <DatingAndRelationships
          initialTab={activeModal}
          selfUid={firebaseUser.uid}
          requests={requests}
          relationships={relationships}
          knownProfiles={knownProfiles}
          remotePlayers={remotePlayers.filter((p) => !blockedUids.includes(p.uid))}
          onClose={() => setActiveModal(null)}
          onTeleportToVenue={(venueId) => {
            const v = VENUES.find((item) => item.id === venueId);
            if (v) {
              teleportRequestRef.current = { x: v.position[0], z: v.position[2] };
              setInWorld(true);
              audioEngine.startAmbientMusic();
            }
          }}
          onInviteToVenue={async (toUid, toName, kind, venueId) => {
            await sendSocialRequest({
              fromUid: firebaseUser.uid,
              fromName: profile.username,
              toUid,
              toName,
              kind,
              locationId: venueId,
            });
          }}
          onOpenChat={(uid, name) => setChatTarget({ uid, name })}
          onAcceptDateSession={(req) => {
            void handleAcceptRequest(req, 'accepted');
          }}
        />
      )}

      {firebaseUser &&
        profile &&
        account &&
        (activeModal === 'garage' || activeModal === 'marketplace' || activeModal === 'settings') && (
          <GarageAndMarketplace
            mode={activeModal}
            profile={profile}
            account={account}
            timeOfDay={timeOfDay}
            mobileControlsEnabled={mobileControlsEnabled}
            isMuted={isMuted}
            onSelectVehicle={async (vehicleId, color) => {
              await updatePublicProfile(firebaseUser.uid, {
                equippedVehicleId: vehicleId,
                equippedVehicleColor: color,
              });
              setProfile((p) =>
                p ? { ...p, equippedVehicleId: vehicleId, equippedVehicleColor: color } : p,
              );
              mpRef.current?.sendProfileUpdate({
                username: profile.username,
                avatar: profile.avatar,
                vehicleColor: color,
              });
            }}
            onPurchaseItem={async (itemId, category, price) => {
              if (account.viceCoins < price) return;
              const nextCoins = account.viceCoins - price;
              const updates: Partial<PrivateAccount> = { viceCoins: nextCoins };
              if (category === 'outfit') {
                updates.ownedOutfits = Array.from(new Set([...account.ownedOutfits, itemId]));
              } else if (category === 'vehicle') {
                updates.ownedVehicles = Array.from(new Set([...account.ownedVehicles, itemId]));
              } else if (category === 'emote') {
                updates.ownedEmotes = Array.from(new Set([...account.ownedEmotes, itemId]));
              } else if (category === 'apartment') {
                updates.ownedApartments = Array.from(new Set([...account.ownedApartments, itemId]));
              }
              await updatePrivateAccount(firebaseUser.uid, updates);
              setAccount((a) => (a ? { ...a, ...updates } : a));
            }}
            onChangeTimeOfDay={setTimeOfDay}
            onChangeQuality={async (q: QualityPreset) => {
              await updatePrivateAccount(firebaseUser.uid, { qualityPreset: q });
              setAccount((a) => (a ? { ...a, qualityPreset: q } : a));
            }}
            onToggleMobileControls={setMobileControlsEnabled}
            onToggleMute={(muted) => {
              setIsMuted(muted);
              audioEngine.setMuted(muted);
            }}
            onUpdatePrivacy={async (allowInvites, showOnline) => {
              await updatePrivateAccount(firebaseUser.uid, {
                privacyAllowInvites: allowInvites,
                privacyShowOnline: showOnline,
              });
              setAccount((a) =>
                a ? { ...a, privacyAllowInvites: allowInvites, privacyShowOnline: showOnline } : a,
              );
            }}
            onSpawnVehicle={() => {
              spawnPersonalVehicleRef.current = true;
              setInWorld(true);
            }}
            onClose={() => setActiveModal(null)}
          />
        )}

      {activeModal === 'map' && (
        <CityMapModal
          playerX={telemetry.x}
          playerZ={telemetry.z}
          remotePlayers={remotePlayers.filter((p) => !blockedUids.includes(p.uid))}
          onFastTravel={(x, z) => {
            teleportRequestRef.current = { x, z };
            showToast('Fast travelled across Vice City Bay.');
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {firebaseUser && profile && account && selectedPlayer && (
        <InteractionManager
          selfUid={firebaseUser.uid}
          targetPlayer={selectedPlayer}
          targetProfile={knownProfiles[selectedPlayer.uid] || null}
          onClose={() => setSelectedPlayerUid(null)}
          onWave={(uid) => {
            setActiveEmote('wave');
            mpRef.current?.sendEmote('wave');
            mpRef.current?.sendDirectSignal(uid, 'wave');
            window.setTimeout(() => setActiveEmote(null), 2500);
          }}
          onSayHello={(uid) => {
            mpRef.current?.sendDirectSignal(uid, 'hello');
          }}
          onSendRequest={async (uid, name, kind, locationId) => {
            await sendSocialRequest({
              fromUid: firebaseUser.uid,
              fromName: profile.username,
              toUid: uid,
              toName: name,
              kind,
              locationId,
            });
          }}
          onOpenChat={(uid, name) => setChatTarget({ uid, name })}
          onSendGift={async (uid, name) => {
            if (account.viceCoins < 50) {
              showToast('Not enough ViceCoins (50 VC needed).');
              return;
            }
            const nextCoins = account.viceCoins - 50;
            await updatePrivateAccount(firebaseUser.uid, { viceCoins: nextCoins });
            setAccount((a) => (a ? { ...a, viceCoins: nextCoins } : a));
            await sendPrivateMessage(
              firebaseUser.uid,
              uid,
              `${profile.username} sent you a Sunset Rose virtual gift!`,
              'gift',
            );
            mpRef.current?.sendDirectSignal(uid, 'chat_notify');
            showToast(`Sent gift to ${name}`);
          }}
          onBlocked={(uid) => {
            setBlockedUids((prev) => [...prev, uid]);
            showToast('Player blocked.');
          }}
        />
      )}

      {firebaseUser && profile && chatTarget && (
        <ChatSystem
          selfUid={firebaseUser.uid}
          partnerUid={chatTarget.uid}
          partnerName={chatTarget.name}
          district={telemetry.district}
          venueName={activeDate ? VENUES.find((v) => v.id === activeDate.venueId)?.name : undefined}
          relationshipStage={activeChatRel?.stage || 'strangers'}
          partnerIsTyping={typingFromUid === chatTarget.uid}
          onNotifyTyping={(toUid) => mpRef.current?.sendDirectSignal(toUid, 'typing')}
          onNotifyMessage={(toUid) => mpRef.current?.sendDirectSignal(toUid, 'chat_notify')}
          onBlocked={(uid) => setBlockedUids((prev) => [...prev, uid])}
          onClose={() => setChatTarget(null)}
        />
      )}

      {/* Non-intrusive Toast Notification */}
      {toast && (
        <div className="fixed bottom-24 right-4 z-50 px-4 py-2.5 rounded-xl bg-[#0b1020]/95 border border-cyan-400/40 text-xs font-medium text-cyan-100 shadow-xl max-w-xs">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ViceverseApp />
    </ErrorBoundary>
  );
}
