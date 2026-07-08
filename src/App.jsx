import React, { useState, useEffect } from "react";
import { supabase } from "./supabaseClient";
import {
  Plus, MapPin, Calendar, ShoppingBag, User, X, Megaphone, Check,
  MoreVertical, Flag, ShieldOff,
} from "lucide-react";

/* ---------------------------------------------------------
   STEP 4: the real Porchlight app, connected to Supabase.
   Auth (sign up / log in) works the same as Step 3.
   Once logged in, you see the real Board / Events / Market / Profile,
   all reading and writing to your actual database.
--------------------------------------------------------- */

const CATEGORY = {
  alert: { label: "Alert", color: "#C1432A" },
  event: { label: "Event", color: "#2F7A6B" },
  sale: { label: "For Sale", color: "#D9A62E" },
  lost: { label: "Lost & Found", color: "#7A5C8F" },
  general: { label: "General", color: "#5B564E" },
};

export default function App() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => listener.subscription.unsubscribe();
  }, []);

  if (loading) return <Centered>Loading...</Centered>;
  return session ? <MainApp session={session} /> : <AuthScreen />;
}

/* ---------------- AUTH (same as Step 3) ---------------- */

function AuthScreen() {
  const [mode, setMode] = useState("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { name: name || "New neighbor" } },
      });
      if (error) setMessage(error.message);
      else if (data.user) {
        setMessage("Check your email to confirm your account, then log in!");
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMessage(error.message);
    }
    setBusy(false);
  };

  return (
    <Centered>
      <div style={authStyles.card}>
        <h1 style={authStyles.title}>Porchlight</h1>
        <p style={authStyles.sub}>{mode === "signup" ? "Create your account" : "Welcome back"}</p>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {mode === "signup" && (
            <input style={authStyles.input} placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
          )}
          <input style={authStyles.input} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input style={authStyles.input} type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
          <button style={authStyles.button} disabled={busy} type="submit">
            {busy ? "Please wait..." : mode === "signup" ? "Sign up" : "Log in"}
          </button>
        </form>
        {message && <p style={authStyles.message}>{message}</p>}
        <p style={authStyles.switch} onClick={() => setMode(mode === "signup" ? "login" : "signup")}>
          {mode === "signup" ? "Already have an account? Log in" : "New here? Sign up"}
        </p>
      </div>
    </Centered>
  );
}

function Centered({ children }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#A9784F", fontFamily: "sans-serif" }}>
      {children}
    </div>
  );
}

const authStyles = {
  card: { background: "#FBF8F1", borderRadius: 16, padding: "32px 28px", width: 320, boxShadow: "0 20px 50px rgba(0,0,0,0.3)", textAlign: "center" },
  title: { margin: 0, color: "#2B2420", fontSize: 26 },
  sub: { color: "#8A7F70", fontSize: 13, marginBottom: 18 },
  input: { padding: "11px 13px", borderRadius: 8, border: "1.5px solid #DDD3C2", fontSize: 14, outline: "none" },
  button: { padding: "12px", borderRadius: 8, border: "none", background: "#2B2420", color: "#FBF8F1", fontSize: 14, fontWeight: 600, cursor: "pointer", marginTop: 4 },
  message: { fontSize: 12.5, color: "#C1432A", marginTop: 12 },
  switch: { fontSize: 12.5, color: "#2F7A6B", marginTop: 16, cursor: "pointer" },
};

/* ---------------- MAIN APP (real data) ---------------- */

