import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  AbTest,
  CommentEntry,
  FlowWorkflow,
  LanguageCode,
  ScheduledPost,
  StudioProject,
} from '../types/studio';

const LOCAL_KEYS = {
  projects: 'karsastudio_projects_v1',
  schedules: 'karsastudio_schedules_v1',
  abTests: 'karsastudio_ab_v1',
  comments: 'karsastudio_comments_v1',
  workflow: 'karsastudio_workflow_v1',
  theme: 'karsastudio_theme_v1',
  lang: 'karsastudio_lang_v1',
};

export function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeLocalJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export { LOCAL_KEYS };

export async function syncUserProfile(
  uid: string,
  displayName: string,
  photoURL: string | null,
  preferredLang: LanguageCode,
  theme: 'light' | 'dark'
) {
  if (!db) return;
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    const baseData = {
      uid,
      displayName: (displayName || 'Kreator').slice(0, 100),
      ...(photoURL ? { photoURL: photoURL.slice(0, 500) } : {}),
      preferredLang,
      theme,
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(ref, { ...baseData, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, baseData);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

export function subscribeOwnerCollection<T>(
  collectionName: string,
  uid: string,
  onData: (items: T[]) => void
) {
  if (!db) return () => {};
  const q = query(
    collection(db, collectionName),
    where('ownerId', '==', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
      onData(rows);
    },
    (error) => {
      console.warn(`Firestore listener (${collectionName}) paused:`, error.message);
    }
  );
}

export async function upsertProjectCloud(project: StudioProject, uid: string) {
  if (!db) return;
  const path = `projects/${project.id}`;
  try {
    const ref = doc(db, 'projects', project.id);
    const snap = await getDoc(ref);
    const safeScenes = project.scenes.slice(0, 20).map((scene) => {
      const cleaned = stripUndefined({ ...scene });
      // Never store raw base64 audio blobs in Firestore documents (1MB limit)
      if (typeof cleaned.voiceOverUrl === 'string' && cleaned.voiceOverUrl.startsWith('data:')) {
        delete cleaned.voiceOverUrl;
      }
      // Never persist local session-only blob video clip URLs to Firestore
      if (cleaned.bgVideoUrl) {
        delete cleaned.bgVideoUrl;
      }
      if (cleaned.bgType === 'video') {
        cleaned.bgType = cleaned.bgImage ? 'image' : 'gradient';
      }
      // Prevent oversized base64 data URLs from exceeding Firestore's 1MB document limit
      if (typeof cleaned.bgImage === 'string' && cleaned.bgImage.startsWith('data:') && cleaned.bgImage.length > 180_000) {
        cleaned.bgImage = '';
        cleaned.bgType = 'gradient';
      }
      return cleaned;
    });
    const safeThumb =
      project.thumbnailImage && !project.thumbnailImage.startsWith('data:')
        ? project.thumbnailImage.slice(0, 500)
        : '';

    const payload = {
      ownerId: uid,
      title: project.title.slice(0, 140) || 'Proyek Tanpa Judul',
      description: (project.description || '').slice(0, 1500),
      aspectRatio: project.aspectRatio,
      resolution: project.resolution,
      fps: Math.max(24, Math.min(60, Math.round(project.fps))),
      status: project.status,
      soundtrackPreset: (project.soundtrackPreset || 'none').slice(0, 60),
      colorFilter: (project.colorFilter || 'natural').slice(0, 60),
      language: (project.language || 'id').slice(0, 16),
      thumbnailImage: safeThumb,
      copyrightSafe: Boolean(project.copyrightSafe),
      durationSec: Math.max(1, Math.min(3600, Number(project.durationSec) || 4)),
      scenes: safeScenes,
      tags: (project.tags || []).slice(0, 30).map((t) => String(t).slice(0, 60)),
      updatedAt: serverTimestamp(),
    };

    if (!snap.exists()) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteDocCloud(collectionName: string, id: string) {
  if (!db) return;
  const path = `${collectionName}/${id}`;
  try {
    await deleteDoc(doc(db, collectionName, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function upsertScheduleCloud(item: ScheduledPost, uid: string) {
  if (!db) return;
  const path = `schedules/${item.id}`;
  try {
    const ref = doc(db, 'schedules', item.id);
    const snap = await getDoc(ref);
    const payload = {
      ownerId: uid,
      title: item.title.slice(0, 140) || 'Jadwal Video',
      platform: item.platform,
      scheduledAt: item.scheduledAt.slice(0, 64),
      timezone: item.timezone,
      caption: (item.caption || '').slice(0, 1500),
      hashtags: (item.hashtags || '').slice(0, 400),
      status: item.status,
      optimalSlot: Boolean(item.optimalSlot),
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertAbTestCloud(test: AbTest, uid: string) {
  if (!db) return;
  const path = `abTests/${test.id}`;
  try {
    const ref = doc(db, 'abTests', test.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        name: test.name.slice(0, 120),
        variantATitle: test.variantATitle.slice(0, 140),
        variantBTitle: test.variantBTitle.slice(0, 140),
        variantAColor: test.variantAColor.slice(0, 32),
        variantBColor: test.variantBColor.slice(0, 32),
        impressionsA: Math.max(0, Math.round(test.impressionsA)),
        clicksA: Math.max(0, Math.min(Math.round(test.impressionsA), Math.round(test.clicksA))),
        impressionsB: Math.max(0, Math.round(test.impressionsB)),
        clicksB: Math.max(0, Math.min(Math.round(test.impressionsB), Math.round(test.clicksB))),
        status: test.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingStatus = snap.data().status;
      if (existingStatus === 'completed') return;
      if (test.status === 'completed') {
        await updateDoc(ref, { status: 'completed', updatedAt: serverTimestamp() });
      } else {
        await updateDoc(ref, {
          impressionsA: Math.max(0, Math.round(test.impressionsA)),
          clicksA: Math.max(0, Math.min(Math.round(test.impressionsA), Math.round(test.clicksA))),
          impressionsB: Math.max(0, Math.round(test.impressionsB)),
          clicksB: Math.max(0, Math.min(Math.round(test.impressionsB), Math.round(test.clicksB))),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertCommentCloud(comment: CommentEntry, uid: string) {
  if (!db) return;
  const path = `comments/${comment.id}`;
  try {
    const ref = doc(db, 'comments', comment.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        videoTitle: (comment.videoTitle || '').slice(0, 140),
        authorName: (comment.authorName || 'Penonton').slice(0, 80),
        commentText: comment.commentText.slice(0, 1000),
        sentiment: comment.sentiment,
        sentimentReason: (comment.sentimentReason || '').slice(0, 300),
        aiReply: (comment.aiReply || '').slice(0, 1000),
        status: comment.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        sentiment: comment.sentiment,
        sentimentReason: (comment.sentimentReason || '').slice(0, 300),
        aiReply: (comment.aiReply || '').slice(0, 1000),
        status: comment.status,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertWorkflowCloud(wf: FlowWorkflow, uid: string) {
  if (!db) return;
  const path = `workflows/${wf.id}`;
  try {
    const ref = doc(db, 'workflows', wf.id);
    const snap = await getDoc(ref);
    const payload = {
      ownerId: uid,
      name: wf.name.slice(0, 120) || 'Alur Kerja Baru',
      niche: (wf.niche || '').slice(0, 120),
      language: (wf.language || 'id').slice(0, 16),
      videoCount: Math.max(1, Math.min(20, Math.round(wf.videoCount))),
      steps: stripUndefined(wf.steps.slice(0, 12)),
      lastRunSummary: (wf.lastRunSummary || '').slice(0, 2000),
      status: wf.status,
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
