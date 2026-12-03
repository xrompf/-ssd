import {
  createClient,
  type RealtimeChannel,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js";
import gsap from "gsap";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { prefersReducedMotion } from "../app/ui";
import {
  cleanChannelName,
  COLORS,
  DEFAULT_ROOMS,
  EMAIL_DOMAIN,
  formatMessageDate,
  generateGitHubIdenticon,
  getAuthRedirectUrl,
  getLocalMeta,
  getUserAvatar,
  getUserBio,
  getUserDisplayName,
  parseMessageContent,
  playMentionChime,
  PRESET_AVATARS,
  setLocalMeta,
  SUPABASE_KEY,
  SUPABASE_URL,
  type ChatMessage,
  type ChatProfile,
  type ChatRoom,
  type InlineSegment,
} from "./chatUtils";

const sb: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_KEY);

type AuthMode = "login" | "register" | "forgot" | "reset";
type CenterView = "chat" | "members";
type SettingsTab = "profile" | "account" | "prefs";

interface ReplyDraft {
  id: string | number;
  username: string;
  snippet: string;
}

interface CommunityChatProps {
  onToast?: (msg: string) => void;
}

function parseReplyPrefix(raw: string): {
  replyUser?: string;
  replySnippet?: string;
  body: string;
} {
  const m = raw.match(/^\[reply:@([a-zA-Z0-9_]+)\|([^\]]*)\]\s*([\s\S]*)$/);
  if (!m) return { body: raw };
  return {
    replyUser: m[1],
    replySnippet: m[2],
    body: m[3] || "",
  };
}

function readBoolPref(key: string, fallback: boolean): boolean {
  try {
    const val = localStorage.getItem(key);
    if (val === null) return fallback;
    return val === "1" || val === "true";
  } catch {
    return fallback;
  }
}

