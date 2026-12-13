import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { DEFAULT_AVATAR } from '../shared/worldData';
import type {
  AvatarConfig,
  ChatMessage,
  PrivateAccount,
  PublicProfile,
  QualityPreset,
  RelationshipRecord,
  RelationshipStage,
  SocialRequest,
  SocialRequestKind,
} from '../types/game';

export function getPairId(uid1: string, uid2: string): string {
  return uid1 < uid2 ? `${uid1}_${uid2}` : `${uid2}_${uid1}`;
}

export function getSortedPair(uid1: string, uid2: string): [string, string] {
  return uid1 < uid2 ? [uid1, uid2] : [uid2, uid1];
}

export async function fetchUserAccount(uid: string): Promise<{
  publicProfile: PublicProfile | null;
  privateAccount: PrivateAccount | null;
}> {
  const pubPath = `publicProfiles/${uid}`;
  const privPath = `users/${uid}/private/account`;
  let publicProfile: PublicProfile | null = null;
  let privateAccount: PrivateAccount | null = null;

  try {
    const pubSnap = await getDoc(doc(db, 'publicProfiles', uid));
    if (pubSnap.exists()) {
      publicProfile = pubSnap.data() as PublicProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, pubPath);
  }

  try {
    const privSnap = await getDoc(doc(db, 'users', uid, 'private', 'account'));
    if (privSnap.exists()) {
      privateAccount = privSnap.data() as PrivateAccount;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, privPath);
  }

  return { publicProfile, privateAccount };
}

export async function fetchPublicProfile(uid: string): Promise<PublicProfile | null> {
  const path = `publicProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', uid));
    return snap.exists() ? (snap.data() as PublicProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function createPlayerRegistration(params: {
  uid: string;
  email: string;
  username: string;
  birthYear: number;
  avatar?: AvatarConfig;
}): Promise<{ publicProfile: PublicProfile; privateAccount: PrivateAccount }> {
  const cleanName = params.username.replace(/[^a-zA-Z0-9_ ]/g, '').trim().slice(0, 24) || 'Traveler';
  const avatar = params.avatar || DEFAULT_AVATAR;

  const publicData: PublicProfile = {
    uid: params.uid,
    username: cleanName.length >= 2 ? cleanName : `${cleanName}_1`,
    bio: 'Exploring the neon shores of Vice City Bay.',
    status: 'online',
    district: 'Ocean Boulevard',
    avatar,
    equippedVehicleId: 'breeze_cabrio',
    equippedVehicleColor: '#06b6d4',
    isAgeVerified: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const privateData: PrivateAccount = {
    uid: params.uid,
    email: params.email.slice(0, 120),
    birthYear: Math.min(2008, Math.max(1900, Math.floor(params.birthYear))),
    isAgeVerified: true,
    viceCoins: 2500,
    ownedVehicles: ['breeze_cabrio'],
    ownedOutfits: ['resort_linen'],
    ownedEmotes: ['wave', 'sit'],
    ownedApartments: [],
    privacyAllowInvites: true,
    privacyShowOnline: true,
    qualityPreset: 'medium',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'publicProfiles', params.uid), publicData);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `publicProfiles/${params.uid}`);
  }

  try {
    await setDoc(doc(db, 'users', params.uid, 'private', 'account'), privateData);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${params.uid}/private/account`);
  }

  return { publicProfile: publicData, privateAccount: privateData };
}