function MainApp({ session }) {
  const [tab, setTab] = useState("board");
  const [posts, setPosts] = useState([]);
  const [events, setEvents] = useState([]);
  const [listings, setListings] = useState([]);
  const [myRsvps, setMyRsvps] = useState(new Set());
  const [profile, setProfile] = useState(null);
  const [showCompose, setShowCompose] = useState(false);
  const [blockedIds, setBlockedIds] = useState(new Set());
  const [reportTarget, setReportTarget] = useState(null);

  const loadBlocks = async () => {
    const { data } = await supabase.from("blocks").select("blocked_id").eq("blocker_id", session.user.id);
    setBlockedIds(new Set((data || []).map((b) => b.blocked_id)));
  };

  const loadPosts = async () => {
    const { data } = await supabase.from("posts").select("*, profiles(name)").order("created_at", { ascending: false });
    setPosts(data || []);
  };
  const loadEvents = async () => {
    const { data } = await supabase.from("events").select("*").order("event_date", { ascending: true });
    setEvents(data || []);
  };
  const loadRsvps = async () => {
    const { data } = await supabase.from("event_rsvps").select("event_id").eq("profile_id", session.user.id);
    setMyRsvps(new Set((data || []).map((r) => r.event_id)));
  };
  const loadListings = async () => {
    const { data } = await supabase.from("listings").select("*, profiles(name)").order("created_at", { ascending: false });
    setListings(data || []);
  };
  const loadProfile = async () => {
    let { data, error } = await supabase.from("profiles").select("*").eq("id", session.user.id).single();
    if (error || !data) {
      // Profile row wasn't created at signup (this can happen if email
      // confirmation was required first) — create it now instead.
      const { data: created } = await supabase
        .from("profiles")
        .insert({ id: session.user.id, name: session.user.email.split("@")[0] })
        .select()
        .single();
      data = created;
    }
    setProfile(data);
  };

  useEffect(() => { loadPosts(); loadEvents(); loadRsvps(); loadListings(); loadProfile(); loadBlocks(); }, []);

  const addPost = async ({ title, body, category }) => {
    await supabase.from("posts").insert({ author_id: session.user.id, title, body, category });
    loadPosts();
  };
  const addEvent = async ({ title, event_date, event_time, location }) => {
    await supabase.from("events").insert({ host_id: session.user.id, title, event_date, event_time, location });
    loadEvents();
  };
  const addListing = async ({ title, price, tag }) => {
    await supabase.from("listings").insert({ seller_id: session.user.id, title, price, tag });
    loadListings();
  };
  const toggleRsvp = async (eventId) => {
    if (myRsvps.has(eventId)) {
      await supabase.from("event_rsvps").delete().eq("event_id", eventId).eq("profile_id", session.user.id);
    } else {
      await supabase.from("event_rsvps").insert({ event_id: eventId, profile_id: session.user.id });
    }
    loadRsvps();
  };
  const saveProfile = async (fields) => {
    await supabase.from("profiles").update(fields).eq("id", session.user.id);
    loadProfile();
  };
  const submitReport = async ({ targetType, targetId, reason, details }) => {
    await supabase.from("reports").insert({
      reporter_id: session.user.id, target_type: targetType, target_id: targetId, reason, details,
    });
    setReportTarget(null);
  };
  const blockUser = async (userId) => {
    if (userId === session.user.id) return; // can't block yourself
    await supabase.from("blocks").insert({ blocker_id: session.user.id, blocked_id: userId });
    loadBlocks();
  };

  const visiblePosts = posts.filter((p) => !blockedIds.has(p.author_id));
  const visibleListings = listings.filter((l) => !blockedIds.has(l.seller_id));

  return (
    <div className="pl-app">
      <style>{APP_CSS}</style>

      <div className="pl-header">
        <div className="pl-brand">
          <div className="pl-brand-name">Porchlight</div>
          <div className="pl-brand-sub">YOUR NEIGHBORHOOD</div>
        </div>
        {tab !== "profile" && (
          <button className="pl-add-btn" onClick={() => setShowCompose(true)}><Plus size={22} color="#2B2420" /></button>
        )}
      </div>

      <div className="pl-body">
        {tab === "board" && (
          visiblePosts.length === 0
            ? <Empty text="No notices yet. Be the first to pin one!" />
            : visiblePosts.map((p) => (
                <PostCard
                  key={p.id}
                  post={p}
                  isMine={p.author_id === session.user.id}
                  onReport={() => setReportTarget({ type: "post", id: p.id })}
                  onBlock={() => blockUser(p.author_id)}
                />
              ))
        )}

        {tab === "events" && (
          <>
            <div className="pl-section-title">Upcoming nearby</div>
            {events.length === 0 && <Empty light text="No events yet — add the first one!" />}
            {events.map((e) => (
              <div key={e.id} className="pl-event-card">
                <div className="pl-event-date">{formatDate(e.event_date)}</div>
                <div className="pl-event-info">
                  <div className="pl-event-title">{e.title}</div>
                  <div className="pl-event-sub">{e.event_time || ""} {e.location ? `· ${e.location}` : ""}</div>
                </div>
                <button className={`pl-rsvp-btn ${myRsvps.has(e.id) ? "going" : ""}`} onClick={() => toggleRsvp(e.id)}>
                  {myRsvps.has(e.id) ? <><Check size={13} /> Going</> : "RSVP"}
                </button>
              </div>
            ))}
          </>
        )}

        {tab === "market" && (
          <>
            <div className="pl-section-title">Nearby listings</div>
            {visibleListings.length === 0 && <Empty light text="No listings yet — post something!" />}
            <div className="pl-market-grid">
              {visibleListings.map((it) => (
                <ItemCard
                  key={it.id}
                  item={it}
                  isMine={it.seller_id === session.user.id}
                  onReport={() => setReportTarget({ type: "listing", id: it.id })}
                  onBlock={() => blockUser(it.seller_id)}
                />
              ))}
            </div>
          </>
        )}

        {tab === "profile" && profile && (
          <ProfileTab session={session} profile={profile} onSave={saveProfile} />
        )}
      </div>

      {showCompose && (
        <ComposeModal
          tab={tab}
          onClose={() => setShowCompose(false)}
          onSubmitPost={addPost}
          onSubmitEvent={addEvent}
          onSubmitListing={addListing}
        />
      )}

      {reportTarget && (
        <ReportModal
          target={reportTarget}
          onClose={() => setReportTarget(null)}
          onSubmit={submitReport}
        />
      )}

      <div className="pl-navbar">
        <button className={`pl-nav-btn ${tab === "board" ? "active" : ""}`} onClick={() => setTab("board")}><Megaphone size={19} /> Board</button>
        <button className={`pl-nav-btn ${tab === "events" ? "active" : ""}`} onClick={() => setTab("events")}><Calendar size={19} /> Events</button>
        <button className={`pl-nav-btn ${tab === "market" ? "active" : ""}`} onClick={() => setTab("market")}><ShoppingBag size={19} /> Market</button>
        <button className={`pl-nav-btn ${tab === "profile" ? "active" : ""}`} onClick={() => setTab("profile")}><User size={19} /> Profile</button>
      </div>
    </div>
  );
}