export function CommunityChat({ onToast }: CommunityChatProps) {
  const [booting, setBooting] = useState(true);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [me, setMe] = useState<ChatProfile | null>(null);

  // Auth form state
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [authMsg, setAuthMsg] = useState<{ kind: "err" | "ok"; text: string } | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [loginIdent, setLoginIdent] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [regUsername, setRegUsername] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regSalt, setRegSalt] = useState(() => Math.floor(Math.random() * 10000));

  const [forgotEmail, setForgotEmail] = useState("");
  const [resetPass1, setResetPass1] = useState("");
  const [resetPass2, setResetPass2] = useState("");

  // Chat state
  const [rooms, setRooms] = useState<ChatRoom[]>(DEFAULT_ROOMS);
  const [currentRoom, setCurrentRoom] = useState<string>("general");
  const [activeView, setActiveView] = useState<CenterView>("chat");
  const [connStatus, setConnStatus] = useState<string>("Connecting...");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [profilesById, setProfilesById] = useState<Record<string, ChatProfile>>({});
  const [onlineIds, setOnlineIds] = useState<Set<string>>(() => new Set());
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const [revealedSpoilers, setRevealedSpoilers] = useState<Set<string>>(() => new Set());

  // Composer & @mention autocomplete
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<ReplyDraft | null>(null);
  const [acQuery, setAcQuery] = useState<string | null>(null);
  const [acStartIdx, setAcStartIdx] = useState<number>(-1);
  const [acIndex, setAcIndex] = useState<number>(0);

  // Directory & mobile drawer & modals
  const [dirSearch, setDirSearch] = useState("");
  const [showMobileMembers, setShowMobileMembers] = useState(false);
  const [profileCardUser, setProfileCardUser] = useState<ChatProfile | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("profile");

  // Preferences
  const [notifsEnabled, setNotifsEnabled] = useState(() => readBoolPref("ppg_chat_notifs", false));
  const [chimeEnabled, setChimeEnabled] = useState(() => readBoolPref("ppg_chat_chime", true));
  const [previewsEnabled, setPreviewsEnabled] = useState(() => readBoolPref("ppg_chat_previews", true));

  // Settings modal local fields
  const [setDisplayName, setSetDisplayName] = useState("");
  const [setAvatarUrl, setSetAvatarUrl] = useState("");
  const [setBio, setSetBio] = useState("");
  const [setColor, setSetColor] = useState("#ee7fb5");
  const [profileFeedback, setProfileFeedback] = useState<{ kind: "err" | "ok"; text: string } | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);

  const [accEmail, setAccEmail] = useState("");
  const [accPass1, setAccPass1] = useState("");
  const [accPass2, setAccPass2] = useState("");
  const [accFeedback, setAccFeedback] = useState<{ kind: "err" | "ok"; text: string } | null>(null);
  const [accBusy, setAccBusy] = useState(false);

  // Refs for realtime callbacks without stale closures
  const lobbyChannelRef = useRef<RealtimeChannel | null>(null);
  const roomChannelRef = useRef<RealtimeChannel | null>(null);
  const typingTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const lastTypingSentRef = useRef<number>(0);
  const logRef = useRef<HTMLDivElement>(null);
  const composerInputRef = useRef<HTMLInputElement>(null);
  const meRef = useRef<ChatProfile | null>(null);
  const profilesRef = useRef<Record<string, ChatProfile>>({});
  const notifsRef = useRef(notifsEnabled);
  const chimeRef = useRef(chimeEnabled);
  const currentRoomRef = useRef(currentRoom);

  const authCardRef = useRef<HTMLDivElement>(null);
  const chatShellRef = useRef<HTMLDivElement>(null);
  const dirGridRef = useRef<HTMLDivElement>(null);
  const profileModalRef = useRef<HTMLDivElement>(null);
  const settingsModalRef = useRef<HTMLDivElement>(null);
  const animatedMsgIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (booting || (me && authMode !== "reset") || !authCardRef.current || prefersReducedMotion()) return;
    const tween = gsap.fromTo(
      authCardRef.current,
      { y: 20, opacity: 0, scale: 0.97 },
      { y: 0, opacity: 1, scale: 1, duration: 0.44, ease: "power3.out", clearProps: "transform" },
    );
    return () => {
      tween.kill();
    };
  }, [booting, me?.id, authMode]);

  useEffect(() => {
    if (!me || authMode === "reset" || !chatShellRef.current || prefersReducedMotion()) return;
    const tween = gsap.fromTo(
      chatShellRef.current,
      { y: 18, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.48, ease: "power3.out", clearProps: "transform" },
    );
    return () => {
      tween.kill();
    };
  }, [Boolean(me), authMode]);

  useEffect(() => {
    animatedMsgIdsRef.current.clear();
  }, [currentRoom]);

  useEffect(() => {
    if (!logRef.current || prefersReducedMotion()) return;
    const newNodes: HTMLElement[] = [];
    logRef.current.querySelectorAll<HTMLElement>("[data-msg-id]").forEach((el) => {
      const id = el.dataset.msgId;
      if (id && !animatedMsgIdsRef.current.has(id)) {
        animatedMsgIdsRef.current.add(id);
        newNodes.push(el);
      }
    });
    if (newNodes.length > 0 && newNodes.length <= 60) {
      gsap.fromTo(
        newNodes,
        { y: 10, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.28,
          stagger: newNodes.length > 5 ? 0.014 : 0,
          ease: "power2.out",
          clearProps: "transform",
        },
      );
    }
  }, [messages, currentRoom, activeView]);

  useEffect(() => {
    if (activeView !== "members" || !dirGridRef.current || prefersReducedMotion()) return;
    const cards = dirGridRef.current.querySelectorAll(".cc-dir-card");
    if (!cards.length) return;
    const tween = gsap.fromTo(
      cards,
      { y: 14, opacity: 0, scale: 0.96 },
      { y: 0, opacity: 1, scale: 1, duration: 0.34, stagger: 0.02, ease: "power2.out", clearProps: "transform" },
    );
    return () => {
      tween.kill();
    };
  }, [activeView]);

  useEffect(() => {
    if (!profileCardUser || !profileModalRef.current || prefersReducedMotion()) return;
    const tween = gsap.fromTo(
      profileModalRef.current,
      { scale: 0.92, y: 16, opacity: 0 },
      { scale: 1, y: 0, opacity: 1, duration: 0.34, ease: "back.out(1.5)", clearProps: "transform" },
    );
    return () => {
      tween.kill();
    };
  }, [profileCardUser]);

  useEffect(() => {
    if (!settingsOpen || !settingsModalRef.current || prefersReducedMotion()) return;
    const tween = gsap.fromTo(
      settingsModalRef.current,
      { scale: 0.93, y: 16, opacity: 0 },
      { scale: 1, y: 0, opacity: 1, duration: 0.36, ease: "back.out(1.4)", clearProps: "transform" },
    );
    return () => {
      tween.kill();
    };
  }, [settingsOpen]);

  useEffect(() => {
    meRef.current = me;
  }, [me]);

  useEffect(() => {
    profilesRef.current = profilesById;
  }, [profilesById]);

  useEffect(() => {
    notifsRef.current = notifsEnabled;
    try {
      localStorage.setItem("ppg_chat_notifs", notifsEnabled ? "1" : "0");
    } catch {}
  }, [notifsEnabled]);

  useEffect(() => {
    chimeRef.current = chimeEnabled;
    try {
      localStorage.setItem("ppg_chat_chime", chimeEnabled ? "1" : "0");
    } catch {}
  }, [chimeEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem("ppg_chat_previews", previewsEnabled ? "1" : "0");
    } catch {}
  }, [previewsEnabled]);

  useEffect(() => {
    currentRoomRef.current = currentRoom;
  }, [currentRoom]);

  const mergeProfile = useCallback((raw: ChatProfile, userMeta?: Record<string, unknown>): ChatProfile => {
    const local = getLocalMeta(raw.id);
    const metaAvatar = typeof userMeta?.avatar_url === "string" ? userMeta.avatar_url : undefined;
    const metaDisplay = typeof userMeta?.display_name === "string" ? userMeta.display_name : undefined;
    const metaBio = typeof userMeta?.bio === "string" ? userMeta.bio : undefined;
    const metaColor = typeof userMeta?.color === "string" ? userMeta.color : undefined;

    return {
      ...raw,
      display_name: raw.display_name || metaDisplay || local.display_name || raw.username,
      avatar_url: raw.avatar_url || metaAvatar || local.avatar_url,
      bio: raw.bio ?? metaBio ?? local.bio ?? "",
      color: raw.color || metaColor || "#ee7fb5",
    };
  }, []);

  const ensureProfile = useCallback(
    async (userId: string) => {
      if (!userId || profilesRef.current[userId]) return;
      const { data } = await sb.from("profiles").select("*").eq("id", userId).maybeSingle();
      if (data) {
        const merged = mergeProfile(data as ChatProfile);
        setProfilesById((prev) => ({ ...prev, [userId]: merged }));
      }
    },
    [mergeProfile],
  );

  const loadWorkspace = useCallback(
    async (user: User) => {
      setAuthUser(user);
      const { data: profData } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();

      const fallbackUsername =
        (typeof user.user_metadata?.username === "string" && user.user_metadata.username) ||
        (user.email ? user.email.split("@")[0] : "member");

      const baseProfile: ChatProfile = profData
        ? (profData as ChatProfile)
        : {
            id: user.id,
            username: fallbackUsername,
            color: "#ee7fb5",
            created_at: user.created_at,
          };

      const resolvedMe = mergeProfile(baseProfile, user.user_metadata as Record<string, unknown>);
      setMe(resolvedMe);

      const { data: roomRows } = await sb.from("rooms").select("*").order("id");
      const loadedRooms =
        roomRows && roomRows.length > 0 ? (roomRows as ChatRoom[]) : DEFAULT_ROOMS;
      setRooms(loadedRooms);

      const { data: allProfiles } = await sb.from("profiles").select("*").limit(1000);
      const nextMap: Record<string, ChatProfile> = { [resolvedMe.id]: resolvedMe };
      if (allProfiles) {
        for (const p of allProfiles as ChatProfile[]) {
          nextMap[p.id] = p.id === resolvedMe.id ? resolvedMe : mergeProfile(p);
        }
      }
      setProfilesById(nextMap);

      // Setup lobby presence + profile realtime updates
      if (lobbyChannelRef.current) {
        await sb.removeChannel(lobbyChannelRef.current);
        lobbyChannelRef.current = null;
      }

      const lobby = sb.channel("lobby", { config: { presence: { key: resolvedMe.id } } });

      lobby
        .on("presence", { event: "sync" }, () => {
          const state = lobby.presenceState<Record<string, unknown>>();
          const ids = new Set<string>();
          const metaUpdates: Record<string, ChatProfile> = {};

          for (const [key, presences] of Object.entries(state)) {
            ids.add(key);
            const first = presences?.[0];
            if (first) {
              const existing = profilesRef.current[key];
              const username =
                (typeof first.username === "string" && first.username) ||
                existing?.username ||
                "member";
              metaUpdates[key] = mergeProfile({
                id: key,
                username,
                display_name:
                  (typeof first.display_name === "string" && first.display_name) ||
                  existing?.display_name,
                avatar_url:
                  (typeof first.avatar_url === "string" && first.avatar_url) ||
                  existing?.avatar_url,
                color:
                  (typeof first.color === "string" && first.color) || existing?.color || "#ee7fb5",
                bio: typeof first.bio === "string" ? first.bio : existing?.bio,
                is_admin: existing?.is_admin,
                created_at: existing?.created_at,
              });
            }
          }

          setOnlineIds(ids);
          if (Object.keys(metaUpdates).length > 0) {
            setProfilesById((prev) => ({ ...prev, ...metaUpdates }));
          }
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, (payload) => {
          if (payload.new && typeof payload.new === "object" && "id" in payload.new) {
            const p = mergeProfile(payload.new as ChatProfile);
            setProfilesById((prev) => ({ ...prev, [p.id]: p }));
            if (meRef.current && p.id === meRef.current.id) {
              setMe(p);
            }
          }
        });

      lobby.subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await lobby.track({
            user_id: resolvedMe.id,
            username: resolvedMe.username,
            display_name: getUserDisplayName(resolvedMe),
            avatar_url: getUserAvatar(resolvedMe),
            color: resolvedMe.color || "#ee7fb5",
            bio: getUserBio(resolvedMe),
          });
        }
      });

      lobbyChannelRef.current = lobby;

      const initialRoom = loadedRooms.some((r) => r.id === "general")
        ? "general"
        : loadedRooms[0]?.id || "general";
      setCurrentRoom(initialRoom);
    },
    [mergeProfile],
  );

  // Subscribe to selected room
  useEffect(() => {
    if (!me) return;
    let cancelled = false;

    const connectRoom = async () => {
      setConnStatus("Syncing...");
      setTypingUsers({});

      if (roomChannelRef.current) {
        await sb.removeChannel(roomChannelRef.current);
        roomChannelRef.current = null;
      }

      const { data: msgRows } = await sb
        .from("messages")
        .select("*")
        .eq("room", currentRoom)
        .order("created_at", { ascending: false })
        .limit(60);

      if (cancelled) return;

      const list = ((msgRows || []) as ChatMessage[]).slice().reverse();
      setMessages(list);

      const missingIds = Array.from(
        new Set(list.map((m) => m.user_id).filter((id) => id && !profilesRef.current[id])),
      );
      if (missingIds.length > 0) {
        const { data: missingProfs } = await sb.from("profiles").select("*").in("id", missingIds);
        if (!cancelled && missingProfs) {
          setProfilesById((prev) => {
            const next = { ...prev };
            for (const mp of missingProfs as ChatProfile[]) {
              next[mp.id] = mergeProfile(mp);
            }
            return next;
          });
        }
      }

      const ch = sb.channel(`room:${currentRoom}`);
      ch.on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `room=eq.${currentRoom}` },
        async (payload) => {
          const incoming = payload.new as ChatMessage;
          await ensureProfile(incoming.user_id);

          setMessages((prev) => {
            if (prev.some((x) => String(x.id) === String(incoming.id))) return prev;
            return [...prev, incoming];
          });

          const currentMe = meRef.current;
          if (currentMe && incoming.user_id !== currentMe.id) {
            const parsed = parseMessageContent(incoming.content, currentMe.username);
            if (parsed.isMentioned && chimeRef.current) {
              playMentionChime();
            }
            if (
              notifsRef.current &&
              typeof Notification !== "undefined" &&
              Notification.permission === "granted" &&
              (document.hidden || parsed.isMentioned)
            ) {
              const sender = profilesRef.current[incoming.user_id];
              const senderName = getUserDisplayName(sender);
              try {
                new Notification(`${senderName} in #${cleanChannelName(currentRoomRef.current)}`, {
                  body: incoming.content.slice(0, 120),
                });
              } catch {}
            }
          }
        },
      )
        .on(
          "postgres_changes",
          { event: "DELETE", schema: "public", table: "messages", filter: `room=eq.${currentRoom}` },
          (payload) => {
            const deletedId = (payload.old as { id?: string | number })?.id;
            if (deletedId === undefined) return;
            setMessages((prev) => prev.filter((m) => String(m.id) !== String(deletedId)));
          },
        )
        .on("broadcast", { event: "typing" }, (payload) => {
          const data = payload.payload as { user_id?: string; username?: string } | undefined;
          if (!data?.user_id || !data?.username) return;
          if (meRef.current && data.user_id === meRef.current.id) return;

          const uid = data.user_id;
          const uname = data.username;
          setTypingUsers((prev) => ({ ...prev, [uid]: uname }));
          if (typingTimersRef.current[uid]) {
            clearTimeout(typingTimersRef.current[uid]);
          }
          typingTimersRef.current[uid] = setTimeout(() => {
            setTypingUsers((prev) => {
              const next = { ...prev };
              delete next[uid];
              return next;
            });
          }, 4000);
        });

      ch.subscribe((status) => {
        if (cancelled) return;
        if (status === "SUBSCRIBED") setConnStatus("Connected");
        else if (status === "CHANNEL_ERROR") setConnStatus("Reconnecting...");
      });

      roomChannelRef.current = ch;

      requestAnimationFrame(() => {
        if (logRef.current) {
          logRef.current.scrollTop = logRef.current.scrollHeight;
        }
      });
    };

    connectRoom();

    return () => {
      cancelled = true;
    };
  }, [me?.id, currentRoom, ensureProfile, mergeProfile]);

  // Keep stream scrolled to bottom when near bottom on new messages
  useEffect(() => {
    const el = logRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 180) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, currentRoom]);

  // Initial boot + hash inspection + auth listener
  useEffect(() => {
    let mounted = true;

    const hash = window.location.hash || "";
    const isRecoveryHash = hash.includes("type=recovery");
    const isEmailChangeHash = hash.includes("type=email_change");
    const hasExpiredOtp = hash.includes("error_code=otp_expired") || hash.includes("error=access_denied");

    if (hasExpiredOtp) {
      setAuthMsg({
        kind: "err",
        text: "Your verification or reset link has expired or was already used. Request a new one below.",
      });
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }

    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === "PASSWORD_RECOVERY") {
        setAuthMode("reset");
        setAuthMsg({ kind: "ok", text: "Enter your new password below." });
      } else if (event === "USER_UPDATED" && session?.user) {
        setAuthUser(session.user);
      } else if (event === "SIGNED_OUT") {
        setMe(null);
        setAuthUser(null);
        setMessages([]);
        setOnlineIds(new Set());
      }
    });

    const boot = async () => {
      try {
        const { data } = await sb.auth.getSession();
        if (!mounted) return;
        if (data?.session?.user) {
          if (isRecoveryHash) {
            setAuthMode("reset");
            setAuthMsg({ kind: "ok", text: "Enter your new password below." });
            window.history.replaceState(null, "", window.location.pathname + window.location.search);
          } else {
            if (isEmailChangeHash) {
              onToast?.("Email address updated and confirmed.");
              window.history.replaceState(null, "", window.location.pathname + window.location.search);
            }
            await loadWorkspace(data.session.user);
          }
        }
      } finally {
        if (mounted) setBooting(false);
      }
    };

    boot();

    return () => {
      mounted = false;
      subscription.unsubscribe();
      if (lobbyChannelRef.current) sb.removeChannel(lobbyChannelRef.current);
      if (roomChannelRef.current) sb.removeChannel(roomChannelRef.current);
      for (const timer of Object.values(typingTimersRef.current)) {
        clearTimeout(timer);
      }
    };
  }, [loadWorkspace, onToast]);

  // Auth handlers
  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);
    const ident = loginIdent.trim();
    if (!ident || !loginPassword) {
      setAuthMsg({ kind: "err", text: "Please enter your username/email and password." });
      return;
    }
    const email = ident.includes("@") ? ident : `${ident.toLowerCase()}@${EMAIL_DOMAIN}`;
    setAuthBusy(true);
    try {
      const { data, error } = await sb.auth.signInWithPassword({ email, password: loginPassword });
      if (error) {
        setAuthMsg({ kind: "err", text: error.message });
        return;
      }
      if (data.user) {
        setLoginPassword("");
        await loadWorkspace(data.user);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const regAvatarPreview = useMemo(
    () => generateGitHubIdenticon(`${regUsername.trim() || "user"}#${regSalt}`, 90),
    [regUsername, regSalt],
  );

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);
    const u = regUsername.trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(u)) {
      setAuthMsg({ kind: "err", text: "Username must be 3–20 letters, numbers, or underscores." });
      return;
    }
    if (regPassword.length < 8) {
      setAuthMsg({ kind: "err", text: "Password must be at least 8 characters." });
      return;
    }
    const email = regEmail.trim() ? regEmail.trim() : `${u.toLowerCase()}@${EMAIL_DOMAIN}`;

    setAuthBusy(true);
    try {
      const { data, error } = await sb.auth.signUp({
        email,
        password: regPassword,
        options: {
          emailRedirectTo: getAuthRedirectUrl(),
          data: {
            username: u,
            display_name: u,
            avatar_url: regAvatarPreview,
          },
        },
      });
      if (error) {
        setAuthMsg({ kind: "err", text: error.message });
        return;
      }
      if (data.user) {
        setLocalMeta(data.user.id, { avatar_url: regAvatarPreview, display_name: u });
      }
      if (!data.session) {
        setAuthMsg({
          kind: "ok",
          text: `Confirmation link sent to ${email}. Check your inbox, then sign in.`,
        });
        setAuthMode("login");
        return;
      }
      if (data.user) {
        setRegPassword("");
        await loadWorkspace(data.user);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleForgot = async (e: FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);
    const email = forgotEmail.trim();
    if (!email || !email.includes("@")) {
      setAuthMsg({ kind: "err", text: "Enter your registered email address." });
      return;
    }
    setAuthBusy(true);
    try {
      const { error } = await sb.auth.resetPasswordForEmail(email, {
        redirectTo: getAuthRedirectUrl(),
      });
      if (error) {
        setAuthMsg({ kind: "err", text: error.message });
      } else {
        setAuthMsg({ kind: "ok", text: `Password reset link sent to ${email}.` });
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);
    if (resetPass1.length < 8) {
      setAuthMsg({ kind: "err", text: "Password must be at least 8 characters." });
      return;
    }
    if (resetPass1 !== resetPass2) {
      setAuthMsg({ kind: "err", text: "Passwords do not match." });
      return;
    }
    setAuthBusy(true);
    try {
      const { data, error } = await sb.auth.updateUser({ password: resetPass1 });
      if (error) {
        setAuthMsg({ kind: "err", text: error.message });
        return;
      }
      setResetPass1("");
      setResetPass2("");
      setAuthMode("login");
      onToast?.("Password updated.");
      if (data.user) {
        await loadWorkspace(data.user);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    if (lobbyChannelRef.current) {
      await sb.removeChannel(lobbyChannelRef.current);
      lobbyChannelRef.current = null;
    }
    if (roomChannelRef.current) {
      await sb.removeChannel(roomChannelRef.current);
      roomChannelRef.current = null;
    }
    await sb.auth.signOut();
    setMe(null);
    setAuthUser(null);
    setSettingsOpen(false);
    setProfileCardUser(null);
    setAuthMode("login");
  };

  // Composer & Mention autocomplete
  const allMembersList = useMemo(() => {
    return Object.values(profilesById).sort((a, b) =>
      getUserDisplayName(a).localeCompare(getUserDisplayName(b)),
    );
  }, [profilesById]);

  const acMatches = useMemo(() => {
    if (acQuery === null) return [];
    const q = acQuery.toLowerCase();
    return allMembersList
      .filter((p) => {
        const uname = (p.username || "").toLowerCase();
        const dname = getUserDisplayName(p).toLowerCase();
        return uname.includes(q) || dname.includes(q);
      })
      .slice(0, 8);
  }, [acQuery, allMembersList]);

  const handleComposerChange = (val: string) => {
    setDraft(val);

    // Send typing indicator (throttled to 2.5s)
    const now = Date.now();
    if (val.trim() && me && roomChannelRef.current && now - lastTypingSentRef.current > 2500) {
      lastTypingSentRef.current = now;
      roomChannelRef.current.send({
        type: "broadcast",
        event: "typing",
        payload: { user_id: me.id, username: getUserDisplayName(me) },
      });
    }

    const el = composerInputRef.current;
    const cursor = el?.selectionStart ?? val.length;
    const textBefore = val.slice(0, cursor);
    const m = textBefore.match(/(^|\s)@([a-zA-Z0-9_]*)$/);
    if (m) {
      setAcStartIdx(cursor - m[2].length - 1);
      setAcQuery(m[2]);
      setAcIndex(0);
    } else {
      setAcQuery(null);
      setAcStartIdx(-1);
    }
  };

  const acceptMention = (username: string) => {
    if (acStartIdx < 0) return;
    const el = composerInputRef.current;
    const cursor = el?.selectionStart ?? draft.length;
    const before = draft.slice(0, acStartIdx);
    const after = draft.slice(cursor);
    const nextVal = `${before}@${username} ${after}`;
    setDraft(nextVal);
    setAcQuery(null);
    setAcStartIdx(-1);
    requestAnimationFrame(() => {
      if (!composerInputRef.current) return;
      const pos = before.length + username.length + 2;
      composerInputRef.current.focus();
      composerInputRef.current.setSelectionRange(pos, pos);
    });
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (acQuery === null || acMatches.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAcIndex((i) => (i + 1) % acMatches.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAcIndex((i) => (i - 1 + acMatches.length) % acMatches.length);
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      const chosen = acMatches[acIndex];
      if (chosen) acceptMention(chosen.username);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setAcQuery(null);
    }
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!me) return;
    const text = draft.trim();
    if (!text) return;

    let payloadText = text;
    if (replyTo) {
      const cleanSnippet = replyTo.snippet.replace(/\]/g, "");
      payloadText = `[reply:@${replyTo.username}|${cleanSnippet}] ${text}`;
    }

    setDraft("");
    setReplyTo(null);
    setAcQuery(null);

    const { error } = await sb.from("messages").insert({
      room: currentRoom,
      user_id: me.id,
      content: payloadText,
    });
    if (error) {
      onToast?.(`Failed to send: ${error.message}`);
      setDraft(text);
    }
  };

  const handleDeleteMessage = async (msgId: string | number) => {
    const { error } = await sb.from("messages").delete().eq("id", msgId);
    if (error) {
      onToast?.(`Could not delete message: ${error.message}`);
    } else {
      setMessages((prev) => prev.filter((m) => String(m.id) !== String(msgId)));
    }
  };

  const insertMention = (username: string) => {
    setActiveView("chat");
    setProfileCardUser(null);
    setDraft((prev) => {
      const prefix = prev && !prev.endsWith(" ") ? `${prev} ` : prev;
      return `${prefix}@${username} `;
    });
    requestAnimationFrame(() => composerInputRef.current?.focus());
  };

  const toggleDesktopNotifs = async () => {
    if (notifsEnabled) {
      setNotifsEnabled(false);
      return;
    }
    if (typeof Notification === "undefined") {
      onToast?.("Desktop notifications are not supported in this browser.");
      return;
    }
    if (Notification.permission === "granted") {
      setNotifsEnabled(true);
      onToast?.("Desktop notifications enabled.");
    } else {
      const res = await Notification.requestPermission();
      if (res === "granted") {
        setNotifsEnabled(true);
        onToast?.("Desktop notifications enabled.");
      } else {
        onToast?.("Notification permission was denied.");
      }
    }
  };

  // Settings Modal handlers
  const openSettings = (tab: SettingsTab = "profile") => {
    if (!me) return;
    setSetDisplayName(getUserDisplayName(me));
    setSetAvatarUrl(getUserAvatar(me));
    setSetBio(getUserBio(me));
    setSetColor(me.color || "#ee7fb5");
    setAccEmail(authUser?.email && !authUser.email.endsWith(`@${EMAIL_DOMAIN}`) ? authUser.email : "");
    setAccPass1("");
    setAccPass2("");
    setProfileFeedback(null);
    setAccFeedback(null);
    setSettingsTab(tab);
    setSettingsOpen(true);
  };

  const saveProfileSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!me) return;
    setProfileFeedback(null);
    setProfileBusy(true);

    const dname = setDisplayName.trim() || me.username;
    const avatar = setAvatarUrl.trim() || generateGitHubIdenticon(me.username);
    const bio = setBio.trim();

    try {
      await sb.auth.updateUser({
        data: { display_name: dname, avatar_url: avatar, bio, color: setColor },
      });

      const fullPatch = { display_name: dname, avatar_url: avatar, bio, color: setColor };
      let { error } = await sb.from("profiles").update(fullPatch).eq("id", me.id);
      if (error) {
        // Fallback if extra columns aren't present on profiles table
        const res = await sb.from("profiles").update({ color: setColor }).eq("id", me.id);
        error = res.error;
      }

      setLocalMeta(me.id, { display_name: dname, avatar_url: avatar, bio });

      const updatedMe: ChatProfile = {
        ...me,
        display_name: dname,
        avatar_url: avatar,
        bio,
        color: setColor,
      };
      setMe(updatedMe);
      setProfilesById((prev) => ({ ...prev, [me.id]: updatedMe }));

      if (lobbyChannelRef.current) {
        await lobbyChannelRef.current.track({
          user_id: me.id,
          username: me.username,
          display_name: dname,
          avatar_url: avatar,
          color: setColor,
          bio,
        });
      }

      if (error) {
        setProfileFeedback({ kind: "ok", text: "Saved profile preferences locally." });
      } else {
        setProfileFeedback({ kind: "ok", text: "Profile updated across community." });
      }
    } finally {
      setProfileBusy(false);
    }
  };

  const saveEmail = async () => {
    setAccFeedback(null);
    const nextEmail = accEmail.trim();
    if (!nextEmail || !nextEmail.includes("@")) {
      setAccFeedback({ kind: "err", text: "Enter a valid email address." });
      return;
    }
    setAccBusy(true);
    try {
      const { error } = await sb.auth.updateUser(
        { email: nextEmail },
        { emailRedirectTo: getAuthRedirectUrl() },
      );
      if (error) setAccFeedback({ kind: "err", text: error.message });
      else {
        setAccFeedback({
          kind: "ok",
          text: `Verification email sent to ${nextEmail}. Check your inbox to confirm.`,
        });
      }
    } finally {
      setAccBusy(false);
    }
  };

  const savePassword = async () => {
    setAccFeedback(null);
    if (accPass1.length < 8) {
      setAccFeedback({ kind: "err", text: "New password must be at least 8 characters." });
      return;
    }
    if (accPass1 !== accPass2) {
      setAccFeedback({ kind: "err", text: "Passwords do not match." });
      return;
    }
    setAccBusy(true);
    try {
      const { error } = await sb.auth.updateUser({ password: accPass1 });
      if (error) setAccFeedback({ kind: "err", text: error.message });
      else {
        setAccPass1("");
        setAccPass2("");
        setAccFeedback({ kind: "ok", text: "Password updated successfully." });
      }
    } finally {
      setAccBusy(false);
    }
  };

  // Derived member lists
  const onlineMembers = useMemo(
    () => allMembersList.filter((m) => onlineIds.has(m.id)),
    [allMembersList, onlineIds],
  );
  const offlineMembers = useMemo(
    () => allMembersList.filter((m) => !onlineIds.has(m.id)).slice(0, 100),
    [allMembersList, onlineIds],
  );

  const filteredDirectory = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    if (!q) return allMembersList;
    return allMembersList.filter((m) => {
      const uname = (m.username || "").toLowerCase();
      const dname = getUserDisplayName(m).toLowerCase();
      return uname.includes(q) || dname.includes(q);
    });
  }, [allMembersList, dirSearch]);

  const activeRoomObj = useMemo(
    () => rooms.find((r) => r.id === currentRoom) || { id: currentRoom, topic: "Community channel" },
    [rooms, currentRoom],
  );

  const typingNames = Object.values(typingUsers);

  const renderInlineSegment = (seg: InlineSegment, key: string) => {
    switch (seg.kind) {
      case "codeblock":
        return (
          <pre key={key} className="cc-code-block">
            {seg.text}
          </pre>
        );
      case "inlinecode":
        return (
          <code key={key} className="cc-inline-code">
            {seg.text}
          </code>
        );
      case "mention":
        return (
          <span
            key={key}
            className={`cc-mention-pill${seg.isMe ? " me" : ""}`}
            onClick={() => {
              const target = allMembersList.find(
                (p) => p.username.toLowerCase() === seg.username.toLowerCase(),
              );
              if (target) setProfileCardUser(target);
            }}
          >
            @{seg.username}
          </span>
        );
      case "spoiler": {
        const revealed = revealedSpoilers.has(key);
        return (
          <span
            key={key}
            className={`cc-spoiler${revealed ? " revealed" : ""}`}
            title={revealed ? "Spoiler revealed" : "Click to reveal spoiler"}
            onClick={() => {
              setRevealedSpoilers((prev) => {
                const next = new Set(prev);
                if (next.has(key)) next.delete(key);
                else next.add(key);
                return next;
              });
            }}
          >
            {seg.text}
          </span>
        );
      }
      case "bold":
        return <strong key={key}>{seg.text}</strong>;
      case "italic":
        return <em key={key}>{seg.text}</em>;
      case "strike":
        return <del key={key}>{seg.text}</del>;
      case "link":
        return (
          <a key={key} href={seg.url} target="_blank" rel="noopener noreferrer" className="cc-chat-link">
            {seg.url}
          </a>
        );
      default:
        return <span key={key}>{seg.text}</span>;
    }
  };

  if (booting) {
    return (
      <section className="cc-auth-wrap">
        <div className="cc-auth-card" style={{ alignItems: "center", padding: "40px 24px" }}>
          <span className="cc-status-text">Connecting to Community Chat...</span>
        </div>
      </section>
    );
  }

  // Unauthenticated or password recovery view
  if (!me || authMode === "reset") {
    return (
      <section className="cc-auth-wrap">
        <div ref={authCardRef} className="cc-auth-card">
          {authMode === "login" && (
            <form onSubmit={handleLogin} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <h1>Community Chat</h1>
              <p className="cc-auth-note">
                Sign in with your community account to join live rooms, reply to threads, and chat with members.
              </p>
              <label className="field">
                <span className="field-label">Username or Email</span>
                <input
                  value={loginIdent}
                  onChange={(e) => setLoginIdent(e.target.value)}
                  placeholder="username or email"
                  autoComplete="username"
                />
              </label>
              <label className="field">
                <span className="field-label">Password</span>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                />
              </label>
              {authMsg && (
                <p className={authMsg.kind === "err" ? "cc-auth-err" : "cc-auth-ok"}>{authMsg.text}</p>
              )}
              <button type="submit" className="btn filled" disabled={authBusy}>
                {authBusy ? "Signing in..." : "Sign in"}
              </button>
              <div className="cc-auth-links">
                <button
                  type="button"
                  className="cc-text-link"
                  onClick={() => {
                    setAuthMsg(null);
                    setAuthMode("register");
                  }}
                >
                  Create an account
                </button>
                <span style={{ opacity: 0.4 }}>·</span>
                <button
                  type="button"
                  className="cc-text-link"
                  onClick={() => {
                    setAuthMsg(null);
                    setAuthMode("forgot");
                  }}
                >
                  Forgot password?
                </button>
              </div>
            </form>
          )}

          {authMode === "register" && (
            <form onSubmit={handleRegister} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <h1>Create Account</h1>
              <p className="cc-auth-note">
                Pick a handle (3–20 letters, numbers, or underscores). Adding an email is optional and helps recover your account.
              </p>
              <div className="cc-reg-avatar">
                <img src={regAvatarPreview} alt="Avatar preview" />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>Default Avatar</div>
                  <div style={{ fontSize: 11.5, color: "var(--on-surface-variant)" }}>
                    Generated identicon
                  </div>
                </div>
                <button
                  type="button"
                  className="btn tonal"
                  style={{ height: 34, padding: "0 12px", fontSize: 12.5 }}
                  onClick={() => setRegSalt(Math.floor(Math.random() * 100000))}
                >
                  Randomize
                </button>
              </div>
              <label className="field">
                <span className="field-label">Username</span>
                <input
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  placeholder="your_handle"
                  maxLength={20}
                  autoComplete="username"
                />
              </label>
              <label className="field">
                <span className="field-label">Email (optional)</span>
                <input
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </label>
              <label className="field">
                <span className="field-label">Password</span>
                <input
                  type="password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                />
              </label>
              {authMsg && (
                <p className={authMsg.kind === "err" ? "cc-auth-err" : "cc-auth-ok"}>{authMsg.text}</p>
              )}
              <button type="submit" className="btn filled" disabled={authBusy}>
                {authBusy ? "Creating..." : "Create account"}
              </button>
              <div className="cc-auth-links">
                <button
                  type="button"
                  className="cc-text-link"
                  onClick={() => {
                    setAuthMsg(null);
                    setAuthMode("login");
                  }}
                >
                  Already have an account? Sign in
                </button>
              </div>
            </form>
          )}

          {authMode === "forgot" && (
            <form onSubmit={handleForgot} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <h1>Reset Password</h1>
              <p className="cc-auth-note">
                Enter the email address associated with your account to receive a password reset link.
              </p>
              <label className="field">
                <span className="field-label">Email Address</span>
                <input
                  type="email"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </label>
              {authMsg && (
                <p className={authMsg.kind === "err" ? "cc-auth-err" : "cc-auth-ok"}>{authMsg.text}</p>
              )}
              <button type="submit" className="btn filled" disabled={authBusy}>
                {authBusy ? "Sending..." : "Send reset link"}
              </button>
              <div className="cc-auth-links">
                <button
                  type="button"
                  className="cc-text-link"
                  onClick={() => {
                    setAuthMsg(null);
                    setAuthMode("login");
                  }}
                >
                  Back to sign in
                </button>
              </div>
            </form>
          )}

          {authMode === "reset" && (
            <form onSubmit={handleResetPassword} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <h1>Set New Password</h1>
              <p className="cc-auth-note">Choose a strong new password (at least 8 characters).</p>
              <label className="field">
                <span className="field-label">New Password</span>
                <input
                  type="password"
                  value={resetPass1}
                  onChange={(e) => setResetPass1(e.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                />
              </label>
              <label className="field">
                <span className="field-label">Confirm Password</span>
                <input
                  type="password"
                  value={resetPass2}
                  onChange={(e) => setResetPass2(e.target.value)}
                  placeholder="Repeat new password"
                  autoComplete="new-password"
                />
              </label>
              {authMsg && (
                <p className={authMsg.kind === "err" ? "cc-auth-err" : "cc-auth-ok"}>{authMsg.text}</p>
              )}
              <button type="submit" className="btn filled" disabled={authBusy}>
                {authBusy ? "Updating..." : "Update password"}
              </button>
            </form>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="stv-shelf" style={{ marginTop: 8 }}>
      <div ref={chatShellRef} className="cc-shell">
        {/* Left Channels Sidebar */}
        <aside className="cc-rooms">
          <div className="cc-side-head">
            <span>Community Chat</span>
          </div>

          <div className="cc-side-scroll">
            <div className="cc-cat">Channels</div>
            {rooms.map((r) => {
              const active = activeView === "chat" && currentRoom === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  className={`cc-ch-btn${active ? " on" : ""}`}
                  onClick={() => {
                    setActiveView("chat");
                    setCurrentRoom(r.id);
                  }}
                >
                  <span className="cc-ch-prefix">#</span>
                  <span>{cleanChannelName(r.id)}</span>
                </button>
              );
            })}

            <div className="cc-cat" style={{ marginTop: 10 }}>
              Directory
            </div>
            <button
              type="button"
              className={`cc-ch-btn${activeView === "members" ? " on" : ""}`}
              onClick={() => setActiveView("members")}
            >
              <span className="ms" style={{ fontSize: 17 }}>
                group
              </span>
              <span>Members Directory</span>
            </button>
          </div>

          {/* Bottom User Profile Bar */}
          <div className="cc-user-panel">
            <div className="cc-av-wrap" onClick={() => setProfileCardUser(me)} title="View profile">
              <img className="cc-av-img" src={getUserAvatar(me)} alt={getUserDisplayName(me)} />
              <span className="cc-status-dot" />
            </div>
            <div className="cc-user-info" onClick={() => setProfileCardUser(me)}>
              <div className="cc-user-name" style={{ color: me.color || "var(--on-surface)" }}>
                {getUserDisplayName(me)}
              </div>
              <div className="cc-user-bio">{getUserBio(me) || "Online"}</div>
            </div>
            <div className="cc-panel-actions">
              <button
                type="button"
                className="cc-mini-btn"
                title="Chat settings"
                onClick={() => openSettings("profile")}
              >
                <span className="ms" style={{ fontSize: 17 }}>
                  settings
                </span>
              </button>
              <button type="button" className="cc-mini-btn" title="Sign out" onClick={handleLogout}>
                <span className="ms" style={{ fontSize: 17 }}>
                  logout
                </span>
              </button>
            </div>
          </div>
        </aside>

        {/* Center Main Area */}
        <div className="cc-center">
          <div className="cc-top">
            <div className="cc-room-title">
              {activeView === "members" ? (
                <>
                  <span className="ms" style={{ fontSize: 19, opacity: 0.75 }}>
                    group
                  </span>
                  <span>Members</span>
                  <span className="cc-room-topic">Browse community profiles & directory</span>
                </>
              ) : (
                <>
                  <span className="cc-ch-prefix">#</span>
                  <span>{cleanChannelName(activeRoomObj.id)}</span>
                  <span className="cc-room-topic">{activeRoomObj.topic}</span>
                </>
              )}
            </div>

            <div className="cc-top-spacer" />

            <span className="cc-status-text">{connStatus}</span>
            <button
              type="button"
              className="cc-mini-btn"
              title={notifsEnabled ? "Desktop notifications on" : "Enable desktop notifications"}
              onClick={toggleDesktopNotifs}
              style={
                notifsEnabled
                  ? { background: "var(--secondary-container)", color: "var(--on-secondary-container)" }
                  : undefined
              }
            >
              <span className="ms" style={{ fontSize: 17 }}>
                {notifsEnabled ? "notifications_active" : "notifications_off"}
              </span>
            </button>
            <button
              type="button"
              className="cc-mini-btn cc-mem-toggle"
              title="Toggle member list"
              onClick={() => setShowMobileMembers((v) => !v)}
            >
              <span className="ms" style={{ fontSize: 17 }}>
                people
              </span>
            </button>
          </div>

          {activeView === "members" ? (
            <div className="cc-dir">
              <div className="cc-dir-top">
                <input
                  value={dirSearch}
                  onChange={(e) => setDirSearch(e.target.value)}
                  placeholder="Search members by name or @handle..."
                  aria-label="Search community members"
                />
                <span className="cc-status-text">
                  {filteredDirectory.length} member{filteredDirectory.length === 1 ? "" : "s"}
                </span>
              </div>
              <div ref={dirGridRef} className="cc-dir-grid">
                {filteredDirectory.map((member) => {
                  const isOnline = onlineIds.has(member.id);
                  return (
                    <div key={member.id} className="cc-dir-card" onClick={() => setProfileCardUser(member)}>
                      <div className="cc-av-wrap">
                        <img
                          className="cc-av-img"
                          src={getUserAvatar(member)}
                          alt={getUserDisplayName(member)}
                        />
                        <span className={`cc-status-dot${isOnline ? "" : " offline"}`} />
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="cc-user-name" style={{ color: member.color || "var(--on-surface)" }}>
                          {getUserDisplayName(member)}
                        </div>
                        <div className="cc-user-bio">@{member.username}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              <div className="cc-log" ref={logRef}>
                {messages.length === 0 ? (
                  <div className="stv-empty" style={{ margin: "auto" }}>
                    No messages in #{cleanChannelName(currentRoom)} yet. Start the conversation!
                  </div>
                ) : (
                  messages.map((msg, idx) => {
                    const author = profilesById[msg.user_id] || {
                      id: msg.user_id,
                      username: "Member",
                      color: "#ee7fb5",
                    };
                    const prev = idx > 0 ? messages[idx - 1] : null;
                    const createdDate = new Date(msg.created_at);
                    const prevDate = prev ? new Date(prev.created_at) : null;
                    const { replyUser, replySnippet, body } = parseReplyPrefix(msg.content);
                    const isGrouped =
                      !replyUser &&
                      prev &&
                      prev.user_id === msg.user_id &&
                      prevDate &&
                      createdDate.getTime() - prevDate.getTime() < 5 * 60 * 1000;

                    const parsed = parseMessageContent(body, me.username);
                    const canDelete = msg.user_id === me.id || Boolean(me.is_admin);

                    return (
                      <div
                        key={String(msg.id)}
                        data-msg-id={String(msg.id)}
                        className={`cc-msg${isGrouped ? " grouped" : ""}${parsed.isMentioned ? " mentioned" : ""}`}
                      >
                        <div className="cc-msg-actions">
                          <button
                            type="button"
                            className="cc-act-btn"
                            onClick={() => {
                              setReplyTo({
                                id: msg.id,
                                username: author.username,
                                snippet: body.slice(0, 60),
                              });
                              composerInputRef.current?.focus();
                            }}
                          >
                            Reply
                          </button>
                          <button
                            type="button"
                            className="cc-act-btn"
                            onClick={() => insertMention(author.username)}
                          >
                            Mention
                          </button>
                          <button
                            type="button"
                            className="cc-act-btn"
                            onClick={() => {
                              navigator.clipboard?.writeText(body);
                              onToast?.("Message copied");
                            }}
                          >
                            Copy
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              className="cc-act-btn del"
                              onClick={() => handleDeleteMessage(msg.id)}
                            >
                              Delete
                            </button>
                          )}
                        </div>

                        <div className="cc-msg-gutter">
                          {isGrouped ? (
                            <span className="cc-grouped-time">
                              {createdDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </span>
                          ) : (
                            <img
                              className="cc-msg-av"
                              src={getUserAvatar(author)}
                              alt={getUserDisplayName(author)}
                              onClick={() => setProfileCardUser(author)}
                            />
                          )}
                        </div>

                        <div className="cc-msg-body-col">
                          {!isGrouped && (
                            <div className="cc-msg-head">
                              <span
                                className="cc-msg-who"
                                style={{ color: author.color || "var(--on-surface)" }}
                                onClick={() => setProfileCardUser(author)}
                              >
                                {getUserDisplayName(author)}
                              </span>
                              {author.is_admin && <span className="cc-badge-admin">ADMIN</span>}
                              <span className="cc-msg-ts">{formatMessageDate(createdDate)}</span>
                            </div>
                          )}

                          {replyUser && (
                            <div className="cc-reply-ref">
                              <span className="ms" style={{ fontSize: 14 }}>
                                reply
                              </span>
                              <span
                                className="cc-reply-who"
                                onClick={() => {
                                  const target = allMembersList.find(
                                    (p) => p.username.toLowerCase() === replyUser.toLowerCase(),
                                  );
                                  if (target) setProfileCardUser(target);
                                }}
                              >
                                @{replyUser}
                              </span>
                              <span className="cc-reply-snippet">{replySnippet}</span>
                            </div>
                          )}

                          <div className="cc-msg-text">
                            {parsed.segments.map((seg, sIdx) =>
                              renderInlineSegment(seg, `${msg.id}-${sIdx}`),
                            )}
                          </div>

                          {previewsEnabled &&
                            parsed.imageUrls.map((imgUrl, i) => (
                              <a
                                key={`${msg.id}-img-${i}`}
                                href={imgUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ display: "inline-block" }}
                              >
                                <img className="cc-img-preview" src={imgUrl} alt="Shared attachment" loading="lazy" />
                              </a>
                            ))}

                          {previewsEnabled &&
                            parsed.ytUrls.map((yt, i) => (
                              <div key={`${msg.id}-yt-${i}`}>
                                <a
                                  href={yt.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="cc-yt-badge"
                                >
                                  <span className="ms" style={{ fontSize: 16 }}>
                                    play_circle
                                  </span>
                                  <span>YouTube Video ({yt.id})</span>
                                </a>
                              </div>
                            ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="cc-typing">
                {typingNames.length === 1 && `${typingNames[0]} is typing...`}
                {typingNames.length > 1 && `${typingNames.join(", ")} are typing...`}
              </div>

              <div className="cc-composer">
                {acQuery !== null && acMatches.length > 0 && (
                  <div className="cc-autocomplete" role="listbox">
                    {acMatches.map((m, idx) => {
                      const online = onlineIds.has(m.id);
                      return (
                        <div
                          key={m.id}
                          className={`cc-ac-item${idx === acIndex ? " selected" : ""}`}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            acceptMention(m.username);
                          }}
                        >
                          <img className="cc-ac-av" src={getUserAvatar(m)} alt={m.username} />
                          <span style={{ fontWeight: 700, color: m.color || "inherit" }}>
                            {getUserDisplayName(m)}
                          </span>
                          <span style={{ opacity: 0.7 }}>@{m.username}</span>
                          <span className="cc-ac-status">{online ? "Online" : "Offline"}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {replyTo && (
                  <div className="cc-reply-banner">
                    <span>
                      Replying to <strong>@{replyTo.username}</strong>: {replyTo.snippet}
                    </span>
                    <button
                      type="button"
                      className="cc-act-btn"
                      onClick={() => setReplyTo(null)}
                      aria-label="Cancel reply"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                <form className="cc-form-row" onSubmit={handleSend}>
                  <input
                    ref={composerInputRef}
                    value={draft}
                    onChange={(e) => handleComposerChange(e.target.value)}
                    onKeyDown={handleComposerKeyDown}
                    placeholder={`Message #${cleanChannelName(currentRoom)} (use @ to mention, **bold**, ||spoiler||)`}
                    maxLength={2000}
                    autoComplete="off"
                  />
                  <button type="submit" className="btn filled" disabled={!draft.trim()}>
                    <span className="ms" style={{ fontSize: 18 }}>
                      send
                    </span>
                    <span>Send</span>
                  </button>
                </form>
              </div>
            </>
          )}
        </div>

        {/* Right Members Sidebar */}
        <aside className={`cc-members${showMobileMembers ? " show" : ""}`}>
          <div className="cc-cat">Online — {onlineMembers.length}</div>
          {onlineMembers.map((m) => (
            <div key={m.id} className="cc-member-row" onClick={() => setProfileCardUser(m)}>
              <div className="cc-member-av-wrap">
                <img className="cc-member-av" src={getUserAvatar(m)} alt={getUserDisplayName(m)} />
                <span className="cc-status-dot" />
              </div>
              <div className="cc-user-name" style={{ color: m.color || "var(--on-surface)" }}>
                {getUserDisplayName(m)}
              </div>
            </div>
          ))}

          {offlineMembers.length > 0 && (
            <>
              <div className="cc-cat" style={{ marginTop: 12 }}>
                Offline — {offlineMembers.length}
              </div>
              {offlineMembers.map((m) => (
                <div key={m.id} className="cc-member-row off" onClick={() => setProfileCardUser(m)}>
                  <div className="cc-member-av-wrap">
                    <img className="cc-member-av" src={getUserAvatar(m)} alt={getUserDisplayName(m)} />
                    <span className="cc-status-dot offline" />
                  </div>
                  <div className="cc-user-name">{getUserDisplayName(m)}</div>
                </div>
              ))}
            </>
          )}
        </aside>
      </div>

      {/* Member Profile Card Modal */}
      {profileCardUser && (
        <div className="scrim" onClick={() => setProfileCardUser(null)}>
          <div ref={profileModalRef} className="cc-profile-modal" onClick={(e) => e.stopPropagation()}>
            <div
              className="cc-profile-banner"
              style={{ background: profileCardUser.color || "var(--primary)" }}
            />
            <div className="cc-profile-av-wrap">
              <img
                className="cc-profile-av"
                src={getUserAvatar(profileCardUser)}
                alt={getUserDisplayName(profileCardUser)}
              />
              <span
                className={`cc-status-dot${onlineIds.has(profileCardUser.id) ? "" : " offline"}`}
                style={{ width: 15, height: 15 }}
              />
            </div>
            <div className="cc-profile-body">
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>
                  {getUserDisplayName(profileCardUser)}
                </h2>
                {profileCardUser.is_admin && <span className="cc-badge-admin">ADMIN</span>}
              </div>
              <div style={{ fontSize: 13, color: "var(--on-surface-variant)", marginTop: 2 }}>
                @{profileCardUser.username} ·{" "}
                {onlineIds.has(profileCardUser.id) ? "Online now" : "Offline"}
              </div>

              <div
                style={{
                  marginTop: 14,
                  paddingTop: 12,
                  borderTop: "1px solid color-mix(in srgb, var(--outline-variant) 42%, transparent)",
                }}
              >
                <div className="cc-cat" style={{ padding: 0, marginBottom: 4 }}>
                  About Me
                </div>
                <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.45 }}>
                  {getUserBio(profileCardUser) || "No bio set yet."}
                </p>
              </div>

              {profileCardUser.created_at && (
                <div style={{ marginTop: 12 }}>
                  <div className="cc-cat" style={{ padding: 0, marginBottom: 4 }}>
                    Member Since
                  </div>
                  <div style={{ fontSize: 13, color: "var(--on-surface-variant)" }}>
                    {new Date(profileCardUser.created_at).toLocaleDateString(undefined, {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </div>
                </div>
              )}

              <div style={{ display: "flex", gap: 8, marginTop: 18 }}>
                <button
                  type="button"
                  className="btn filled"
                  style={{ flex: 1 }}
                  onClick={() => insertMention(profileCardUser.username)}
                >
                  Mention
                </button>
                {profileCardUser.id === me.id && (
                  <button
                    type="button"
                    className="btn tonal"
                    onClick={() => {
                      setProfileCardUser(null);
                      openSettings("profile");
                    }}
                  >
                    Edit Profile
                  </button>
                )}
                <button type="button" className="btn outlined" onClick={() => setProfileCardUser(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <div className="scrim" onClick={() => setSettingsOpen(false)}>
          <div ref={settingsModalRef} className="cc-settings-modal" onClick={(e) => e.stopPropagation()}>
            <div className="cc-settings-side">
              <div className="cc-cat">Settings</div>
              <button
                type="button"
                className={`cc-ch-btn${settingsTab === "profile" ? " on" : ""}`}
                onClick={() => setSettingsTab("profile")}
              >
                Profile
              </button>
              <button
                type="button"
                className={`cc-ch-btn${settingsTab === "account" ? " on" : ""}`}
                onClick={() => setSettingsTab("account")}
              >
                Account & Security
              </button>
              <button
                type="button"
                className={`cc-ch-btn${settingsTab === "prefs" ? " on" : ""}`}
                onClick={() => setSettingsTab("prefs")}
              >
                Chat Preferences
              </button>
              <div style={{ flex: 1 }} />
              <button type="button" className="btn outlined" onClick={() => setSettingsOpen(false)}>
                Close
              </button>
            </div>

            <div className="cc-settings-body">
              {settingsTab === "profile" && (
                <form onSubmit={saveProfileSettings} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <h2 style={{ margin: 0, fontSize: 20 }}>Public Profile</h2>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <img
                      src={setAvatarUrl || getUserAvatar(me)}
                      alt="Profile avatar"
                      style={{
                        width: 64,
                        height: 64,
                        borderRadius: "50%",
                        objectFit: "cover",
                        border: "2px solid var(--primary)",
                      }}
                    />
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn tonal"
                        style={{ height: 36, fontSize: 13 }}
                        onClick={() =>
                          setSetAvatarUrl(
                            generateGitHubIdenticon(`${me.username}#${Math.floor(Math.random() * 100000)}`, 90),
                          )
                        }
                      >
                        Randomize Identicon
                      </button>
                      <button
                        type="button"
                        className="btn outlined"
                        style={{ height: 36, fontSize: 13 }}
                        onClick={() => setSetAvatarUrl(generateGitHubIdenticon(me.username, 90))}
                      >
                        Reset Default
                      </button>
                    </div>
                  </div>

                  <label className="field">
                    <span className="field-label">Display Name</span>
                    <input
                      value={setDisplayName}
                      onChange={(e) => setSetDisplayName(e.target.value)}
                      maxLength={32}
                      placeholder={me.username}
                    />
                  </label>

                  <label className="field">
                    <span className="field-label">Custom Avatar URL</span>
                    <input
                      value={setAvatarUrl}
                      onChange={(e) => setSetAvatarUrl(e.target.value)}
                      placeholder="https://..."
                    />
                  </label>

                  <div>
                    <div className="field-label" style={{ marginBottom: 4 }}>
                      Quick Presets
                    </div>
                    <div className="cc-avatar-presets">
                      {PRESET_AVATARS.map((url, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className="cc-preset-btn"
                          onClick={() => setSetAvatarUrl(url)}
                          title={`Preset avatar ${idx + 1}`}
                        >
                          <img src={url} alt="" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="field">
                    <span className="field-label">About Me / Bio</span>
                    <textarea
                      rows={3}
                      value={setBio}
                      onChange={(e) => setSetBio(e.target.value)}
                      maxLength={160}
                      placeholder="Tell the community what you're watching..."
                    />
                  </label>

                  <label className="field">
                    <span className="field-label">Display Color</span>
                    <select
                      value={setColor}
                      onChange={(e) => setSetColor(e.target.value)}
                      style={{
                        borderRadius: "var(--r-md)",
                        background: "var(--surface-container-highest)",
                        padding: "12px 14px",
                        border: 0,
                        outline: 0,
                        color: "var(--on-surface)",
                      }}
                    >
                      {COLORS.map(([label, hex]) => (
                        <option key={hex} value={hex}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>

                  {profileFeedback && (
                    <p className={profileFeedback.kind === "err" ? "cc-auth-err" : "cc-auth-ok"}>
                      {profileFeedback.text}
                    </p>
                  )}

                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <button type="submit" className="btn filled" disabled={profileBusy}>
                      {profileBusy ? "Saving..." : "Save Profile"}
                    </button>
                  </div>
                </form>
              )}

              {settingsTab === "account" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <h2 style={{ margin: 0, fontSize: 20 }}>Account & Security</h2>
                  <p className="cc-auth-note">
                    Signed in as <strong>@{me.username}</strong>. Redirect origin:{" "}
                    <code>{getAuthRedirectUrl()}</code>
                  </p>

                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <label className="field">
                      <span className="field-label">Recovery / Notification Email</span>
                      <input
                        type="email"
                        value={accEmail}
                        onChange={(e) => setAccEmail(e.target.value)}
                        placeholder="you@example.com"
                      />
                    </label>
                    <button
                      type="button"
                      className="btn tonal"
                      style={{ alignSelf: "flex-start" }}
                      disabled={accBusy}
                      onClick={saveEmail}
                    >
                      Link / Update Email
                    </button>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      paddingTop: 12,
                      borderTop: "1px solid color-mix(in srgb, var(--outline-variant) 42%, transparent)",
                    }}
                  >
                    <label className="field">
                      <span className="field-label">New Password</span>
                      <input
                        type="password"
                        value={accPass1}
                        onChange={(e) => setAccPass1(e.target.value)}
                        placeholder="At least 8 characters"
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Confirm New Password</span>
                      <input
                        type="password"
                        value={accPass2}
                        onChange={(e) => setAccPass2(e.target.value)}
                        placeholder="Repeat new password"
                      />
                    </label>
                    <button
                      type="button"
                      className="btn filled"
                      style={{ alignSelf: "flex-start" }}
                      disabled={accBusy}
                      onClick={savePassword}
                    >
                      Update Password
                    </button>
                  </div>

                  {accFeedback && (
                    <p className={accFeedback.kind === "err" ? "cc-auth-err" : "cc-auth-ok"}>
                      {accFeedback.text}
                    </p>
                  )}
                </div>
              )}

              {settingsTab === "prefs" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <h2 style={{ margin: 0, fontSize: 20 }}>Chat Preferences</h2>

                  <button
                    type="button"
                    className="switch-row"
                    onClick={toggleDesktopNotifs}
                    role="switch"
                    aria-checked={notifsEnabled}
                  >
                    <span>Desktop Notifications</span>
                    <span className={`switch${notifsEnabled ? " on" : ""}`}>
                      <span className="thumb" />
                    </span>
                  </button>

                  <button
                    type="button"
                    className="switch-row"
                    onClick={() => setChimeEnabled((v) => !v)}
                    role="switch"
                    aria-checked={chimeEnabled}
                  >
                    <span>Mention Chime Sound</span>
                    <span className={`switch${chimeEnabled ? " on" : ""}`}>
                      <span className="thumb" />
                    </span>
                  </button>

                  <button
                    type="button"
                    className="switch-row"
                    onClick={() => setPreviewsEnabled((v) => !v)}
                    role="switch"
                    aria-checked={previewsEnabled}
                  >
                    <span>Inline Image & YouTube Previews</span>
                    <span className={`switch${previewsEnabled ? " on" : ""}`}>
                      <span className="thumb" />
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
