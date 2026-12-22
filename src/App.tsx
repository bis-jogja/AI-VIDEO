import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  BarChart3,
  Calendar,
  Film,
  Globe,
  Home,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Sparkles,
  Sun,
  Wifi,
  WifiOff,
  Workflow,
  X,
} from 'lucide-react';
import {
  AbTest,
  ActiveWorkspace,
  CommentEntry,
  ExportResolution,
  FlowWorkflow,
  LanguageCode,
  ScheduledPost,
  STUDIO_MEDIA,
  StudioProject,
} from './types/studio';
import { auth, signInWithGoogle, signOutUser, testConnection } from './lib/firebase';
import { getStrings, LANGUAGE_OPTIONS } from './lib/i18n';
import {
  createStarterProject,
  STARTER_AB_TESTS,
  STARTER_COMMENTS,
  STARTER_SCHEDULES,
  STARTER_WORKFLOW,
} from './lib/defaultData';
import {
  deleteDocCloud,
  LOCAL_KEYS,
  readLocalJson,
  subscribeOwnerCollection,
  syncUserProfile,
  upsertAbTestCloud,
  upsertCommentCloud,
  upsertProjectCloud,
  upsertScheduleCloud,
  upsertWorkflowCloud,
  writeLocalJson,
} from './lib/studioStore';
import { OverviewView } from './components/OverviewView';
import { VideoEditorView } from './components/VideoEditorView';
import { AiStudioView } from './components/AiStudioView';
import { FlowAutomationView } from './components/FlowAutomationView';
import { YouTubeStudioView } from './components/YouTubeStudioView';
import { ScheduleSocialView } from './components/ScheduleSocialView';
import { RenderQueueView } from './components/RenderQueueView';
import {
  createRenderJob,
  renderProjectToVideoBlob,
  RenderQueueJob,
} from './lib/batchRenderer';

