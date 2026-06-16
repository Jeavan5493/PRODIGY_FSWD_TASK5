import React, { useState, useEffect } from 'react';
import { useAuth, AuthProvider } from './context/AuthContext';
import { CreatePost } from './components/CreatePost';
import { PostCard } from './components/PostCard';
import { NotificationsList } from './components/NotificationsList';
import { TrendingTags } from './components/TrendingTags';
import { ProfileView } from './components/ProfileView';
import { Home, Compass, Bell, User as UserIcon, LogOut, Search, Hash, Flame, Sparkles, LogIn, Laptop, X } from 'lucide-react';
import { collection, query, orderBy, onSnapshot, getDocs, where } from 'firebase/firestore';
import { db } from './lib/firebase';
import { Post } from './types';

function MainAppContent() {
  const { user, userProfile, loading, signInWithGoogle, signOutUser, registerProfile, isNewUser } = useAuth();
  
  // Navigation State
  const [activeTab, setActiveTab] = useState<'feed' | 'explore' | 'notifications' | 'profile'>('feed');
  const [viewingProfileUid, setViewingProfileUid] = useState<string | null>(null);

  // Feed State
  const [posts, setPosts] = useState<{ id: string; post: Post }[]>([]);
  const [feedLoading, setFeedLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTagQuery, setSelectedTagQuery] = useState<string | null>(null);
  
  // Onboarding registration state
  const [regUsername, setRegUsername] = useState('');
  const [regDisplayName, setRegDisplayName] = useState('');
  const [regBio, setRegBio] = useState('');
  const [regPhoto, setRegPhoto] = useState('');
  const [regError, setRegError] = useState('');
  const [onboardingSubmitting, setOnboardingSubmitting] = useState(false);

  // Subscribe to Posts Feed
  useEffect(() => {
    if (!userProfile) return;

    const postsRef = collection(db, 'posts');
    const q = query(postsRef, orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: { id: string; post: Post }[] = [];
      snapshot.forEach((doc) => {
        list.push({
          id: doc.id,
          post: doc.data() as Post
        });
      });
      setPosts(list);
      setFeedLoading(false);
    }, (err) => {
      console.error('Error fetching global posts feed:', err);
      setFeedLoading(false);
    });

    return () => unsubscribe();
  }, [userProfile]);

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regUsername.trim()) return;

    setOnboardingSubmitting(true);
    setRegError('');
    try {
      // Check if username has bad characters or is taken, simple checks
      const cleanUser = regUsername.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
      if (cleanUser.length < 3) {
        throw new Error('Username must be at least 3 characters long');
      }

      // Check username uniqueness by querying exactly for cleanUser
      const uQuery = query(collection(db, 'users'), where('username', '==', cleanUser));
      const querySnap = await getDocs(uQuery);
      if (!querySnap.empty) {
        throw new Error('This username is already claimed by another. Try another!');
      }

      await registerProfile(cleanUser, regDisplayName, regBio, regPhoto);
    } catch (err: any) {
      setRegError(err.message || 'Error occurred while saving profile');
    } finally {
      setOnboardingSubmitting(false);
    }
  };

  const handleTagNavigation = (tag: string) => {
    setSelectedTagQuery(tag);
    setSearchQuery('');
    setActiveTab('explore');
  };

  const handleProfileNavigation = (userId: string) => {
    setViewingProfileUid(userId);
    setActiveTab('profile');
  };

  const handleNotificationPostClick = (postId: string) => {
    // Jump to Feed, highlight or show
    setActiveTab('feed');
  };

  // Filter posts for Home Feed vs Search
  const filteredPosts = posts.filter(({ post }) => {
    // If exploring tags
    if (selectedTagQuery && activeTab === 'explore') {
      return post.tags && post.tags.map(t => t.toLowerCase()).includes(selectedTagQuery.toLowerCase());
    }
    // If standard custom search query
    if (searchQuery.trim() && activeTab === 'explore') {
      const s = searchQuery.toLowerCase().trim();
      return (
        post.content.toLowerCase().includes(s) ||
        post.authorName.toLowerCase().includes(s) ||
        post.authorUsername.toLowerCase().includes(s)
      );
    }
    return true;
  });

  // Get total unread notifications count targeting the user's specific collection path/query
  const [unreadNotifsCount, setUnreadNotifsCount] = useState(0);
  useEffect(() => {
    if (!userProfile) return;

    const notifsRef = collection(db, 'notifications');
    const q = query(notifsRef, where('userId', '==', userProfile.uid), where('isRead', '==', false));
    const unsubscribe = onSnapshot(q, (snap) => {
      setUnreadNotifsCount(snap.size);
    });

    return () => unsubscribe();
  }, [userProfile]);

  if (loading) {
    return (
      <div id="app-loading-screen" className="min-h-screen bg-gradient-to-br from-[#1a1c2c] via-[#4a192c] to-[#121212] flex flex-col justify-center items-center text-white">
        <div className="flex flex-col items-center gap-4 text-center bg-white/10 backdrop-blur-xl border border-white/20 p-8 rounded-3xl shadow-2xl">
          <span className="w-10 h-10 border-4 border-pink-500 border-t-transparent rounded-full animate-spin"></span>
          <p className="text-white/85 font-semibold text-sm">Synchronizing Cloud Services...</p>
        </div>
      </div>
    );
  }

  // --- 1. SIGN IN SCREEN ---
  if (!user) {
    return (
      <div id="splash-auth-screen" className="min-h-screen bg-gradient-to-br from-[#1a1c2c] via-[#4a192c] to-[#121212] flex flex-col items-center justify-center p-4 text-white">
        <div className="w-full max-w-md bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-6 sm:p-8 shadow-2xl flex flex-col items-center">
          
          {/* Logo Branding */}
          <div className="w-16 h-16 bg-gradient-to-tr from-pink-500 to-purple-600 rounded-2xl flex items-center justify-center rotate-6 shadow-lg mb-6 hover:rotate-12 transition-transform">
            <Sparkles size={32} className="text-white fill-white/10" />
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight text-center font-display">
            CanvasSocial
          </h1>
          <p className="text-xs sm:text-sm text-white/65 mt-2 text-center max-w-xs px-2 leading-relaxed">
            A high-fidelity social workspace to share code milestones, creative designs, and connect with peers.
          </p>

          <div className="w-full h-[1px] bg-white/10 my-6" />

          {/* Core Sign In popup button */}
          <button
            onClick={signInWithGoogle}
            id="google-login-btn"
            className="w-full bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white px-5 py-3 rounded-2xl font-semibold flex items-center justify-center gap-3 transition-all hover:scale-[1.02] shadow-lg shadow-pink-500/10 cursor-pointer"
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
              <path d="M12.24 10.285V14.4h6.887c-.648 2.41-2.519 4.114-6.887 4.114-4.643 0-8.4-3.757-8.4-8.4s3.757-8.4 8.4-8.4c2.25 0 4.185.836 5.64 2.214l3.186-3.186C18.428 1.48 15.6.5 12.24.5.553.5 0 11.053 0 12.24s11.053 11.74 12.24 11.74c6.126 0 11.758-4.41 11.758-11.74 0-.78-.078-1.5-.234-2.214H12.24z"/>
            </svg>
            Sign in with Google Account
          </button>

          <p className="text-[10px] text-white/45 mt-5 text-center px-4 leading-normal select-none">
            Using Google Authentication secures your private data while authorizing connection to shared databases instantly.
          </p>
        </div>
      </div>
    );
  }

  // --- 2. PROFILE ONBOARDING REGISTRATION SCREEN ---
  if (isNewUser) {
    return (
      <div id="onboarding-profile-screen" className="min-h-screen bg-gradient-to-br from-[#1a1c2c] via-[#4a192c] to-[#121212] flex flex-col items-center justify-center p-4 text-white">
        <div className="w-full max-w-lg bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-6 sm:p-8 shadow-2xl">
          
          <div className="flex items-center gap-3 mb-4">
            <span className="p-2.5 bg-white/10 rounded-2xl text-pink-400">
              <UserIcon size={24} />
            </span>
            <div>
              <h2 className="text-xl font-bold text-white leading-snug font-display">Design Your Persona</h2>
              <p className="text-xs text-white/50 font-medium">Configure username and bio to share posts</p>
            </div>
          </div>

          <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-4 mt-5">
            {regError && (
              <div id="reg-error-callout" className="bg-rose-500/10 border border-rose-500/25 text-rose-300 rounded-xl p-3.5 text-xs font-semibold">
                ⚠️ {regError}
              </div>
            )}

            <div>
              <label className="text-xs font-bold text-white/45 block mb-1.5">DisplayName</label>
              <input
                type="text"
                placeholder="E.g., Alice Vance"
                value={regDisplayName}
                onChange={(e) => setRegDisplayName(e.target.value)}
                required
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:bg-white/10 focus:border-pink-500 transition-all font-medium placeholder-white/20"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-white/45 block mb-1.5">Unique Username</label>
              <div className="relative flex items-center">
                <span className="absolute left-3.5 text-white/40 font-bold text-sm">@</span>
                <input
                  type="text"
                  placeholder="alice_v"
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  required
                  className="w-full bg-white/5 border border-white/10 rounded-xl pl-8 pr-3.5 py-2.5 text-sm text-white outline-none focus:bg-white/10 focus:border-pink-500 transition-all font-bold placeholder-white/20"
                />
              </div>
              <p className="text-[10px] text-white/40 mt-1 leading-normal">
                Only letters, numbers, and underscores are allowed.
              </p>
            </div>

            <div>
              <label className="text-xs font-bold text-white/45 block mb-1.5">Aesthetic Bio</label>
              <textarea
                placeholder="Software designer interested in generative grids, synthwave, and UX details..."
                value={regBio}
                onChange={(e) => setRegBio(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:bg-white/10 focus:border-pink-500 transition-all resize-none h-20 leading-relaxed placeholder-white/20"
              />
            </div>

            <button
              type="submit"
              disabled={onboardingSubmitting}
              id="finalize-onboarding-btn"
              className="w-full bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white py-3.5 rounded-full font-semibold flex items-center justify-center gap-1.5 transition-all shadow-lg shadow-pink-500/10 disabled:opacity-50 cursor-pointer"
            >
              {onboardingSubmitting ? (
                <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
              ) : (
                <>
                  <Sparkles size={16} />
                  Launch Workspace profile
                </>
              )}
            </button>
          </form>

          {/* Sign out link if they want to cancel onboarding */}
          <div className="text-center mt-5">
            <button
              onClick={() => signOutUser()}
              className="text-xs text-white/40 hover:text-white/60 font-semibold cursor-pointer"
            >
              Sign out of Google Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- 3. CORE AUTHORIZED DESKTOP WORKSPACE LAYOUT ---
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1a1c2c] via-[#4a192c] to-[#121212] flex flex-col text-white font-sans selection:bg-pink-500/35 selection:text-pink-200">
      
      {/* 1. Header Navigation Bar */}
      <header className="bg-black/25 border-b border-white/10 sticky top-0 z-40 backdrop-blur-xl">
        <div className="w-full max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          
          {/* Logo */}
          <div
            className="flex items-center gap-2.5 cursor-pointer group"
            onClick={() => {
              setActiveTab('feed');
              setSelectedTagQuery(null);
            }}
          >
            <div className="w-9 h-9 bg-gradient-to-tr from-pink-500 to-purple-600 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform shadow-lg shadow-pink-500/15">
              <Sparkles size={18} className="text-white fill-white/15" />
            </div>
            <span className="font-extrabold text-white tracking-tight text-sm sm:text-base hidden sm:block font-display">
              CanvasSocial
            </span>
          </div>

          {/* Central search/query filter feedback */}
          {selectedTagQuery && (
            <div className="bg-pink-500/20 text-pink-300 border border-pink-500/30 px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 select-none animate-fade-in">
              <Hash size={12} />
              Filtering hashtag: #{selectedTagQuery}
              <button
                onClick={() => setSelectedTagQuery(null)}
                className="hover:bg-pink-500/40 text-pink-100 rounded-full p-0.5 cursor-pointer"
                title="Clear tag search"
              >
                <X size={10} />
              </button>
            </div>
          )}

          {/* Right Navigation controls info */}
          <div className="flex items-center gap-3">
            <div
              className="flex items-center gap-2.5 p-1 bg-white/5 border border-white/10 rounded-xl px-3 cursor-pointer hover:bg-white/10 transition-colors"
              onClick={() => handleProfileNavigation(userProfile.uid)}
            >
              <img
                src={userProfile.photoURL}
                alt="My Compact Avatar"
                className="w-7 h-7 rounded-full object-cover border border-white/15"
              />
              <span className="text-xs font-bold text-white/85 max-w-[80px] sm:max-w-[120px] truncate hidden sm:inline">
                {userProfile.displayName}
              </span>
            </div>

            <button
              onClick={() => signOutUser()}
              id="header-logout-btn"
              className="p-2 border border-white/10 bg-white/5 hover:bg-rose-500/10 text-white/40 hover:text-rose-400 rounded-xl transition-colors cursor-pointer"
              title="Sign Out Workspace"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* 2. Primary Layout grid */}
      <main className="w-full max-w-7xl mx-auto px-4 py-6 flex-1 grid grid-cols-1 md:grid-cols-12 gap-6">
        
        {/* Left Drawer Dashboard Navigation */}
        <section className="md:col-span-3 flex flex-row md:flex-col gap-1 sm:gap-2 overflow-x-auto md:overflow-x-visible pb-3 md:pb-0 scrollbar-none shrink-0">
          
          <button
            onClick={() => {
              setActiveTab('feed');
              setSelectedTagQuery(null);
            }}
            id="tab-btn-feed"
            className={`flex items-center gap-3 px-4 py-3 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 cursor-pointer border ${
              activeTab === 'feed' && !selectedTagQuery
                ? 'bg-gradient-to-r from-pink-500 to-purple-600 border-pink-500/20 text-white shadow-lg shadow-pink-500/10'
                : 'bg-white/10 md:bg-transparent border-white/10 hover:bg-white/15 text-white/60 hover:text-white'
            }`}
          >
            <Home size={18} />
            <span className="hidden md:inline">Home Feed</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('explore');
              setSelectedTagQuery(null);
            }}
            id="tab-btn-explore"
            className={`flex items-center gap-3 px-4 py-3 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 cursor-pointer border ${
              activeTab === 'explore'
                ? 'bg-gradient-to-r from-pink-500 to-purple-600 border-pink-500/20 text-white shadow-lg shadow-pink-500/10'
                : 'bg-white/10 md:bg-transparent border-white/10 hover:bg-white/15 text-white/60 hover:text-white'
            }`}
          >
            <Compass size={18} />
            <span className="hidden md:inline">Explore Content</span>
          </button>

          <button
            onClick={() => setActiveTab('notifications')}
            id="tab-btn-notifications"
            className={`flex items-center gap-3 px-4 py-3 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 relative cursor-pointer border ${
              activeTab === 'notifications'
                ? 'bg-gradient-to-r from-pink-500 to-purple-600 border-pink-500/20 text-white shadow-lg shadow-pink-500/10'
                : 'bg-white/10 md:bg-transparent border-white/10 hover:bg-white/15 text-white/60 hover:text-white'
            }`}
          >
            <Bell size={18} />
            <span className="hidden md:inline">Notifications</span>
            {unreadNotifsCount > 0 && (
              <span className="absolute top-1 right-2 w-5 h-5 bg-rose-500 text-white text-[10px] font-black rounded-full flex items-center justify-center animate-pulse">
                {unreadNotifsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => handleProfileNavigation(userProfile.uid)}
            id="tab-btn-profile"
            className={`flex items-center gap-3 px-4 py-3 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 cursor-pointer border ${
              activeTab === 'profile' && viewingProfileUid === userProfile.uid
                ? 'bg-gradient-to-r from-pink-500 to-purple-600 border-pink-500/20 text-white shadow-lg shadow-pink-500/10'
                : 'bg-white/10 md:bg-transparent border-white/10 hover:bg-white/15 text-white/60 hover:text-white'
            }`}
          >
            <UserIcon size={18} />
            <span className="hidden md:inline">My Profile</span>
          </button>
        </section>

        {/* Middle Central View Panel, dynamic pages */}
        <section className="md:col-span-6 flex flex-col gap-5 min-w-0">
          
          {/* A. Feed Tab Page */}
          {activeTab === 'feed' && (
            <div id="feed-tab-pane" className="flex flex-col gap-5">
              <CreatePost onPostCreated={() => {}} />

              {feedLoading ? (
                <div className="flex justify-center items-center py-20 bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl shadow-2xl">
                  <span className="w-8 h-8 border-3 border-pink-500 border-t-transparent rounded-full animate-spin"></span>
                </div>
              ) : filteredPosts.length === 0 ? (
                <div id="empty-feed" className="bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-10 text-center text-white/40 shadow-lg mb-4">
                  <Flame size={36} className="mx-auto text-pink-400 mb-2 stroke-1 animate-pulse" />
                  <p className="font-bold text-white text-sm">Workspace feed is quiet</p>
                  <p className="text-xs text-white/45 mt-1 max-w-xs mx-auto leading-normal">
                    Check out the first post and share what's on your mind using creative presets.
                  </p>
                </div>
              ) : (
                <div id="global-posts-feed-list" className="flex flex-col gap-5">
                   {filteredPosts.map(({ id, post }) => (
                    <PostCard
                      key={id}
                      post={post}
                      docId={id}
                      onTagClick={handleTagNavigation}
                      onProfileClick={handleProfileNavigation}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* B. Explore Tab Page */}
          {activeTab === 'explore' && (
            <div id="explore-tab-pane" className="flex flex-col gap-5">
              {/* Search Bar Input */}
              <div className="bg-white/10 backdrop-blur-md border border-white/20 p-4 rounded-2xl shadow-2xl flex items-center gap-3">
                <Search size={18} className="text-white/40 shrink-0" />
                <input
                  type="text"
                  placeholder="Query posts by content keywords, author names, or tags..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSelectedTagQuery(null);
                  }}
                  className="flex-1 text-sm text-white placeholder-white/25 outline-none bg-transparent"
                />
                {(searchQuery || selectedTagQuery) && (
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedTagQuery(null);
                    }}
                    className="text-xs font-semibold text-white/40 hover:text-white shrink-0 cursor-pointer"
                  >
                    Clear Filter
                  </button>
                )}
              </div>

              {/* Feed matching filters */}
              {feedLoading ? (
                <div className="flex justify-center items-center py-20 bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl shadow-2xl">
                  <span className="w-8 h-8 border-3 border-pink-500 border-t-transparent rounded-full animate-spin"></span>
                </div>
              ) : filteredPosts.length === 0 ? (
                <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-8 text-center text-white/40 shadow-2xl">
                  <span className="text-3xl block mb-2 font-black">😕</span>
                  <p className="text-xs sm:text-sm font-semibold text-white/80">No matching contributions found</p>
                  <p className="text-[11px] text-white/40 mt-1">Adjust search keywords of tags to view posts</p>
                </div>
              ) : (
                <div className="flex flex-col gap-5">
                  {filteredPosts.map(({ id, post }) => (
                    <PostCard
                      key={id}
                      post={post}
                      docId={id}
                      onTagClick={handleTagNavigation}
                      onProfileClick={handleProfileNavigation}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* C. Notifications Tab Page */}
          {activeTab === 'notifications' && (
            <NotificationsList
              onPostClick={handleNotificationPostClick}
              onProfileClick={handleProfileNavigation}
            />
          )}

          {/* D. Public or Personal Profile Tab Page */}
          {activeTab === 'profile' && viewingProfileUid && (
            <ProfileView
              userId={viewingProfileUid}
              onTagClick={handleTagNavigation}
              onProfileClick={handleProfileNavigation}
            />
          )}

        </section>

        {/* Right Sidebar Widget pane */}
        <section className="col-span-1 md:col-span-3 hidden md:flex flex-col gap-6">
          <TrendingTags
            onTagClick={handleTagNavigation}
            onProfileClick={handleProfileNavigation}
          />
        </section>

      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainAppContent />
    </AuthProvider>
  );
}