function Empty({ text, light }) {
  return <div style={{ textAlign: "center", padding: "30px 20px", color: light ? "#FBF8F1" : "#8A7F70", fontSize: 13.5 }}>{text}</div>;
}

function formatDate(d) {
  if (!d) return "TBD";
  const date = new Date(d + "T00:00:00");
  return date.toLocaleDateString("en-US", { weekday: "short", day: "numeric" }).toUpperCase();
}

function SafetyMenu({ isMine, onReport, onBlock }) {
  const [open, setOpen] = useState(false);
  if (isMine) return null;
  return (
    <div className="pl-safety-menu">
      <button className="pl-safety-trigger" onClick={() => setOpen((o) => !o)}>
        <MoreVertical size={16} color="#8A7F70" />
      </button>
      {open && (
        <div className="pl-safety-dropdown">
          <button onClick={() => { setOpen(false); onReport(); }}><Flag size={13} /> Report</button>
          <button onClick={() => { setOpen(false); onBlock(); }}><ShieldOff size={13} /> Block neighbor</button>
        </div>
      )}
    </div>
  );
}

function PostCard({ post, isMine, onReport, onBlock }) {
  const cat = CATEGORY[post.category] || CATEGORY.general;
  return (
    <div className="pl-card">
      <div className="pl-pin" style={{ background: cat.color }}><div className="pl-pin-shine" /></div>
      <div className="pl-card-tape" />
      <SafetyMenu isMine={isMine} onReport={onReport} onBlock={onBlock} />
      <div className="pl-card-tag" style={{ color: cat.color, borderColor: cat.color }}>{cat.label}</div>
      <div className="pl-card-title">{post.title}</div>
      <div className="pl-card-body">{post.body}</div>
      <div className="pl-card-meta">
        <span>{post.profiles?.name || "Neighbor"}</span>
        <span className="pl-dot">•</span>
        <span>{new Date(post.created_at).toLocaleDateString()}</span>
      </div>
    </div>
  );
}

