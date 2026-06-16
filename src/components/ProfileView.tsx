import React, { useEffect, useState } from 'react';
import { doc, getDoc, updateDoc, collection, query, where, orderBy, onSnapshot, increment, setDoc, deleteDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { UserProfile, Post } from '../types';
import { useAuth } from '../context/AuthContext';
import { Edit2, Save, X, Eye, FileText, Settings, Grid, Calendar, UserPlus, UserCheck } from 'lucide-react';
import { PostCard } from './PostCard';

interface ProfileViewProps {
  userId: string; // The user ID of the profile to view
  onTagClick?: (tag: string) => void;
  onProfileClick?: (userId: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ userId, onTagClick, onProfileClick }) => {
  const { userProfile: currentUserProfile } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [posts, setPosts] = useState<{ id: string; post: Post }[]>([]);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  // Profile forms fields state
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [photoURL, setPhotoURL] = useState('');

  // Follow State
  const [following, setFollowing] = useState(false);

  const isOwnProfile = currentUserProfile?.uid === userId;
  const followDocId = currentUserProfile ? `${currentUserProfile.uid}_${userId}` : '';

  // 1. Fetch Profile Info
  useEffect(() => {
    const docRef = doc(db, 'users', userId);
    
    const unsubscribeProfile = onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as UserProfile;
        setProfile(data);
        setDisplayName(data.displayName || '');
        setBio(data.bio || '');
        setPhotoURL(data.photoURL || '');
      } else {
        setProfile(null);
      }
      setLoading(false);
    }, (err) => {
      console.log('Error listing user snap', err);
      setLoading(false);
    });

    // Subscribe to Follow State
    let unsubscribeFollow = () => {};
    if (currentUserProfile && !isOwnProfile) {
      const followRef = doc(db, 'follows', followDocId);
      unsubscribeFollow = onSnapshot(followRef, (snap) => {
        setFollowing(snap.exists());
      }, (err) => console.log('Error follows snap', err));
    }

    return () => {
      unsubscribeProfile();
      unsubscribeFollow();
    };
  }, [userId, currentUserProfile, isOwnProfile]);

  // 2. Fetch User's Posts
  useEffect(() => {
    const postsRef = collection(db, 'posts');
    const q = query(
      postsRef,
      where('authorId', '==', userId)
    );

    const unsubscribePosts = onSnapshot(q, (snapshot) => {
      const list: { id: string; post: Post }[] = [];
      snapshot.forEach((snapDoc) => {
        list.push({
          id: snapDoc.id,
          post: snapDoc.data() as Post
        });
      });
      // Sort client-side to prevent composite index requirements
      list.sort((a, b) => {
        const tA = a.post.createdAt ? new Date(a.post.createdAt).getTime() : 0;
        const tB = b.post.createdAt ? new Date(b.post.createdAt).getTime() : 0;
        return tB - tA;
      });
      setPosts(list);
    }, (err) => {
      console.error('Error fetching profile matching posts:', err);
    });

    return () => unsubscribePosts();
  }, [userId]);

  const handleFollowToggle = async () => {
    if (!currentUserProfile || !profile) return;

    const followRef = doc(db, 'follows', followDocId);
    const myProfileRef = doc(db, 'users', currentUserProfile.uid);
    const targetProfileRef = doc(db, 'users', userId);

    const isFollowing = !following;
    setFollowing(isFollowing);

    try {
      if (isFollowing) {
        await setDoc(followRef, {
          followerId: currentUserProfile.uid,
          followingId: userId,
          createdAt: new Date().toISOString()
        });

        await updateDoc(myProfileRef, {
          followingCount: increment(1)
        });
        await updateDoc(targetProfileRef, {
          followersCount: increment(1)
        });

        // Trigger notification
        const notifId = `notif_follow_${currentUserProfile.uid}_${userId}`;
        await setDoc(doc(db, 'notifications', notifId), {
          notificationId: notifId,
          userId: userId,
          actorId: currentUserProfile.uid,
          actorName: currentUserProfile.displayName,
          actorPhoto: currentUserProfile.photoURL,
          type: 'follow',
          isRead: false,
          createdAt: new Date().toISOString()
        });
      } else {
        await deleteDoc(followRef);

        await updateDoc(myProfileRef, {
          followingCount: increment(-1)
        });
        await updateDoc(targetProfileRef, {
          followersCount: increment(-1)
        });
      }
    } catch (err) {
      setFollowing(!isFollowing);
      handleFirestoreError(err, OperationType.UPDATE, `follows/${followDocId}`);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserProfile) return;

    setSaving(true);
    const updatedPayload = {
      displayName: displayName.trim() || currentUserProfile.displayName || 'Anonymous User',
      photoURL: photoURL.trim(),
      bio: bio.trim(),
    };

    const path = `users/${currentUserProfile.uid}`;
    try {
      await updateDoc(doc(db, 'users', currentUserProfile.uid), updatedPayload);
      setIsEditing(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    } finally {
      setSaving(false);
    }
  };

  const chooseAvatarPreset = (avatarUrl: string) => {
    setPhotoURL(avatarUrl);
  };

  const avatarSeeds = ['bluey', 'lucky', 'dusty', 'rocky', 'pixel', 'coco'];
  const avatarPresets = avatarSeeds.map(
    seed => `https://api.dicebear.com/7.x/adventurer/svg?seed=${seed}`
  );

  if (loading) {
    return (
      <div className="flex justify-center items-center py-20 bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-6 shadow-2xl">
        <span className="w-8 h-8 border-3 border-pink-500 border-t-transparent rounded-full animate-spin"></span>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="text-center py-16 bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-6 shadow-2xl text-white/40">
        <p className="text-sm text-white/40 italic">User profile not found or connection issue.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Profile Header Block */}
      <div id="profile-view-header" className="bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-5 sm:p-6 shadow-2xl relative overflow-hidden text-white transition-all">
        {/* Banner Cover Preset Design */}
        <div className="absolute top-0 left-0 right-0 h-28 bg-gradient-to-r from-pink-500 to-purple-600" />

        <div className="relative pt-12 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-end text-center sm:text-left">
            <img
              src={profile.photoURL || 'https://api.dicebear.com/7.x/adventurer/svg?seed=guest'}
              alt={`${profile.displayName}'s Profile CoverAvatar`}
              className="w-24 h-24 rounded-full border-4 border-white/25 object-cover shadow-lg bg-black/40"
            />
            <div className="pb-1">
              <h2 className="text-lg sm:text-xl font-bold text-white">{profile.displayName}</h2>
              <p className="text-xs text-white/50 font-medium">@{profile.username}</p>
            </div>
          </div>

          <div className="flex justify-center shrink-0 pb-1">
            {isOwnProfile ? (
              <button
                onClick={() => setIsEditing(!isEditing)}
                id="edit-profile-toggle"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-white/10 border border-white/15 hover:bg-white/20 text-white text-xs font-semibold rounded-xl transition-all cursor-pointer"
              >
                {isEditing ? (
                  <>
                    <X size={14} />
                    Cancel
                  </>
                ) : (
                  <>
                    <Edit2 size={14} />
                    Edit Profile
                  </>
                )}
              </button>
            ) : (
              <button
                onClick={handleFollowToggle}
                id="profile-follow-btn"
                className={`inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                  following
                    ? 'bg-white/10 hover:bg-white/20 text-white border border-white/10'
                    : 'bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white shadow-lg shadow-pink-500/15'
                }`}
              >
                {following ? (
                  <>
                    <UserCheck size={14} />
                    Following Connection
                  </>
                ) : (
                  <>
                    <UserPlus size={14} />
                    Follow User
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Edit Bio Form */}
        {isEditing ? (
          <form onSubmit={handleUpdateProfile} className="mt-6 border-t border-white/10 pt-5 flex flex-col gap-4">
            <div>
              <label className="text-xs font-bold text-white/40 block mb-1.5">DisplayName</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                maxLength={80}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:bg-white/10 focus:border-pink-500 transition-all font-medium placeholder-white/20"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-white/40 block mb-1.5">Short Bio</label>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={300}
                placeholder="Tell us about yourself..."
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:bg-white/10 focus:border-pink-500 transition-all resize-none h-20 placeholder-white/20"
              />
            </div>

            {/* Custom direct Avatar Photo URL */}
            <div>
              <label className="text-xs font-bold text-white/40 block mb-1.5">Avatar Artwork URL</label>
              <input
                type="text"
                value={photoURL}
                onChange={(e) => setPhotoURL(e.target.value)}
                placeholder="Paste customized profile image direct URL..."
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:bg-white/10 focus:border-pink-500 transition-all text-xs placeholder-white/20"
              />
            </div>

            {/* Presets choice */}
            <div>
              <label className="text-xs font-bold text-white/40 block mb-1.5 select-none uppercase tracking-wider">CHOOSE CREATIVE AVATAR PRESET Seed</label>
              <div id="avatar-presets-grid" className="flex flex-wrap gap-2.5">
                {avatarPresets.map((presetUrl) => (
                  <button
                    key={presetUrl}
                    type="button"
                    onClick={() => chooseAvatarPreset(presetUrl)}
                    className={`rounded-full overflow-hidden border-2 w-10 h-10 transition-all ${
                      photoURL === presetUrl ? 'border-pink-500 scale-110 shadow-lg' : 'border-white/15 hover:border-pink-500/50'
                    }`}
                  >
                    <img src={presetUrl} className="w-full h-full object-cover animate-pulse" alt="Avatar Preset" />
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              id="save-profile-btn"
              className="mt-2 inline-flex items-center justify-center gap-1.5 px-5 py-2.5 bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white text-xs font-semibold rounded-full transition-all disabled:opacity-50 cursor-pointer shadow-lg shadow-pink-500/10 border border-pink-500/20"
            >
              <Save size={14} />
              {saving ? 'Saving...' : 'Save Profile Details'}
            </button>
          </form>
        ) : (
          <div className="mt-5 pt-4 border-t border-white/10 flex flex-col gap-4">
            {/* Bio */}
            {profile.bio ? (
              <p className="text-white/90 text-sm leading-relaxed whitespace-pre-wrap">{profile.bio}</p>
            ) : (
              <p className="text-sm text-white/40 italic">No bio shared yet.</p>
            )}

            {/* Stats Block */}
            <div id="profile-stats-indicator" className="flex items-center gap-6 text-xs text-white/50 mt-1">
              <div>
                <span className="font-extrabold text-white text-sm">{profile.followersCount || 0}</span>{' '}
                Followers
              </div>
              <div>
                <span className="font-extrabold text-white text-sm">{profile.followingCount || 0}</span>{' '}
                Following
              </div>
            </div>
          </div>
        )}
      </div>

      {/* User's Activity feed */}
      <div id="users-activity-postlist" className="flex flex-col gap-4">
        <div className="flex items-center justify-between pb-2 border-b border-white/10">
          <div className="flex items-center gap-1.5 text-white/60 text-xs sm:text-sm font-semibold">
            <Grid size={16} />
            <span>Contributions ({posts.length})</span>
          </div>
        </div>

        {posts.length === 0 ? (
          <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-8 text-center text-white/40 shadow-2xl">
            <FileText size={32} className="mx-auto text-white/30 stroke-1 mb-2" />
            <p className="text-xs sm:text-sm font-medium text-white/50">No posts shared yet</p>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {posts.map(({ id, post }) => (
              <PostCard
                key={id}
                post={post}
                docId={id}
                onTagClick={onTagClick}
                onProfileClick={onProfileClick}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
