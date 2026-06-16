import React, { useEffect, useState } from 'react';
import { collection, query, limit, onSnapshot, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { UserProfile, Post } from '../types';
import { useAuth } from '../context/AuthContext';
import { Hash, UserPlus, Flame, Users } from 'lucide-react';

interface TrendingTagsProps {
  onTagClick?: (tag: string) => void;
  onProfileClick?: (userId: string) => void;
}

export const TrendingTags: React.FC<TrendingTagsProps> = ({ onTagClick, onProfileClick }) => {
  const { userProfile } = useAuth();
  const [suggestedUsers, setSuggestedUsers] = useState<UserProfile[]>([]);
  const [trendingTags, setTrendingTags] = useState<{ tag: string; count: number }[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(true);

  // 1. Fetch Suggested Users to follow
  useEffect(() => {
    if (!userProfile) return;

    const usersRef = collection(db, 'users');
    const q = query(usersRef, limit(10)); // Fetch a pool of users

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const users: UserProfile[] = [];
      snapshot.forEach((doc) => {
        const u = doc.data() as UserProfile;
        // Don't suggest the current user itself
        if (u.uid !== userProfile.uid) {
          users.push(u);
        }
      });
      // Pick random 4 users
      const shuffled = [...users].sort(() => 0.5 - Math.random()).slice(0, 4);
      setSuggestedUsers(shuffled);
      setLoadingSuggestions(false);
    }, (err) => {
      console.log('Error listing suggestions snapshot:', err);
      setLoadingSuggestions(false);
    });

    return () => unsubscribe();
  }, [userProfile]);

  // 2. Compute dynamic trending tags from post list
  useEffect(() => {
    const postsRef = collection(db, 'posts');
    const unsubscribe = onSnapshot(postsRef, (snapshot) => {
      const tagCounts: { [key: string]: number } = {};
      
      snapshot.forEach((doc) => {
        const post = doc.data() as Post;
        if (post.tags && Array.isArray(post.tags)) {
          post.tags.forEach((tag) => {
            const clean = tag.toLowerCase().trim();
            tagCounts[clean] = (tagCounts[clean] || 0) + 1;
          });
        }
      });

      // Format & sort
      const sorted = Object.keys(tagCounts)
        .map((tag) => ({ tag, count: tagCounts[tag] }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      // Default tags fallback if Firestore posts is empty or has no hashtags
      if (sorted.length === 0) {
        setTrendingTags([
          { tag: 'tech', count: 12 },
          { tag: 'design', count: 8 },
          { tag: 'nature', count: 6 },
          { tag: 'aesthetic', count: 4 },
          { tag: 'creativity', count: 3 },
        ]);
      } else {
        setTrendingTags(sorted);
      }
    });

    return () => unsubscribe();
  }, []);

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Suggested Users widget */}
      <div id="suggested-users-card" className="bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-6 shadow-2xl text-white">
        <div className="flex items-center gap-2 mb-4">
          <Users size={18} className="text-pink-400" />
          <h3 className="font-bold text-white text-sm sm:text-base">People to Connect</h3>
        </div>

        {loadingSuggestions ? (
          <div className="flex justify-center py-4">
            <span className="w-5 h-5 border-2 border-pink-500 border-t-transparent rounded-full animate-spin"></span>
          </div>
        ) : suggestedUsers.length === 0 ? (
          <p className="text-xs text-white/45 italic">No suggestions available yet</p>
        ) : (
          <div id="suggested-users-list" className="flex flex-col gap-3.5">
            {suggestedUsers.map((user) => (
              <div key={user.uid} className="flex items-center justify-between gap-2.5">
                <div
                  className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0"
                  onClick={() => onProfileClick?.(user.uid)}
                >
                  <img
                    src={user.photoURL || 'https://api.dicebear.com/7.x/adventurer/svg?seed=guest'}
                    alt={`${user.displayName}'s avatar`}
                    className="w-8 h-8 rounded-full object-cover border border-white/10 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate hover:underline">{user.displayName}</p>
                    <p className="text-[10px] text-white/50 truncate">@{user.username}</p>
                  </div>
                </div>

                <button
                  onClick={() => onProfileClick?.(user.uid)}
                  className="bg-gradient-to-r from-pink-500 to-purple-600 text-white text-[10px] font-bold px-3 py-1.5 rounded-xl transition-all shrink-0 cursor-pointer hover:shadow-lg hover:shadow-pink-500/10 border border-pink-500/20"
                >
                  View Link
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. Trending hashtags list */}
      <div id="trending-tags-card" className="bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-6 shadow-2xl text-white">
        <div className="flex items-center gap-2 mb-4">
          <Flame size={18} className="text-pink-400 fill-pink-500/20" />
          <h3 className="font-bold text-white text-sm sm:text-base">Explore Trending topics</h3>
        </div>

        <div id="trending-topics-list" className="flex flex-col gap-3">
          {trendingTags.map((topic) => (
            <button
              key={topic.tag}
              onClick={() => onTagClick?.(topic.tag)}
              className="flex items-center justify-between text-left group cursor-pointer w-full text-xs"
            >
              <div className="flex items-center gap-2 text-white/70 group-hover:text-pink-300 font-semibold transition-colors">
                <span className="p-1.5 bg-white/5 group-hover:bg-pink-500/15 rounded-lg text-white/50 group-hover:text-pink-400 border border-white/5 group-hover:border-pink-500/30 transition-colors">
                  <Hash size={12} />
                </span>
                <span className="truncate">#{topic.tag}</span>
              </div>
              <span className="text-[10px] bg-white/5 group-hover:bg-pink-500/20 text-white/40 group-hover:text-pink-300 border border-white/5 group-hover:border-pink-500/30 px-2 py-0.5 rounded-md font-bold transition-all">
                {topic.count} {topic.count === 1 ? 'post' : 'posts'}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
