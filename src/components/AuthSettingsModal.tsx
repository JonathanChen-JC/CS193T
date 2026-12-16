import React, { useState } from 'react';
import { Cloud, Lock, LogOut, ShieldCheck, UserCheck, X } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import {
  isGitHubOAuthEnabled,
  isSupabaseConfigured,
  signInWithEmailOtp,
  signInWithGitHub,
  verifyEmailOtpCode,
} from '../lib/supabase';

interface Props {
  open: boolean;
  onClose: () => void;
}

export const AuthSettingsModal: React.FC<Props> = ({ open, onClose }) => {
  const {
    state,
    authMode,
    cloudUser,
    pendingLocalMerge,
    confirmMergeLocalToCloud,
    dismissPendingMerge,
    submitInviteCode,
    handleSignOut,
    updateProfile,
  } = useStudy();

  const [email, setEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const onSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    const { error } = await signInWithEmailOtp(email);
    setBusy(false);
    if (error) setStatusMsg({ type: 'err', text: error });
    else {
      setOtpSent(true);
      setStatusMsg({ type: 'ok', text: '验证邮件已发送，请点击邮件链接或输入验证码。' });
    }
  };

  const onVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    const { error } = await verifyEmailOtpCode(email, otpCode);
    setBusy(false);
    if (error) setStatusMsg({ type: 'err', text: error });
    else setStatusMsg({ type: 'ok', text: '登录成功。' });
  };

  const onRedeemInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    const res = await submitInviteCode(inviteCode);
    setBusy(false);
    if (res.ok) {
      setInviteCode('');
      setStatusMsg({ type: 'ok', text: '邀请码验证通过，云端独立空间已激活。' });
    } else {
      setStatusMsg({ type: 'err', text: res.error || '邀请码验证失败' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl dark:border-stone-800 dark:bg-stone-900"
        role="dialog"
        aria-label="账号与同步设置"
      >
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3.5 dark:border-stone-800">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-stanford dark:text-rose-400" />
            <span>账号登录与多端同步</span>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
            aria-label="关闭弹窗"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {statusMsg && (
            <div
              className={`rounded-xl border px-3 py-2 ${
                statusMsg.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300'
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          <div className="space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 p-3.5 dark:border-stone-800 dark:bg-stone-950/60">
                <div className="flex items-center gap-2 font-medium">
                  <Cloud className="h-4 w-4 text-stanford dark:text-rose-400" />
                  <span>
                    {authMode === 'cloud_verified'
                      ? '云端同步中（个人数据 RLS 隔离）'
                      : authMode === 'awaiting_invite'
                        ? '已登录 · 待验证邀请码'
                        : isSupabaseConfigured
                          ? '本地游客模式（可登录同步）'
                          : '本地游客模式（数据存浏览器本地）'}
                  </span>
                </div>
                {cloudUser && (
                  <button
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 hover:bg-stone-100 dark:border-stone-700"
                  >
                    <LogOut className="h-3 w-3" /> 退出
                  </button>
                )}
              </div>

              <div>
                <label className="mb-1 block font-medium text-stone-600 dark:text-stone-400">
                  显示昵称
                </label>
                <input
                  type="text"
                  value={state.profile.displayName}
                  onChange={(e) => updateProfile({ displayName: e.target.value })}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm dark:border-stone-700 dark:bg-stone-950"
                />
              </div>

              {pendingLocalMerge && authMode === 'cloud_verified' && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-800 dark:bg-amber-950/40">
                  <div className="font-medium text-amber-900 dark:text-amber-200">
                    检测到本地游客记录，是否合并到云端账号？
                  </div>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      onClick={confirmMergeLocalToCloud}
                      className="rounded-lg bg-stanford px-3 py-1.5 font-medium text-white"
                    >
                      合并到云端
                    </button>
                    <button
                      onClick={dismissPendingMerge}
                      className="rounded-lg border border-stone-300 px-3 py-1.5 dark:border-stone-700"
                    >
                      暂不
                    </button>
                  </div>
                </div>
              )}

              {isSupabaseConfigured && !cloudUser && (
                <div className="space-y-3 rounded-xl border border-stone-200 p-4 dark:border-stone-800">
                  <div className="font-medium">邮箱验证码 / Magic Link 登录</div>
                  <form onSubmit={onSendOtp} className="flex gap-2">
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="your@email.com"
                      className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 dark:border-stone-700 dark:bg-stone-950"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-stanford px-3.5 py-2 font-medium text-white disabled:opacity-50"
                    >
                      {busy ? '发送中' : '发送登录码'}
                    </button>
                  </form>
                  {otpSent && (
                    <form onSubmit={onVerifyOtp} className="flex gap-2">
                      <input
                        type="text"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="输入 6 位验证码"
                        className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 dark:border-stone-700 dark:bg-stone-950"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded-lg bg-stone-800 px-3.5 py-2 font-medium text-white dark:bg-stone-200 dark:text-stone-900"
                      >
                        验证
                      </button>
                    </form>
                  )}
                  {isGitHubOAuthEnabled && (
                    <button
                      type="button"
                      onClick={() => signInWithGitHub()}
                      className="w-full rounded-lg border border-stone-300 py-2 font-medium dark:border-stone-700"
                    >
                      使用 GitHub 登录
                    </button>
                  )}
                </div>
              )}

              {cloudUser && !state.profile.inviteVerified && (
                <form
                  onSubmit={onRedeemInvite}
                  className="space-y-2.5 rounded-xl border border-stanford/30 bg-rose-50/50 p-4 dark:border-rose-900 dark:bg-rose-950/20"
                >
                  <div className="flex items-center gap-1.5 font-medium text-stanford dark:text-rose-400">
                    <Lock className="h-3.5 w-3.5" /> 输入邀请码激活云端空间
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value)}
                      placeholder="输入好友邀请码"
                      className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 dark:border-stone-700 dark:bg-stone-950"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-stanford px-4 py-2 font-medium text-white"
                    >
                      激活
                    </button>
                  </div>
                </form>
              )}

              {cloudUser && state.profile.inviteVerified && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <UserCheck className="h-4 w-4 shrink-0" />
                  <span>{cloudUser.email || cloudUser.id} · 已验证</span>
                </div>
              )}
            <p className="text-[11px] leading-relaxed text-stone-500 dark:text-stone-400">
              说明：本地游客模式进度仅保存在当前浏览器；登录并通过邀请码激活后，讲义阅读、自测答疑、笔记与作业记录将实时写入云端数据库，在任意终端登录同一账号均可自动同步。
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
