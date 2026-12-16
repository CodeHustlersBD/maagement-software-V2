import React, { useMemo, useState } from 'react';
import { AtSign, Megaphone, Send } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { sendTeamMessage } from '../../lib/dataService.ts';
import { formatTimestamp } from '../../lib/utils.ts';
import { BRAND_ASSETS } from '../../types/erp.ts';
import { PageHeader } from '../ui/CommonUI.tsx';

export const CommunicationView: React.FC = () => {
  const { profile, teamMembers, projects, teamMessages, settings, showToast } = useApp();

  const [channelType, setChannelType] = useState<'general' | 'announcement' | 'project' | 'direct'>('general');
  const [channelId, setChannelId] = useState('general');
  const [body, setBody] = useState('');
  const [mentionPicker, setMentionPicker] = useState(false);

  const activeMessages = useMemo(() => {
    return teamMessages.filter((m) => {
      if (channelType === 'direct') {
        const pairA = [profile?.uid, channelId].sort().join('__');
        return m.channelType === 'direct' && m.channelId === pairA;
      }
      return m.channelType === channelType && m.channelId === channelId;
    });
  }, [teamMessages, channelType, channelId, profile?.uid]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !body.trim()) return;

    const mentionedIds = teamMembers
      .filter((m) => body.toLowerCase().includes(`@${m.fullName.toLowerCase()}`))
      .map((m) => m.uid);

    const targetChannelId =
      channelType === 'direct' ? [profile.uid, channelId].sort().join('__') : channelId;

    try {
      await sendTeamMessage(profile, {
        channelType,
        channelId: targetChannelId,
        recipientId: channelType === 'direct' ? channelId : undefined,
        body: body.trim(),
        mentions: mentionedIds,
      });
      setBody('');
    } catch {
      showToast('Failed to send message.', 'error');
    }
  };

  const currentChannelTitle = useMemo(() => {
    if (channelType === 'general') return '# General Team Hub';
    if (channelType === 'announcement') return 'Company Announcements';
    if (channelType === 'project') {
      const p = projects.find((pr) => pr.id === channelId);
      return p ? `${p.referenceNumber} · ${p.title}` : 'Project Discussion';
    }
    const u = teamMembers.find((m) => m.uid === channelId);
    return u ? `Direct Message — ${u.fullName}` : 'Direct Message';
  }, [channelType, channelId, projects, teamMembers]);

  return (
    <div>
      <PageHeader
        title="Team Communication"
        subtitle="Internal channels, company announcements, project threads, and @mention alerts (separate from client notes)"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[540px]">
        {/* Channels Sidebar */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-5">
          <div>
            <div className="text-xs font-semibold text-slate-500 px-2 mb-2">Company Channels</div>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => { setChannelType('general'); setChannelId('general'); }}
                className={`w-full text-left px-3 py-2 text-sm rounded-lg ${
                  channelType === 'general' ? 'bg-[#0F2744] text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                # General Team Hub
              </button>
              <button
                type="button"
                onClick={() => { setChannelType('announcement'); setChannelId('announcements'); }}
                className={`w-full text-left px-3 py-2 text-sm rounded-lg flex items-center gap-2 ${
                  channelType === 'announcement' ? 'bg-[#0F2744] text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Megaphone className="w-4 h-4 text-orange-500" />
                Announcements
              </button>
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-500 px-2 mb-2">Project Channels</div>
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => { setChannelType('project'); setChannelId(p.id); }}
                  className={`w-full text-left px-3 py-1.5 text-xs rounded-lg truncate ${
                    channelType === 'project' && channelId === p.id
                      ? 'bg-[#0F2744] text-white'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {p.referenceNumber} · {p.title}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-500 px-2 mb-2">Direct Messages</div>
            <div className="space-y-1 max-h-44 overflow-y-auto">
              {teamMembers
                .filter((m) => m.uid !== profile?.uid)
                .map((m) => (
                  <button
                    key={m.uid}
                    type="button"
                    onClick={() => { setChannelType('direct'); setChannelId(m.uid); }}
                    className={`w-full text-left px-3 py-1.5 text-xs rounded-lg flex items-center gap-2 ${
                      channelType === 'direct' && channelId === m.uid
                        ? 'bg-[#0F2744] text-white'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <img
                      src={m.avatarUrl || BRAND_ASSETS.avatarDev}
                      alt={m.fullName}
                      className="w-5 h-5 rounded-full object-cover"
                    />
                    <span className="truncate">{m.fullName}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>

        {/* Message Feed */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
            {currentChannelTitle}
          </div>

          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[420px]">
            {activeMessages.length === 0 ? (
              <div className="text-center text-sm text-slate-500 py-16">
                No messages in this channel yet. Start the internal conversation below.
              </div>
            ) : (
              activeMessages.map((msg) => (
                <div key={msg.id} className="flex items-start gap-3">
                  <img
                    src={msg.senderAvatar || BRAND_ASSETS.avatarDev}
                    alt={msg.senderName}
                    className="w-8 h-8 rounded-full object-cover shrink-0 mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">{msg.senderName}</span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {formatTimestamp(msg.createdAt, settings.timezone)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300 mt-0.5 whitespace-pre-wrap">
                      {msg.body}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-4 border-t border-slate-200 dark:border-slate-800 relative">
            {mentionPicker && (
              <div className="absolute bottom-16 left-4 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg p-2 w-60 z-20">
                <div className="text-[11px] font-semibold text-slate-500 px-2 pb-1">Mention Teammate</div>
                {teamMembers.map((m) => (
                  <button
                    key={m.uid}
                    type="button"
                    onClick={() => {
                      setBody((b) => `${b}@${m.fullName} `);
                      setMentionPicker(false);
                    }}
                    className="w-full text-left px-2 py-1 text-xs hover:bg-slate-100 dark:hover:bg-slate-700 rounded"
                  >
                    @{m.fullName}
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={handleSend} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMentionPicker((v) => !v)}
                title="Mention teammate"
                className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                <AtSign className="w-4 h-4" />
              </button>
              <input
                type="text"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Type an internal team message (use @name to notify)..."
                className="flex-1 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" /> Send
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
