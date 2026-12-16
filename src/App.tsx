import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  GraduationCap,
  LayoutDashboard,
  Lock,
  Menu,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Wrench,
  X,
} from 'lucide-react';
import { AuthSettingsModal } from './components/AuthSettingsModal';
import { SyncChangelogDrawer } from './components/SyncChangelogDrawer';
import { StudyProvider, useStudy } from './context/StudyContext';
import { courseManifest, curatedLectures } from './lib/courseData';
import { AssignmentLabPage } from './pages/AssignmentLabPage';
import { DashboardPage } from './pages/DashboardPage';
import { LectureStudioPage } from './pages/LectureStudioPage';

function normalizeRoute(pathname: string): string {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/' || clean === '/assignments' || clean.startsWith('/lectures/')) {
    return clean;
  }
  return '/';
}

const Shell: React.FC = () => {
  const { metrics, theme, toggleTheme, authMode, state } = useStudy();
  const [route, setRoute] = useState<string>(() =>
    typeof window !== 'undefined' ? normalizeRoute(window.location.pathname) : '/'
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [syncDrawerOpen, setSyncDrawerOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);

  useEffect(() => {
    const onPopState = () => setRoute(normalizeRoute(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (target: string) => {
    const normalized = normalizeRoute(target);
    if (window.location.pathname !== normalized) {
      window.history.pushState({}, '', normalized);
    }
    setRoute(normalized);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openSettings = () => {
    setSettingsModalOpen(true);
  };

  const activeLectureSlug = route.startsWith('/lectures/')
    ? route.replace('/lectures/', '')
    : curatedLectures[0].slug;

  const navItems = [
    { id: '/', label: '课程总览', icon: LayoutDashboard, active: route === '/' },
    {
      id: `/lectures/${activeLectureSlug}`,
      label: '讲次学习 (L1–L9)',
      icon: BookOpen,
      active: route.startsWith('/lectures/'),
    },
    {
      id: '/assignments',
      label: '作业实战 (11 份)',
      icon: Wrench,
      active: route === '/assignments',
    },
  ];

  const renderPage = () => {
    if (route.startsWith('/lectures/')) {
      return <LectureStudioPage slug={activeLectureSlug} onNavigate={navigate} />;
    }
    if (route === '/assignments') return <AssignmentLabPage />;
    return <DashboardPage onNavigate={navigate} />;
  };

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/90 backdrop-blur-md dark:border-stone-800 dark:bg-stone-950/90">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="shrink-0 rounded-lg p-1.5 text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800 lg:hidden"
              aria-label="打开导航菜单"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              onClick={() => navigate('/')}
              className="flex min-w-0 items-center gap-2 text-left"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-stanford text-white">
                <GraduationCap className="h-4 w-4" />
              </span>
              <span className="truncate whitespace-nowrap text-sm font-bold tracking-tight">
                <span className="sm:hidden">CS193T</span>
                <span className="hidden sm:inline">CS193T · Thinking with AI</span>
              </span>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              onClick={() => setSyncDrawerOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700 hover:border-stanford dark:border-stone-800 dark:bg-stone-900 dark:text-stone-300 sm:px-3"
              title="查看课程同步状态"
            >
              <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
              <RefreshCw className="h-3 w-3 shrink-0" />
              <span className="hidden sm:inline">
                已对齐 {courseManifest.lectures.length} 讲 · {courseManifest.assignments.length} 作业
              </span>
              <span className="sm:hidden">同步</span>
            </button>

            <button
              onClick={toggleTheme}
              className="shrink-0 rounded-lg border border-stone-200 p-2 text-stone-600 hover:bg-stone-100 dark:border-stone-800 dark:text-stone-300 dark:hover:bg-stone-800"
              aria-label={theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              onClick={openSettings}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium sm:px-3 ${
                authMode === 'cloud_verified'
                  ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : authMode === 'awaiting_invite'
                    ? 'border border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                    : 'border border-stone-200 bg-white text-stone-700 hover:border-stanford dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {authMode === 'cloud_verified'
                  ? `${state.profile.displayName} · 云端`
                  : authMode === 'awaiting_invite'
                    ? '待输邀请码'
                    : '账号与同步'}
              </span>
              <span className="sm:hidden">账号</span>
            </button>
          </div>
        </div>
      </header>

      {authMode === 'awaiting_invite' && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5" /> 已登录，请输入好友邀请码激活云端同步。
            </span>
            <button
              onClick={openSettings}
              className="rounded-lg bg-stanford px-3 py-1 font-medium text-white"
            >
              输入邀请码
            </button>
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-[1440px] gap-6 px-4 py-6">
        {/* Desktop Sidebar */}
        <aside className="hidden w-52 shrink-0 lg:block">
          <div className="sticky top-20 space-y-3">
            <nav className="space-y-1 rounded-2xl border border-stone-200 bg-white p-2 shadow-xs dark:border-stone-800 dark:bg-stone-900">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => navigate(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition ${
                      item.active
                        ? 'bg-stanford text-white'
                        : 'text-stone-600 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="rounded-2xl border border-stone-200 bg-white px-3.5 py-3 text-xs shadow-xs dark:border-stone-800 dark:bg-stone-900">
              <div className="flex justify-between text-stone-500">
                <span>已完成</span>
                <span className="font-mono font-bold text-stone-800 dark:text-stone-200">
                  {metrics.completedLecturesCount}/{metrics.totalLecturesCount} 讲 ·{' '}
                  {metrics.totalQuizCorrect}/{metrics.totalQuizQuestions} 题
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100 dark:bg-stone-800">
                <div
                  className="h-full rounded-full bg-stanford dark:bg-rose-500"
                  style={{ width: `${metrics.overallProgressPercent}%` }}
                />
              </div>
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1">{renderPage()}</main>
      </div>

      {/* Mobile Nav Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex bg-black/50 backdrop-blur-xs lg:hidden">
          <div className="flex h-full w-64 flex-col bg-white p-4 shadow-2xl dark:bg-stone-900">
            <div className="mb-4 flex items-center justify-between border-b border-stone-200 pb-3 dark:border-stone-800">
              <span className="font-bold">CS193T 导航</span>
              <button
                onClick={() => setMobileNavOpen(false)}
                className="rounded-lg p-1 text-stone-500"
                aria-label="关闭导航"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => navigate(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium ${
                      item.active
                        ? 'bg-stanford text-white'
                        : 'text-stone-700 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      <SyncChangelogDrawer open={syncDrawerOpen} onClose={() => setSyncDrawerOpen(false)} />
      <AuthSettingsModal
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
      />
    </div>
  );
};

export const App: React.FC = () => (
  <StudyProvider>
    <Shell />
  </StudyProvider>
);

export default App;