export async function updatePublicProfile(
  uid: string,
  updates: Partial<
    Pick<
      PublicProfile,
      'username' | 'bio' | 'status' | 'district' | 'avatar' | 'equippedVehicleId' | 'equippedVehicleColor'
    >
  >,
): Promise<void> {
  const path = `publicProfiles/${uid}`;
  try {
    await updateDoc(doc(db, 'publicProfiles', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updatePrivateAccount(
  uid: string,
  updates: Partial<
    Pick<
      PrivateAccount,
      | 'viceCoins'
      | 'ownedVehicles'
      | 'ownedOutfits'
      | 'ownedEmotes'
      | 'ownedApartments'
      | 'privacyAllowInvites'
      | 'privacyShowOnline'
      | 'qualityPreset'
    >
  >,
): Promise<void> {
  const path = `users/${uid}/private/account`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'account'), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function sendSocialRequest(params: {
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  kind: SocialRequestKind;
  locationId?: string;
  targetStage?: string;
}): Promise<string> {
  const reqId = `req_${Date.now()}_${params.fromUid.slice(0, 6)}_${params.toUid.slice(0, 6)}`;
  const path = `socialRequests/${reqId}`;
  try {
    await setDoc(doc(db, 'socialRequests', reqId), {
      id: reqId,
      fromUid: params.fromUid,
      fromName: params.fromName.slice(0, 24),
      toUid: params.toUid,
      toName: params.toName.slice(0, 24),
      kind: params.kind,
      status: 'pending',
      locationId: (params.locationId || '').slice(0, 40),
      targetStage: (params.targetStage || '').slice(0, 30),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return reqId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function respondToSocialRequest(
  request: SocialRequest,
  decision: 'accepted' | 'declined' | 'cancelled',
): Promise<void> {
  const path = `socialRequests/${request.id}`;
  try {
    await updateDoc(doc(db, 'socialRequests', request.id), {
      status: decision,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }

  if (decision === 'accepted') {
    const relId = getPairId(request.fromUid, request.toUid);
    const [uidA, uidB] = getSortedPair(request.fromUid, request.toUid);
    const relRef = doc(db, 'relationships', relId);
    try {
      const existing = await getDoc(relRef);
      if (!existing.exists()) {
        await setDoc(relRef, {
          uidA,
          uidB,
          stage: 'friends',
          affinityPoints: 25,
          sharedMemories: [`Met in Vice City Bay (${request.kind.replace('_', ' ')})`],
          coupleTitle: '',
          initiatedBy: request.fromUid,
          pendingStageProposal: '',
          proposalBy: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const prev = existing.data() as RelationshipRecord;
        const nextMemories = [
          ...prev.sharedMemories,
          `Shared ${request.kind.replace('_', ' ')} at ${request.locationId || 'Vice City Bay'}`,
        ].slice(-20);
        await updateDoc(relRef, {
          affinityPoints: Math.min(100000, (prev.affinityPoints || 0) + 15),
          sharedMemories: nextMemories,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `relationships/${relId}`);
    }
  }
}

export async function proposeRelationshipStage(
  selfUid: string,
  partnerUid: string,
  targetStage: RelationshipStage,
): Promise<void> {
  const relId = getPairId(selfUid, partnerUid);
  const path = `relationships/${relId}`;
  try {
    await updateDoc(doc(db, 'relationships', relId), {
      pendingStageProposal: targetStage,
      proposalBy: selfUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function acceptRelationshipStageProposal(
  rel: RelationshipRecord,
): Promise<void> {
  if (!rel.pendingStageProposal) return;
  const relId = getPairId(rel.uidA, rel.uidB);
  const path = `relationships/${relId}`;
  const stageLabel = rel.pendingStageProposal.replace('_', ' ');
  const nextMemories = [...rel.sharedMemories, `Became ${stageLabel} together`].slice(-20);
  try {
    await updateDoc(doc(db, 'relationships', relId), {
      stage: rel.pendingStageProposal,
      pendingStageProposal: '',
      proposalBy: '',
      affinityPoints: Math.min(100000, rel.affinityPoints + 50),
      sharedMemories: nextMemories,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateCoupleTitle(
  selfUid: string,
  partnerUid: string,
  coupleTitle: string,
): Promise<void> {
  const relId = getPairId(selfUid, partnerUid);
  try {
    await updateDoc(doc(db, 'relationships', relId), {
      coupleTitle: coupleTitle.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `relationships/${relId}`);
  }
}

export async function sendPrivateMessage(
  selfUid: string,
  partnerUid: string,
  text: string,
  kind: 'text' | 'suggested' | 'gift' | 'date_moment' = 'text',
): Promise<void> {
  const convId = getPairId(selfUid, partnerUid);
  const [uidA, uidB] = getSortedPair(selfUid, partnerUid);
  const convRef = doc(db, 'conversations', convId);
  const cleanText = text.trim().slice(0, 500);
  if (!cleanText) return;

  try {
    const convSnap = await getDoc(convRef);
    if (!convSnap.exists()) {
      await setDoc(convRef, {
        uidA,
        uidB,
        lastMessagePreview: cleanText.slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(convRef, {
        lastMessagePreview: cleanText.slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
  }

  const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const msgPath = `conversations/${convId}/messages/${msgId}`;
  try {
    await setDoc(doc(db, 'conversations', convId, 'messages', msgId), {
      senderId: selfUid,
      text: cleanText,
      kind,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, msgPath);
  }
}

export function subscribeConversationMessages(
  selfUid: string,
  partnerUid: string,
  onMessages: (messages: ChatMessage[]) => void,
): Unsubscribe {
  const convId = getPairId(selfUid, partnerUid);
  const path = `conversations/${convId}/messages`;
  const q = query(
    collection(db, 'conversations', convId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(60),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: ChatMessage[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ChatMessage, 'id'>),
      }));
      onMessages(items);
    },
    (error) => {
      // If conversation document doesn't exist yet, treat gracefully as empty list
      if (String(error?.message || '').toLowerCase().includes('permission')) {
        onMessages([]);
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeIncomingAndOutgoingRequests(
  uid: string,
  onUpdate: (requests: SocialRequest[]) => void,
): Unsubscribe {
  let incoming: SocialRequest[] = [];
  let outgoing: SocialRequest[] = [];

  const emitMerged = () => {
    const map = new Map<string, SocialRequest>();
    for (const r of [...incoming, ...outgoing]) map.set(r.id, r);
    onUpdate(Array.from(map.values()));
  };

  const unsubIn = onSnapshot(
    query(collection(db, 'socialRequests'), where('toUid', '==', uid), limit(30)),
    (snap) => {
      incoming = snap.docs.map((d) => d.data() as SocialRequest);
      emitMerged();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'socialRequests'),
  );

  const unsubOut = onSnapshot(
    query(collection(db, 'socialRequests'), where('fromUid', '==', uid), limit(30)),
    (snap) => {
      outgoing = snap.docs.map((d) => d.data() as SocialRequest);
      emitMerged();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'socialRequests'),
  );

  return () => {
    unsubIn();
    unsubOut();
  };
}

export function subscribeRelationships(
  uid: string,
  onUpdate: (rels: RelationshipRecord[]) => void,
): Unsubscribe {
  let listA: RelationshipRecord[] = [];
  let listB: RelationshipRecord[] = [];

  const emit = () => {
    const map = new Map<string, RelationshipRecord>();
    for (const r of [...listA, ...listB]) map.set(r.id, r);
    onUpdate(Array.from(map.values()));
  };

  const unsubA = onSnapshot(
    query(collection(db, 'relationships'), where('uidA', '==', uid), limit(40)),
    (snap) => {
      listA = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RelationshipRecord, 'id'>) }));
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'relationships'),
  );

  const unsubB = onSnapshot(
    query(collection(db, 'relationships'), where('uidB', '==', uid), limit(40)),
    (snap) => {
      listB = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RelationshipRecord, 'id'>) }));
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'relationships'),
  );

  return () => {
    unsubA();
    unsubB();
  };
}

export function subscribeBlocks(uid: string, onUpdate: (blockedUids: string[]) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'blocks'), where('blockerUid', '==', uid), limit(50)),
    (snap) => {
      onUpdate(snap.docs.map((d) => String(d.data().blockedUid || '')));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'blocks'),
  );
}

export async function blockPlayer(selfUid: string, targetUid: string): Promise<void> {
  const blockId = `${selfUid}_${targetUid}`;
  try {
    await setDoc(doc(db, 'blocks', blockId), {
      blockerUid: selfUid,
      blockedUid: targetUid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `blocks/${blockId}`);
  }
}

export async function unblockPlayer(selfUid: string, targetUid: string): Promise<void> {
  const blockId = `${selfUid}_${targetUid}`;
  try {
    await deleteDoc(doc(db, 'blocks', blockId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `blocks/${blockId}`);
  }
}

export async function submitSafetyReport(params: {
  reporterUid: string;
  reportedUid: string;
  reason: 'harassment' | 'spam' | 'inappropriate_chat' | 'underage_concern' | 'position_spoofing' | 'other';
  details: string;
}): Promise<void> {
  const repId = `rep_${Date.now()}_${params.reporterUid.slice(0, 6)}`;
  try {
    await setDoc(doc(db, 'reports', repId), {
      reporterUid: params.reporterUid,
      reportedUid: params.reportedUid,
      reason: params.reason,
      details: params.details.trim().slice(0, 400) || 'Reported from in-game menu.',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${repId}`);
  }
}

export async function saveQualityPreset(uid: string, preset: QualityPreset): Promise<void> {
  await updatePrivateAccount(uid, { qualityPreset: preset });
}