function ItemCard({ item, isMine, onReport, onBlock }) {
  return (
    <div className="pl-item-card" style={{ position: "relative" }}>
      <SafetyMenu isMine={isMine} onReport={onReport} onBlock={onBlock} />
      <span className="pl-item-tag">{item.tag || "General"}</span>
      <div className="pl-item-title">{item.title}</div>
      <div className="pl-item-price">{item.price}</div>
      <div className="pl-item-seller">{item.profiles?.name || "Neighbor"}</div>
    </div>
  );
}

const REPORT_REASONS = ["Spam", "Scam or fraud", "Inappropriate content", "Harassment", "Other"];

function ReportModal({ target, onClose, onSubmit }) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [sent, setSent] = useState(false);

  const submit = async () => {
    await onSubmit({ targetType: target.type, targetId: target.id, reason, details });
    setSent(true);
    setTimeout(onClose, 1200);
  };

  return (
    <div className="pl-modal-backdrop" onClick={onClose}>
      <div className="pl-modal" onClick={(e) => e.stopPropagation()}>
        <div className="pl-modal-header">
          <div className="pl-modal-title">Report this {target.type}</div>
          <button className="pl-icon-btn" onClick={onClose}><X size={20} color="#2B2420" /></button>
        </div>
        {sent ? (
          <p style={{ fontSize: 14, color: "#2F7A6B", fontWeight: 600 }}>Thanks — we've received your report.</p>
        ) : (
          <>
            <div className="pl-modal-field">
              <div className="pl-modal-label">Reason</div>
              <div className="pl-cat-row">
                {REPORT_REASONS.map((r) => (
                  <button key={r} className={`pl-cat-chip ${reason === r ? "active" : ""}`} style={{ "--chip-color": "#C1432A" }} onClick={() => setReason(r)}>
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <div className="pl-modal-field">
              <div className="pl-modal-label">Details (optional)</div>
              <textarea className="pl-textarea" rows={3} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Anything else we should know?" />
            </div>
            <button className="pl-btn-primary" onClick={submit}>Submit report</button>
          </>
        )}
      </div>
    </div>
  );
}

function ProfileTab({ session, profile, onSave }) {
  const [name, setName] = useState(profile.name || "");
  const [street, setStreet] = useState(profile.street || "");
  const [bio, setBio] = useState(profile.bio || "");
  const [saved, setSaved] = useState(false);

  const handleSave = async () => {
    await onSave({ name, street, bio });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  return (
    <div className="pl-profile-card">
      <div className="pl-profile-avatar">{(name || "?")[0]}</div>
      <div className="pl-profile-name">{name || "You"}</div>
      <div className="pl-profile-street" style={{ marginBottom: 16 }}>{session.user.email}</div>
      <div className="pl-modal-label">Name</div>
      <input className="pl-input" value={name} onChange={(e) => setName(e.target.value)} style={{ marginBottom: 14 }} />
      <div className="pl-modal-label">Street</div>
      <input className="pl-input" value={street} onChange={(e) => setStreet(e.target.value)} style={{ marginBottom: 14 }} />
      <div className="pl-modal-label">About</div>
      <textarea className="pl-textarea" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} style={{ marginBottom: 16 }} />
      <button className="pl-btn-primary" onClick={handleSave}>{saved ? "Saved! ✓" : "Save changes"}</button>
      <button className="pl-btn-primary" style={{ background: "transparent", color: "#C1432A", border: "1.5px solid #C1432A", marginTop: 10 }} onClick={() => supabase.auth.signOut()}>
        Log out
      </button>
    </div>
  );
}

function ComposeModal({ tab, onClose, onSubmitPost, onSubmitEvent, onSubmitListing }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("general");
  const [price, setPrice] = useState("");
  const [tag, setTag] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [location, setLocation] = useState("");

  const submit = async () => {
    if (!title.trim()) return;
    if (tab === "events") await onSubmitEvent({ title, event_date: date, event_time: time, location });
    else if (tab === "market") await onSubmitListing({ title, price, tag });
    else await onSubmitPost({ title, body, category });
    onClose();
  };

  return (
    <div className="pl-modal-backdrop" onClick={onClose}>
      <div className="pl-modal" onClick={(e) => e.stopPropagation()}>
        <div className="pl-modal-header">
          <div className="pl-modal-title">
            {tab === "events" ? "Add an event" : tab === "market" ? "Post a listing" : "Pin a notice"}
          </div>
          <button className="pl-icon-btn" onClick={onClose}><X size={20} color="#2B2420" /></button>
        </div>

        {tab === "board" && (
          <div className="pl-modal-field">
            <div className="pl-modal-label">Category</div>
            <div className="pl-cat-row">
              {Object.entries(CATEGORY).map(([key, val]) => (
                <button key={key} className={`pl-cat-chip ${category === key ? "active" : ""}`} style={{ "--chip-color": val.color }} onClick={() => setCategory(key)}>
                  {val.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="pl-modal-field">
          <div className="pl-modal-label">Title</div>
          <input className="pl-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What's going on?" />
        </div>

        {tab === "board" && (
          <div className="pl-modal-field">
            <div className="pl-modal-label">Details</div>
            <textarea className="pl-textarea" rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Add a bit more detail..." />
          </div>
        )}

        {tab === "events" && (
          <>
            <div className="pl-modal-field">
              <div className="pl-modal-label">Date</div>
              <input className="pl-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="pl-modal-field">
              <div className="pl-modal-label">Time</div>
              <input className="pl-input" placeholder="e.g. 6:00 PM" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <div className="pl-modal-field">
              <div className="pl-modal-label">Location</div>
              <input className="pl-input" value={location} onChange={(e) => setLocation(e.target.value)} />
            </div>
          </>
        )}

        {tab === "market" && (
          <>
            <div className="pl-modal-field">
              <div className="pl-modal-label">Price</div>
              <input className="pl-input" placeholder="e.g. $20 or Free" value={price} onChange={(e) => setPrice(e.target.value)} />
            </div>
            <div className="pl-modal-field">
              <div className="pl-modal-label">Tag</div>
              <input className="pl-input" placeholder="e.g. Furniture" value={tag} onChange={(e) => setTag(e.target.value)} />
            </div>
          </>
        )}

        <button className="pl-btn-primary" disabled={!title.trim()} onClick={submit}>
          {tab === "events" ? "Add event" : tab === "market" ? "Post listing" : "Pin to the board"}
        </button>
      </div>
    </div>
  );
}

const APP_CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Fraunces:wght@500;600;700&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500&display=swap');
  * { box-sizing: border-box; }
  .pl-app {
    font-family: 'Inter', sans-serif; width: 100%; max-width: 430px; margin: 0 auto;
    min-height: 100vh; overflow: hidden; position: relative; display: flex; flex-direction: column;
    color: #2B2420;
    background:
      radial-gradient(circle at 15% 20%, rgba(139,94,60,0.35) 0%, transparent 3%),
      radial-gradient(circle at 65% 10%, rgba(139,94,60,0.3) 0%, transparent 2.5%),
      radial-gradient(circle at 40% 60%, rgba(139,94,60,0.3) 0%, transparent 2.5%),
      radial-gradient(circle at 85% 75%, rgba(139,94,60,0.3) 0%, transparent 3%),
      radial-gradient(circle at 25% 85%, rgba(139,94,60,0.28) 0%, transparent 2.5%),
      linear-gradient(#B5895B, #A9784F);
    background-size: 90px 90px, 110px 110px, 95px 95px, 100px 100px, 105px 105px, cover;
  }
  .pl-header { padding: 22px 22px 14px; display: flex; align-items: center; justify-content: space-between; }
  .pl-brand-name { font-family: 'Fraunces', serif; font-size: 26px; font-weight: 700; color: #FBF8F1; text-shadow: 0 2px 6px rgba(0,0,0,0.25); }
  .pl-brand-sub { font-family: 'IBM Plex Mono', monospace; font-size: 11px; color: #F0E4D0; letter-spacing: 0.5px; opacity: 0.85; }
  .pl-add-btn { width: 44px; height: 44px; border-radius: 50%; border: none; cursor: pointer; background: #FBF8F1; display: flex; align-items: center; justify-content: center; box-shadow: 0 6px 14px rgba(0,0,0,0.3); }
  .pl-body { flex: 1; overflow-y: auto; padding: 6px 18px 90px; }
  .pl-card { background: #FBF8F1; border-radius: 3px; padding: 22px 18px 16px; margin: 22px 6px 30px; position: relative; box-shadow: 0 10px 20px rgba(0,0,0,0.28); }
  .pl-pin { position: absolute; top: -11px; left: 50%; transform: translateX(-50%); width: 20px; height: 20px; border-radius: 50%; box-shadow: 0 3px 6px rgba(0,0,0,0.4); }
  .pl-pin-shine { position: absolute; top: 3px; left: 4px; width: 6px; height: 6px; border-radius: 50%; background: rgba(255,255,255,0.55); }
  .pl-card-tape { position: absolute; top: -8px; right: 14px; width: 46px; height: 16px; background: rgba(255,255,255,0.55); transform: rotate(4deg); }
  .pl-card-tag { display: inline-block; font-family: 'IBM Plex Mono', monospace; font-size: 10.5px; font-weight: 500; letter-spacing: 0.5px; text-transform: uppercase; border: 1px solid; border-radius: 20px; padding: 3px 10px; margin-bottom: 10px; }
  .pl-card-title { font-family: 'Fraunces', serif; font-size: 18px; font-weight: 600; line-height: 1.3; margin-bottom: 6px; }
  .pl-card-body { font-size: 13.5px; line-height: 1.5; color: #4A433C; margin-bottom: 12px; }
  .pl-card-meta { font-family: 'IBM Plex Mono', monospace; font-size: 10.5px; color: #8A7F70; display: flex; gap: 6px; align-items: center; }
  .pl-safety-menu { position: absolute; top: 14px; right: 14px; z-index: 2; }
  .pl-safety-trigger { background: none; border: none; cursor: pointer; padding: 4px; border-radius: 6px; }
  .pl-safety-trigger:hover { background: rgba(0,0,0,0.05); }
  .pl-safety-dropdown { position: absolute; top: 26px; right: 0; background: #FBF8F1; border: 1px solid #E5DCC9; border-radius: 10px; box-shadow: 0 8px 20px rgba(0,0,0,0.25); overflow: hidden; min-width: 160px; }
  .pl-safety-dropdown button { display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; padding: 10px 13px; background: none; border: none; font-size: 12.5px; color: #2B2420; cursor: pointer; font-family: 'Inter', sans-serif; }
  .pl-safety-dropdown button:hover { background: #F2EDE0; }
  .pl-navbar { display: flex; background: rgba(41,30,20,0.4); backdrop-filter: blur(6px); border-top: 1px solid rgba(255,255,255,0.15); position: fixed; bottom: 0; left: 0; right: 0; max-width: 430px; margin: 0 auto; }
  .pl-nav-btn { flex: 1; background: none; border: none; padding: 12px 0 14px; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 10.5px; font-weight: 600; color: rgba(251,248,241,0.6); }
  .pl-nav-btn.active { color: #FBF8F1; }
  .pl-modal-backdrop { position: fixed; inset: 0; background: rgba(20,14,8,0.55); z-index: 30; display: flex; align-items: flex-end; justify-content: center; }
  .pl-modal { background: #FBF8F1; width: 100%; max-width: 430px; border-radius: 22px 22px 0 0; padding: 22px 20px 26px; max-height: 85vh; overflow-y: auto; }
  .pl-modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
  .pl-modal-title { font-family: 'Fraunces', serif; font-size: 20px; font-weight: 600; }
  .pl-icon-btn { background: none; border: none; cursor: pointer; }
  .pl-modal-field { margin-bottom: 16px; }
  .pl-modal-label { font-family: 'IBM Plex Mono', monospace; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.5px; color: #8A7F70; margin-bottom: 7px; }
  .pl-cat-row { display: flex; flex-wrap: wrap; gap: 8px; }
  .pl-cat-chip { border: 1.5px solid var(--chip-color); color: var(--chip-color); background: transparent; padding: 6px 13px; border-radius: 20px; font-size: 12.5px; font-weight: 600; cursor: pointer; }
  .pl-cat-chip.active { background: var(--chip-color); color: #FBF8F1; }
  .pl-input, .pl-textarea { width: 100%; border: 1.5px solid #DDD3C2; border-radius: 10px; padding: 11px 13px; font-family: 'Inter', sans-serif; font-size: 14px; color: #2B2420; outline: none; resize: none; }
  .pl-btn-primary { width: 100%; background: #2B2420; color: #FBF8F1; border: none; border-radius: 12px; padding: 14px; font-size: 15px; font-weight: 600; cursor: pointer; font-family: 'Inter', sans-serif; }
  .pl-btn-primary:disabled { opacity: 0.4; cursor: not-allowed; }
  .pl-section-title { font-family: 'Fraunces', serif; color: #FBF8F1; font-size: 15px; font-weight: 600; margin: 14px 8px 12px; text-shadow: 0 1px 4px rgba(0,0,0,0.3); }
  .pl-event-card { background: #FBF8F1; border-radius: 14px; padding: 14px; margin: 0 6px 14px; display: flex; gap: 14px; align-items: center; box-shadow: 0 8px 18px rgba(0,0,0,0.22); }
  .pl-event-date { font-family: 'IBM Plex Mono', monospace; background: #2F7A6B; color: #FBF8F1; border-radius: 9px; padding: 8px 10px; font-size: 11px; font-weight: 500; text-align: center; line-height: 1.3; min-width: 52px; }
  .pl-event-title { font-family: 'Fraunces', serif; font-weight: 600; font-size: 15.5px; }
  .pl-event-sub { font-size: 12px; color: #8A7F70; margin-top: 2px; }
  .pl-rsvp-btn { border: 1.5px solid #2F7A6B; color: #2F7A6B; background: transparent; border-radius: 20px; padding: 6px 12px; font-size: 12px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 4px; white-space: nowrap; }
  .pl-rsvp-btn.going { background: #2F7A6B; color: #FBF8F1; }
  .pl-market-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding: 0 6px; }
  .pl-item-card { background: #FBF8F1; border-radius: 14px; padding: 12px; box-shadow: 0 8px 16px rgba(0,0,0,0.22); }
  .pl-item-tag { font-family: 'IBM Plex Mono', monospace; font-size: 9.5px; color: #D9A62E; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px; display: inline-block; }
  .pl-item-title { font-family: 'Fraunces', serif; font-weight: 600; font-size: 13.5px; line-height: 1.3; margin-bottom: 4px; }
  .pl-item-price { font-weight: 700; font-size: 14px; margin-bottom: 3px; }
  .pl-item-seller { font-size: 11px; color: #8A7F70; }
  .pl-profile-card { background: #FBF8F1; border-radius: 16px; padding: 22px; margin: 8px 6px; box-shadow: 0 8px 18px rgba(0,0,0,0.22); }
  .pl-profile-avatar { width: 68px; height: 68px; border-radius: 50%; background: linear-gradient(135deg,#D9A62E,#C1432A); display: flex; align-items: center; justify-content: center; font-family: 'Fraunces', serif; font-size: 26px; color: #FBF8F1; margin: 0 auto 12px; }
  .pl-profile-name { text-align: center; font-family: 'Fraunces', serif; font-size: 19px; font-weight: 600; }
  .pl-profile-street { text-align: center; font-size: 12.5px; color: #8A7F70; font-family: 'IBM Plex Mono', monospace; }
`;