export default function App() {
  const [workspace, setWorkspace] = useState<ActiveWorkspace>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    readLocalJson<'light' | 'dark'>(LOCAL_KEYS.theme, 'dark')
  );
  const [language, setLanguage] = useState<LanguageCode>(() =>
    readLocalJson<LanguageCode>(LOCAL_KEYS.lang, 'id')
  );
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [projects, setProjects] = useState<StudioProject[]>(() =>
    readLocalJson<StudioProject[]>(LOCAL_KEYS.projects, [createStarterProject('local')])
  );
  const [activeProject, setActiveProject] = useState<StudioProject>(() => {
    const stored = readLocalJson<StudioProject[]>(LOCAL_KEYS.projects, []);
    return stored[0] || createStarterProject('local');
  });
  const [schedules, setSchedules] = useState<ScheduledPost[]>(() =>
    readLocalJson<ScheduledPost[]>(LOCAL_KEYS.schedules, STARTER_SCHEDULES)
  );
  const [abTests, setAbTests] = useState<AbTest[]>(() =>
    readLocalJson<AbTest[]>(LOCAL_KEYS.abTests, STARTER_AB_TESTS)
  );
  const [comments, setComments] = useState<CommentEntry[]>(() =>
    readLocalJson<CommentEntry[]>(LOCAL_KEYS.comments, STARTER_COMMENTS)
  );
  const [workflow, setWorkflow] = useState<FlowWorkflow>(() =>
    readLocalJson<FlowWorkflow>(LOCAL_KEYS.workflow, STARTER_WORKFLOW)
  );
  const [renderJobs, setRenderJobs] = useState<RenderQueueJob[]>([]);
  const [renderConcurrency, setRenderConcurrency] = useState<number>(2);
  const [isQueueRunning, setIsQueueRunning] = useState<boolean>(false);
  const queueAbortRef = useRef<AbortController | null>(null);
  const renderJobsRef = useRef<RenderQueueJob[]>([]);

  useEffect(() => {
    renderJobsRef.current = renderJobs;
  }, [renderJobs]);

  const handleEnqueueProjects = (
    selected: StudioProject[],
    resolution: ExportResolution,
    fps: number
  ) => {
    const newJobs = selected.map((proj) => createRenderJob(proj, resolution, fps));
    setRenderJobs((prev) => [...prev, ...newJobs]);
  };

  const handleStartQueue = async () => {
    if (isQueueRunning) return;
    const queuedExists = renderJobsRef.current.some((j) => j.status === 'queued');
    if (!queuedExists) return;

    const controller = new AbortController();
    queueAbortRef.current = controller;
    setIsQueueRunning(true);

    const activeWorkers = new Set<Promise<void>>();

    const pickNextQueued = () => {
      const next = renderJobsRef.current.find((j) => j.status === 'queued');
      if (!next) return null;
      renderJobsRef.current = renderJobsRef.current.map((j) =>
        j.id === next.id ? { ...j, status: 'rendering', progress: 1, error: undefined } : j
      );
      setRenderJobs((prev) =>
        prev.map((j) =>
          j.id === next.id ? { ...j, status: 'rendering', progress: 1, error: undefined } : j
        )
      );
      return next;
    };

    const runOne = async (job: RenderQueueJob) => {
      try {
        const result = await renderProjectToVideoBlob(
          job,
          (pct) => {
            setRenderJobs((prev) =>
              prev.map((j) => (j.id === job.id ? { ...j, progress: pct } : j))
            );
          },
          controller.signal
        );
        setRenderJobs((prev) =>
          prev.map((j) =>
            j.id === job.id
              ? {
                  ...j,
                  status: 'completed',
                  progress: 100,
                  blobUrl: result.blobUrl,
                  fileName: result.fileName,
                  sizeBytes: result.sizeBytes,
                  renderTimeSec: result.renderTimeSec,
                  mimeExt: result.mimeExt,
                }
              : j
          )
        );
      } catch (err) {
        const cancelled = controller.signal.aborted;
        const msg = err instanceof Error ? err.message : 'Gagal merender video.';
        setRenderJobs((prev) =>
          prev.map((j) =>
            j.id === job.id
              ? { ...j, status: cancelled ? 'cancelled' : 'failed', error: msg }
              : j
          )
        );
      }
    };

    while (!controller.signal.aborted) {
      while (activeWorkers.size < renderConcurrency && !controller.signal.aborted) {
        const nextJob = pickNextQueued();
        if (!nextJob) break;
        const task = runOne(nextJob).finally(() => {
          activeWorkers.delete(task);
        });
        activeWorkers.add(task);
      }
      if (activeWorkers.size === 0) break;
      await Promise.race(activeWorkers);
    }

    await Promise.allSettled(activeWorkers);
    queueAbortRef.current = null;
    setIsQueueRunning(false);
  };

  const handleCancelAllQueue = () => {
    queueAbortRef.current?.abort();
    setRenderJobs((prev) =>
      prev.map((j) =>
        j.status === 'rendering' || j.status === 'queued'
          ? { ...j, status: 'cancelled', error: 'Dibatalkan oleh pengguna.' }
          : j
      )
    );
  };

  const handleRetryJob = (jobId: string) => {
    setRenderJobs((prev) =>
      prev.map((j) => (j.id === jobId ? { ...j, status: 'queued', progress: 0, error: undefined } : j))
    );
  };

  const handleRemoveJob = (jobId: string) => {
    setRenderJobs((prev) => {
      const target = prev.find((j) => j.id === jobId);
      if (target?.blobUrl) URL.revokeObjectURL(target.blobUrl);
      return prev.filter((j) => j.id !== jobId);
    });
  };

  const handleClearCompletedJobs = () => {
    setRenderJobs((prev) => {
      prev.forEach((j) => {
        if (j.status === 'completed' && j.blobUrl) URL.revokeObjectURL(j.blobUrl);
      });
      return prev.filter((j) => j.status !== 'completed');
    });
  };

  const t = useMemo(() => getStrings(language), [language]);
  const ownerId = user?.uid || 'local';

  // Apply Tailwind .dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    writeLocalJson(LOCAL_KEYS.theme, theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language === 'en' ? 'en' : 'id';
    writeLocalJson(LOCAL_KEYS.lang, language);
  }, [language]);

  // Monitor real browser connectivity
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Auth listener & Firestore startup connectivity check
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    void testConnection();
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        const suffix = currentUser.uid.slice(0, 10);
        const scopeStarterId = (id: string) =>
          /^(proj_starter_|flow_starter_|sch_demo_|ab_demo_|cmt_demo_)/.test(id) && !id.endsWith(`_${suffix}`)
            ? `${id.replace(/_[a-zA-Z0-9]{10}$/, '')}_${suffix}`.slice(0, 100)
            : id;

        setProjects((prev) =>
          prev.map((p) => ({ ...p, id: scopeStarterId(p.id), ownerId: p.ownerId === 'local' ? currentUser.uid : p.ownerId }))
        );
        setActiveProject((curr) => ({
          ...curr,
          id: scopeStarterId(curr.id),
          ownerId: curr.ownerId === 'local' ? currentUser.uid : curr.ownerId,
        }));
        setWorkflow((curr) => ({
          ...curr,
          id: scopeStarterId(curr.id),
          ownerId: curr.ownerId === 'local' ? currentUser.uid : curr.ownerId,
        }));
        setSchedules((prev) =>
          prev.map((s) => ({ ...s, id: scopeStarterId(s.id), ownerId: s.ownerId === 'local' ? currentUser.uid : s.ownerId }))
        );
        setAbTests((prev) =>
          prev.map((a) => ({ ...a, id: scopeStarterId(a.id), ownerId: a.ownerId === 'local' ? currentUser.uid : a.ownerId }))
        );
        setComments((prev) =>
          prev.map((c) => ({ ...c, id: scopeStarterId(c.id), ownerId: c.ownerId === 'local' ? currentUser.uid : c.ownerId }))
        );

        void syncUserProfile(
          currentUser.uid,
          currentUser.displayName || 'Kreator',
          currentUser.photoURL,
          language,
          theme
        ).catch(() => undefined);
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subscribe to owner-isolated Firestore collections when signed in
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;

    const unsubProjects = subscribeOwnerCollection<StudioProject>('projects', uid, (rows) => {
      if (rows.length > 0) {
        setProjects(rows);
        setActiveProject((curr) =>
          rows.some((p) => p.id === curr.id) ? curr : rows[0]
        );
        writeLocalJson(LOCAL_KEYS.projects, rows);
      }
    });
    const unsubSchedules = subscribeOwnerCollection<ScheduledPost>('schedules', uid, (rows) => {
      if (rows.length > 0) {
        setSchedules(rows);
        writeLocalJson(LOCAL_KEYS.schedules, rows);
      }
    });
    const unsubAb = subscribeOwnerCollection<AbTest>('abTests', uid, (rows) => {
      if (rows.length > 0) {
        setAbTests(rows);
        writeLocalJson(LOCAL_KEYS.abTests, rows);
      }
    });
    const unsubComments = subscribeOwnerCollection<CommentEntry>('comments', uid, (rows) => {
      if (rows.length > 0) {
        setComments(rows);
        writeLocalJson(LOCAL_KEYS.comments, rows);
      }
    });
    const unsubWorkflows = subscribeOwnerCollection<FlowWorkflow>('workflows', uid, (rows) => {
      if (rows.length > 0) {
        setWorkflow(rows[0]);
        writeLocalJson(LOCAL_KEYS.workflow, rows[0]);
      }
    });

    return () => {
      unsubProjects();
      unsubSchedules();
      unsubAb();
      unsubComments();
      unsubWorkflows();
    };
  }, [authReady, user]);

  // Persist local mirror whenever unauthenticated or offline edits happen
  useEffect(() => {
    writeLocalJson(LOCAL_KEYS.projects, projects);
  }, [projects]);

  useEffect(() => {
    writeLocalJson(LOCAL_KEYS.schedules, schedules);
  }, [schedules]);

  useEffect(() => {
    writeLocalJson(LOCAL_KEYS.abTests, abTests);
  }, [abTests]);

  useEffect(() => {
    writeLocalJson(LOCAL_KEYS.comments, comments);
  }, [comments]);

  useEffect(() => {
    writeLocalJson(LOCAL_KEYS.workflow, workflow);
  }, [workflow]);

  const handleSaveProject = async (proj: StudioProject) => {
    const stamped = { ...proj, ownerId };
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === stamped.id);
      return exists ? prev.map((p) => (p.id === stamped.id ? stamped : p)) : [stamped, ...prev];
    });
    setActiveProject(stamped);
    if (user) {
      await upsertProjectCloud(stamped, user.uid);
    }
  };

  const handleSaveProjectsBatch = async (batch: StudioProject[]) => {
    const stamped = batch.map((p) => ({ ...p, ownerId }));
    setProjects((prev) => [...stamped, ...prev].slice(0, 50));
    if (user) {
      for (const proj of stamped.slice(0, 20)) {
        await upsertProjectCloud(proj, user.uid);
      }
    }
  };

  const handleDeleteProject = async (id: string) => {
    const remaining = projects.filter((p) => p.id !== id);
    setProjects(remaining);
    if (activeProject.id === id) {
      setActiveProject(remaining[0] || createStarterProject(ownerId));
    }
    if (user) {
      await deleteDocCloud('projects', id);
    }
  };

  const handleSaveSchedule = async (item: ScheduledPost) => {
    const stamped = { ...item, ownerId };
    setSchedules((prev) => {
      const exists = prev.some((s) => s.id === stamped.id);
      return exists ? prev.map((s) => (s.id === stamped.id ? stamped : s)) : [stamped, ...prev];
    });
    if (user) {
      await upsertScheduleCloud(stamped, user.uid);
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    setSchedules((prev) => prev.filter((s) => s.id !== id));
    if (user) {
      await deleteDocCloud('schedules', id);
    }
  };

  const handleSaveAbTest = async (test: AbTest) => {
    const stamped = { ...test, ownerId };
    setAbTests((prev) => {
      const exists = prev.some((tItem) => tItem.id === stamped.id);
      return exists ? prev.map((tItem) => (tItem.id === stamped.id ? stamped : tItem)) : [stamped, ...prev];
    });
    if (user) {
      await upsertAbTestCloud(stamped, user.uid);
    }
  };

  const handleSaveComment = async (cmt: CommentEntry) => {
    const stamped = { ...cmt, ownerId };
    setComments((prev) => {
      const exists = prev.some((c) => c.id === stamped.id);
      return exists ? prev.map((c) => (c.id === stamped.id ? stamped : c)) : [stamped, ...prev];
    });
    if (user) {
      await upsertCommentCloud(stamped, user.uid);
    }
  };

  const handleSaveWorkflow = async (wf: FlowWorkflow) => {
    const stamped = { ...wf, ownerId };
    setWorkflow(stamped);
    if (user) {
      await upsertWorkflowCloud(stamped, user.uid);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code || '')
          : '';
      const rawMsg = err instanceof Error ? err.message : '';
      if (code === 'auth/unauthorized-domain' || rawMsg.includes('auth/unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'domain ini';
        setAuthError(
          `Domain "${host}" belum diizinkan di Firebase. Tambahkan domain tersebut di Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (code === 'auth/popup-closed-by-user' || rawMsg.includes('popup-closed-by-user')) {
        setAuthError('Jendela masuk Google ditutup sebelum selesai.');
      } else {
        setAuthError(rawMsg || 'Gagal masuk dengan Google.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setMobileMenuOpen(false);
    setWorkspace('overview');
    setAuthError('');
    await signOutUser();
  };

  const navItems: Array<{ id: ActiveWorkspace; label: string; icon: typeof Home }> = [
    { id: 'overview', label: t.navOverview, icon: Home },
    { id: 'editor', label: t.navEditor, icon: Film },
    { id: 'render-queue', label: 'Antrean 4K', icon: Layers },
    { id: 'ai-studio', label: t.navAiStudio, icon: Sparkles },
    { id: 'flow', label: t.navFlow, icon: Workflow },
    { id: 'youtube', label: t.navYoutube, icon: BarChart3 },
    { id: 'schedule', label: t.navSchedule, icon: Calendar },
  ];

  const activeNavLabel = navItems.find((n) => n.id === workspace)?.label || t.brand;
  const iconSrc = `${(import.meta.env?.BASE_URL || '/').replace(/\/$/, '')}/icon.svg`;

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFB] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
        <div className="flex flex-col items-center gap-3">
          <img src={iconSrc} alt="Celeng Konten" className="w-10 h-10 rounded-xl" />
          <div className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-600 dark:text-indigo-400" />
            <span>Memuat sesi studio...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
    const isUnauthorizedDomain =
      authError.includes('belum diizinkan') || authError.includes('auth/unauthorized-domain');

    return (
      <div className="min-h-screen bg-[#FAFAFB] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col">
        <header className="h-16 px-5 lg:px-10 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <img src={iconSrc} alt="Celeng Konten" className="w-7 h-7 rounded-lg" />
            <span className="font-display text-[17px] font-bold tracking-tight text-slate-900 dark:text-white">
              {t.brand}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs">
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                aria-label="Pilih Bahasa"
                className="bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code} className="bg-white dark:bg-slate-900">
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? t.lightMode : t.darkMode}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 grid lg:grid-cols-12">
          <section className="lg:col-span-6 flex items-center justify-center px-6 py-12 lg:px-14">
            <div className="w-full max-w-md space-y-6">
              <div className="space-y-3">
                <h1
                  className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.15]"
                  style={{ textWrap: 'balance' }}
                >
                  Masuk untuk membuka seluruh studio {t.brand}
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Kelola proyek video 4K tanpa tanda air, transisi sinematik otomatis, subtitle AI, pembersih audio, partikel 3D, analitik YouTube, dan jadwal unggahan dalam satu ruang kerja tersinkronisasi akun Google Anda.
                </p>
              </div>

              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  onClick={() => void handleGoogleSignIn()}
                  disabled={authBusy}
                  className="w-full py-3 px-5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-100 disabled:opacity-60 text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2.5 shadow-sm"
                >
                  {authBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogIn className="w-4 h-4" />
                  )}
                  {authBusy ? 'Menghubungkan akun Google...' : 'Masuk dengan Google'}
                </button>

                {authError && (
                  <div className="rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 p-3.5 text-xs text-red-700 dark:text-red-300 space-y-2 leading-relaxed">
                    <p>{authError}</p>
                    {isUnauthorizedDomain && currentHost && (
                      <a
                        href="https://console.firebase.google.com/project/optimistic-willow-g3x0l/authentication/settings"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block font-semibold underline underline-offset-2 text-red-800 dark:text-red-200"
                      >
                        Buka Pengaturan Authorized Domains Firebase
                      </a>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-x-6 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
                <span>Video Editor &amp; Transisi AI</span>
                <span>Ekspor Batch 4K</span>
                <span>Subtitle &amp; Audio AI</span>
                <span>Partikel 3D Intro</span>
                <span>Flow Otomatisasi</span>
                <span>YouTube Studio &amp; Jadwal</span>
              </div>
            </div>
          </section>

          <section className="hidden lg:block lg:col-span-6 relative overflow-hidden bg-slate-900">
            <img
              src={STUDIO_MEDIA[0].url}
              alt="Celeng Konten Studio Sinematik 4K"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-slate-950/30" />
            <div className="absolute bottom-10 left-10 right-10 text-white space-y-2">
              <p className="text-xs font-medium text-amber-300">Ruang Kerja Kreator</p>
              <p className="text-2xl font-bold leading-snug max-w-md">
                Dari ide, penyuntingan, hingga jadwal tayang — semua terbuka setelah masuk.
              </p>
            </div>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#FAFAFB] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0F1420]">
        <div className="h-16 px-5 flex items-center border-b border-slate-200/80 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() => setWorkspace('overview')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 group"
          >
            <img
              src={`${(import.meta.env?.BASE_URL || '/').replace(/\/$/, '')}/icon.svg`}
              alt="Celeng Konten"
              className="w-7 h-7 rounded-lg shrink-0"
            />
            <span className="font-display text-[17px] font-bold tracking-tight text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
              {t.brand}
            </span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = workspace === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setWorkspace(item.id)}
                className={`w-full px-3.5 py-2.5 rounded-xl text-[13.5px] font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-indigo-500/15 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
            {isOnline ? <Wifi className="w-3.5 h-3.5 text-emerald-500" /> : <WifiOff className="w-3.5 h-3.5 text-amber-500" />}
            <span>
              {isOnline ? t.online : t.offline} · {user ? t.synced : t.localMode}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-500">
            Penyimpanan offline otomatis dengan sinkronisasi cloud.
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 w-64 max-w-[82vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display text-base font-bold">{t.brand}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="p-3 space-y-1 flex-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = workspace === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setWorkspace(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 ${
                      active
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Header */}
        <header className="h-16 px-4 lg:px-8 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#0F1420]/85 backdrop-blur-md flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka navigasi"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="lg:hidden font-display text-base font-bold whitespace-nowrap shrink-0">
              {t.brand}
            </span>
            <span className="hidden lg:inline text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
              {activeNavLabel}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs">
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                aria-label="Pilih Bahasa"
                className="bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code} className="bg-white dark:bg-slate-900">
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? t.lightMode : t.darkMode}
              title={theme === 'dark' ? t.lightMode : t.darkMode}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {user ? (
              <div className="flex items-center gap-2 pl-1">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Akun Google'}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover border border-slate-300 dark:border-slate-700"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-indigo-600 text-white text-xs font-semibold flex items-center justify-center">
                    {(user.displayName || 'K').charAt(0).toUpperCase()}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">{t.signOut}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={authBusy}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                {t.signIn}
              </button>
            )}
          </div>
        </header>

        {authError && (
          <div className="mx-6 mt-3 px-3.5 py-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
            {authError}
          </div>
        )}

        <main className="flex-1 overflow-y-auto">
          {workspace === 'overview' && (
            <OverviewView
              t={t}
              language={language}
              projects={projects}
              ownerId={ownerId}
              onOpenProject={(proj) => {
                setActiveProject(proj);
                setWorkspace('editor');
              }}
              onSaveProject={handleSaveProject}
              onSaveProjectsBatch={handleSaveProjectsBatch}
              onDeleteProject={handleDeleteProject}
              onNavigate={setWorkspace}
            />
          )}

          {workspace === 'editor' && (
            <VideoEditorView
              t={t}
              project={activeProject}
              ownerId={ownerId}
              language={language}
              onChangeProject={setActiveProject}
              onSaveProject={handleSaveProject}
            />
          )}

          {workspace === 'render-queue' && (
            <RenderQueueView
              projects={projects}
              jobs={renderJobs}
              isProcessing={isQueueRunning}
              concurrency={renderConcurrency}
              onChangeConcurrency={setRenderConcurrency}
              onEnqueueProjects={handleEnqueueProjects}
              onStartQueue={() => void handleStartQueue()}
              onCancelAll={handleCancelAllQueue}
              onRetryJob={handleRetryJob}
              onRemoveJob={handleRemoveJob}
              onClearCompleted={handleClearCompletedJobs}
            />
          )}

          {workspace === 'ai-studio' && (
            <AiStudioView
              language={language}
              ownerId={ownerId}
              activeProject={activeProject}
              onSendProjectToEditor={(proj) => {
                setActiveProject(proj);
                void handleSaveProject(proj);
                setWorkspace('editor');
              }}
            />
          )}

          {workspace === 'flow' && (
            <FlowAutomationView
              language={language}
              workflow={workflow}
              onSaveWorkflow={handleSaveWorkflow}
            />
          )}

          {workspace === 'youtube' && (
            <YouTubeStudioView
              language={language}
              ownerId={ownerId}
              abTests={abTests}
              comments={comments}
              onSaveAbTest={handleSaveAbTest}
              onSaveComment={handleSaveComment}
            />
          )}

          {workspace === 'schedule' && (
            <ScheduleSocialView
              language={language}
              ownerId={ownerId}
              schedules={schedules}
              onSaveSchedule={handleSaveSchedule}
              onDeleteSchedule={handleDeleteSchedule}
            />
          )}
        </main>
      </div>
    </div>
  );
}
