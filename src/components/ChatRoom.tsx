import React, { useState, useEffect, useRef } from 'react';
import { Send, Users, Shield, MessageSquare, Search, SendHorizontal, Edit2, Check } from 'lucide-react';
import { ChatMessage, User } from '../types';

interface ChatRoomProps {
  socketId: string | null;
  onlineUsers: User[];
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  onSendTyping: (isTyping: boolean) => void;
  onUpdateIdentity: (newName: string, newAvatar: string, newChannel: string) => void;
  typingUsers: string[];
  activeChannel: string;
  onSelectChannel: (channel: string) => void;
  clientPingMs: number | null;
  onTriggerPing: () => void;
}

const CHANNELS = ['general', 'dev-metrics', 'latency-tests'];
const AVATARS = [
  "🐶", "🐱", "🦊", "🦁", "🐯", "🐼", "🐨", "🐸", "🐵", "🐙", "🦖"
];

export default function ChatRoom({
  socketId,
  onlineUsers,
  messages,
  onSendMessage,
  onSendTyping,
  onUpdateIdentity,
  typingUsers,
  activeChannel,
  onSelectChannel,
  clientPingMs,
  onTriggerPing,
}: ChatRoomProps) {
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [nickname, setNickname] = useState('');
  const [isEditingIdentity, setIsEditingIdentity] = useState(false);
  const [selectedAvatar, setSelectedAvatar] = useState('🦊');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Auto scroll messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Set initial client self name
  useEffect(() => {
    const currentSelf = onlineUsers.find(u => u.id === socketId);
    if (currentSelf && !nickname) {
      setNickname(currentSelf.name);
      setSelectedAvatar(currentSelf.avatar);
    }
  }, [onlineUsers, socketId]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    onSendMessage(inputText.trim());
    setInputText('');
    
    // Clear typing indicator
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    onSendTyping(false);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputText(e.target.value);
    
    onSendTyping(true);
    
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      onSendTyping(false);
    }, 1500);
  };

  const saveIdentity = () => {
    if (!nickname.trim()) return;
    onUpdateIdentity(nickname.trim(), selectedAvatar, activeChannel);
    setIsEditingIdentity(false);
  };

  const filteredMessages = messages.filter(msg => 
    msg.text.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div id="chatroom-container" className="flex flex-col h-full bg-white border-r border-slate-200">
      {/* Upper Chat Room Navbar */}
      <div id="chat-header" className="p-4 bg-white border-b border-slate-100 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-55 text-indigo-600 rounded-lg border border-indigo-100">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-slate-900 flex items-center gap-1.5">
              <span>#{activeChannel}</span>
            </h1>
            <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
              SYNCHRONIZED WEBSOCKET NODE
            </p>
          </div>
        </div>

        {/* Local Connection latency indicator and tools */}
        <div className="flex items-center gap-3">
          <div className="flex flex-col items-end">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Your Ping RTT</span>
            <div className="flex items-center gap-2 mt-0.5">
              <span className={`text-xs font-mono font-bold ${
                clientPingMs === null ? 'text-slate-400' :
                clientPingMs < 50 ? 'text-green-600' :
                clientPingMs < 200 ? 'text-amber-600' : 'text-rose-600'
              }`}>
                {clientPingMs === null ? 'estimating...' : `${clientPingMs} ms`}
              </span>
              <button
                onClick={onTriggerPing}
                title="Trigger On-Demand Performance Ping"
                className="p-1 rounded bg-slate-100 hover:bg-slate-200 hover:text-indigo-65 text-slate-600 border border-slate-200 cursor-pointer active:scale-95 transition-all text-[10px] uppercase font-mono px-2 py-0.5"
              >
                Ping
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Layout Area splits left list vs central chat feed */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* Left Side menu for channel controls and identity configuration */}
        <div id="chat-channels-pane" className="w-48 bg-white border-r border-slate-200 shrink-0 hidden sm:flex flex-col p-3 space-y-4">
          {/* Identity controller */}
          <div className="space-y-2 border-b border-slate-200 pb-3">
            <div className="flex items-center justify-between text-[10px] font-mono tracking-wider uppercase text-slate-400">
              <span>Identity Profile</span>
              {!isEditingIdentity && (
                <button
                  onClick={() => setIsEditingIdentity(true)}
                  className="text-indigo-600 hover:text-indigo-500"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            
            {isEditingIdentity ? (
              <div className="space-y-2 bg-slate-50 p-2 rounded border border-slate-200 text-[11px]">
                <div>
                  <label className="text-[9px] text-slate-400 block mb-1 uppercase font-mono">Select Avatar</label>
                  <div className="grid grid-cols-4 gap-1">
                    {AVATARS.map(av => (
                      <button
                        key={av}
                        onClick={() => setSelectedAvatar(av)}
                        className={`text-sm p-1 rounded-md transition-colors ${
                          selectedAvatar === av ? 'bg-slate-200 border border-indigo-500' : 'hover:bg-slate-200'
                        }`}
                      >
                        {av}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-[9px] text-slate-400 block mb-1 uppercase font-mono">Edit Nickname</label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    maxLength={18}
                    className="w-full bg-white text-slate-800 p-1.5 rounded border border-slate-300 outline-none focus:border-indigo-500"
                  />
                </div>
                <button
                  onClick={saveIdentity}
                  className="w-full bg-indigo-600 font-bold hover:bg-indigo-500 text-white text-[10px] font-mono uppercase tracking-wide py-1.5 rounded flex justify-center items-center gap-1"
                >
                  <Check className="w-3 h-3" /> Save
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 bg-slate-50 p-2 rounded-lg border border-slate-100">
                <span className="text-xl">{selectedAvatar}</span>
                <div className="overflow-hidden">
                  <div className="font-semibold text-slate-800 text-xs truncate leading-tight">{nickname || 'Joining...'}</div>
                  <span className="text-[9px] font-mono text-indigo-600/85">Active User</span>
                </div>
              </div>
            )}
          </div>

          {/* Connected Channels selection */}
          <div className="space-y-1.5 flex-1">
            <span className="block text-[10px] font-mono tracking-wider uppercase text-slate-400">Channels</span>
            <div className="space-y-1">
              {CHANNELS.map(ch => (
                <button
                  key={ch}
                  onClick={() => {
                    onSelectChannel(ch);
                    onUpdateIdentity(nickname, selectedAvatar, ch);
                  }}
                  className={`w-full text-left px-3 py-1.5 rounded text-xs transition-colors flex items-center justify-between ${
                    ch === activeChannel
                      ? 'bg-slate-100 text-slate-900 rounded-md font-medium font-semibold border-l-2 border-indigo-65'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span>#{ch}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Active online user list count */}
          <div className="space-y-2 border-t border-slate-200 pt-3 flex flex-col h-1/3">
            <span className="block text-[10px] font-mono tracking-wider uppercase text-slate-400 flex items-center justify-between font-semibold">
              <span>Online Nodes</span>
              <span className="bg-slate-100 px-1 rounded text-slate-600 font-bold text-[9px]">{onlineUsers.length}</span>
            </span>
            <div className="flex-1 overflow-y-auto space-y-1 bg-slate-50 rounded p-1.5 scrollbar-thin">
              {onlineUsers.map((user, index) => (
                <div key={`${user.id}_${index}`} className="flex items-center gap-1.5 text-xs text-slate-600 py-1 border-b border-slate-200/50">
                  <span className="text-sm shrink-0">{user.avatar}</span>
                  <span className="truncate flex-1 font-mono text-[11px] text-slate-500">
                    {user.name} {user.id === socketId && <span className="text-[9px] text-indigo-600 font-bold font-sans">(You)</span>}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Central Chat Stream */}
        <div className="flex-1 flex flex-col bg-white">
          {/* Chat tools: filter search bar */}
          <div className="p-3 border-b border-slate-105 flex items-center gap-2 bg-slate-50/50">
            <Search className="w-3.5 h-3.5 text-slate-400 ml-1" />
            <input
              type="text"
              placeholder="Search chat history..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent text-[11px] font-sans text-slate-700 placeholder-slate-400 outline-none"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="text-[9px] bg-slate-200 px-1.5 py-0.5 rounded text-slate-500 hover:text-slate-800"
              >
                Clear
              </button>
            )}
          </div>

          {/* Messages Feed */}
          <div className="flex-1 p-6 overflow-y-auto space-y-4 flex flex-col min-h-0 bg-white">
            {filteredMessages.length === 0 ? (
              <div className="text-slate-400 italic text-center py-10 font-sans text-xs">
                {searchQuery ? 'Zero results matched.' : 'Sync loop established stream active. Type a message below.'}
              </div>
            ) : (
              filteredMessages.map((msg, index) => {
                const isSelf = msg.userId === socketId;
                return (
                  <div key={`${msg.id || "msg"}_${index}`} className={`flex gap-3 ${isSelf ? 'justify-end' : 'justify-start'}`}>
                    {!isSelf && (
                      <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-600 shrink-0 select-none">
                        {msg.userName ? msg.userName.slice(0, 2).toUpperCase() : '??'}
                      </div>
                    )}
                    <div className={`${
                      isSelf 
                        ? 'bg-indigo-600 text-white rounded-2xl rounded-tr-none' 
                        : 'bg-slate-50 text-slate-800 rounded-2xl rounded-tl-none border border-slate-100'
                    } p-3 px-4 max-w-[80%] shadow-xs`}>
                      <p className="text-sm leading-relaxed">{msg.text}</p>
                      <span className={`text-[10px] ${isSelf ? 'text-indigo-200' : 'text-slate-400'} mt-1 block ${isSelf ? 'text-right font-medium' : ''}`}>
                        {msg.userName} &bull; {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {msg.latencyMs !== undefined && msg.latencyMs > 0 && ` (${msg.latencyMs}ms latency)`}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Active action logs layer (e.g. typing indicators) */}
          <div className="px-6 py-1.5 bg-slate-50/60 text-[10px] font-sans text-slate-400 h-7 flex items-center border-t border-slate-100">
            {typingUsers.length > 0 && (
              <span className="animate-pulse flex items-center gap-1 font-semibold text-indigo-600">
                <span>&bull;</span>
                <span>
                  {typingUsers.join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing...
                </span>
              </span>
            )}
          </div>

          {/* Input text submit form */}
          <form onSubmit={handleSend} className="p-4 bg-white border-t border-slate-100 flex items-center gap-2 shrink-0">
            <div className="flex-1 flex items-center gap-2 bg-slate-100 rounded-xl px-4 py-3">
              <input
                type="text"
                placeholder={`Send a secure message to #${activeChannel}...`}
                value={inputText}
                onChange={handleInputChange}
                className="bg-transparent border-none outline-none text-sm flex-1 text-slate-800 placeholder-slate-450"
              />
              <button
                type="submit"
                className="text-indigo-600 hover:text-indigo-850 active:scale-95 transition-all cursor-pointer"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z"></path>
                </svg>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
