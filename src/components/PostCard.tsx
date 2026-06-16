import React, { useEffect, useState } from 'react';
import { Heart, MessageSquare, Tag, Trash2, UserPlus, UserCheck, Share2 } from 'lucide-react';
import { doc, getDoc, setDoc, deleteDoc, updateDoc, collection, onSnapshot, increment } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Post, Comment } from '../types';
import { useAuth } from '../context/AuthContext';
import { formatTimestamp, formatCount } from '../utils/helpers';
import { CommentsSection } from './CommentsSection';

interface PostCardProps {
  post: Post;
  docId: string; // The Firestore document ID for query lookups
  onTagClick?: (tag: string) => void;
  onProfileClick?: (userId: string) => void;
}

export const PostCard: React.FC<PostCardProps> = ({ post, docId, onTagClick, onProfileClick }) => {
  const { userProfile } = useAuth();
  const [liked, setLiked] = useState(false);
  const [following, setFollowing] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [likesCount, setLikesCount] = useState(post.likesCount);
  const [commentsCount, setCommentsCount] = useState(post.commentsCount);

  const followDocId = userProfile ? `${userProfile.uid}_${post.authorId}` : '';

  useEffect(() => {
    if (!userProfile) return;

    // 1. Subscribe to Like state
    const likeRef = doc(db, 'posts', docId, 'likes', userProfile.uid);
    const unsubLike = onSnapshot(likeRef, (snap) => {
      setLiked(snap.exists());
    }, (err) => console.log('Error listing likes snapshot', err));

    // 2. Subscribe to Follow state
    if (post.authorId !== userProfile.uid) {
      const followRef = doc(db, 'follows', followDocId);
      const unsubFollow = onSnapshot(followRef, (snap) => {
        setFollowing(snap.exists());
      }, (err) => console.log('Error listing follows snapshot', err));

      return () => {
        unsubLike();
        unsubFollow();
      };
    }

    return () => {
      unsubLike();
    };
  }, [userProfile, docId, post.authorId]);

  // Keep counts updated in real-time, in case other users like/comment!
  useEffect(() => {
    const postRef = doc(db, 'posts', docId);
    const unsubPost = onSnapshot(postRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setLikesCount(data.likesCount || 0);
        setCommentsCount(data.commentsCount || 0);
      }
    });
    return () => unsubPost();
  }, [docId]);

  const handleLikeToggle = async () => {
    if (!userProfile) return;

    const likeRef = doc(db, 'posts', docId, 'likes', userProfile.uid);
    const postRef = doc(db, 'posts', docId);

    const isLiking = !liked;
    // Set local state instantly for perfect UI response (optimistic updates)
    setLiked(isLiking);
    setLikesCount(prev => isLiking ? prev + 1 : Math.max(0, prev - 1));

    try {
      if (isLiking) {
        // Save like document
        await setDoc(likeRef, {
          userId: userProfile.uid,
          createdAt: new Date().toISOString()
        });
        // Increment likes count on post
        await updateDoc(postRef, {
          likesCount: increment(1)
        });

        // Create notification for post owner if it's someone else
        if (post.authorId !== userProfile.uid) {
          const notifId = `notif_like_${userProfile.uid}_${docId}`;
          await setDoc(doc(db, 'notifications', notifId), {
            notificationId: notifId,
            userId: post.authorId,
            actorId: userProfile.uid,
            actorName: userProfile.displayName,
            actorPhoto: userProfile.photoURL,
            type: 'like',
            postId: docId,
            isRead: false,
            createdAt: new Date().toISOString()
          });
        }
      } else {
        // Delete like document
        await deleteDoc(likeRef);
        // Decrement likes count on post
        await updateDoc(postRef, {
          likesCount: increment(-1)
        });
      }
    } catch (err) {
      // Revert optimistic updates
      setLiked(!isLiking);
      setLikesCount(prev => !isLiking ? prev + 1 : Math.max(0, prev - 1));
      handleFirestoreError(err, OperationType.UPDATE, `posts/${docId}`);
    }
  };

  const handleFollowToggle = async () => {
    if (!userProfile) return;

    const followRef = doc(db, 'follows', followDocId);
    // Profile counts references to increment them synchronously
    const myProfileRef = doc(db, 'users', userProfile.uid);
    const targetProfileRef = doc(db, 'users', post.authorId);

    const isFollowing = !following;
    setFollowing(isFollowing);

    try {
      if (isFollowing) {
        // Create follow document
        await setDoc(followRef, {
          followerId: userProfile.uid,
          followingId: post.authorId,
          createdAt: new Date().toISOString()
        });

        // Update counts
        await updateDoc(myProfileRef, {
          followingCount: increment(1)
        });
        await updateDoc(targetProfileRef, {
          followersCount: increment(1)
        });

        // Create notification for target user
        const notifId = `notif_follow_${userProfile.uid}_${post.authorId}`;
        await setDoc(doc(db, 'notifications', notifId), {
          notificationId: notifId,
          userId: post.authorId,
          actorId: userProfile.uid,
          actorName: userProfile.displayName,
          actorPhoto: userProfile.photoURL,
          type: 'follow',
          isRead: false,
          createdAt: new Date().toISOString()
        });
      } else {
        // Delete follow document
        await deleteDoc(followRef);

        // Update counts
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

  const handleDeletePost = async () => {
    if (!window.confirm("Are you sure you want to delete this post? This action is permanent!")) return;
    try {
      await deleteDoc(doc(db, 'posts', docId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posts/${docId}`);
    }
  };

  return (
    <div id={`post-card-${post.postId}`} className="bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-6 shadow-2xl transition-all text-white">
      {/* Post Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 cursor-pointer" onClick={() => onProfileClick?.(post.authorId)}>
          <img
            src={post.authorPhoto || 'https://api.dicebear.com/7.x/adventurer/svg?seed=guest'}
            alt={`${post.authorName}'s avatar`}
            className="w-10 h-10 rounded-full object-cover border border-white/10"
          />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-white text-sm sm:text-base hover:underline">
                {post.authorName}
              </span>
              <span className="text-xs text-white/50">@{post.authorUsername}</span>
            </div>
            <p className="text-[11px] text-white/40 font-medium">{formatTimestamp(post.createdAt)}</p>
          </div>
        </div>

        {/* User Interaction Trigger Actions: Follow, Edit, Delete */}
        <div className="flex items-center gap-1.5">
          {userProfile && post.authorId !== userProfile.uid && (
            <button
              onClick={handleFollowToggle}
              id={`follow-toggle-btn-${post.authorId}`}
              className={`inline-flex items-center gap-1 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                following
                  ? 'bg-white/10 hover:bg-white/20 text-white/90 border border-white/10'
                  : 'bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white shadow-lg shadow-pink-500/10'
              }`}
            >
              {following ? (
                <>
                  <UserCheck size={12} />
                  Following
                </>
              ) : (
                <>
                  <UserPlus size={12} />
                  Follow
                </>
              )}
            </button>
          )}

          {userProfile && post.authorId === userProfile.uid && (
            <button
              onClick={handleDeletePost}
              id={`delete-post-btn-${post.postId}`}
              className="text-white/40 hover:text-rose-400 hover:bg-rose-500/10 p-2 rounded-xl transition-colors cursor-pointer"
              title="Delete Post"
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Post Content */}
      <div className="mt-4">
        <p className="text-white/95 text-sm leading-relaxed whitespace-pre-wrap">{post.content}</p>

        {/* Display tags inside the post */}
        {post.tags && post.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {post.tags.map((tag) => (
              <button
                key={tag}
                onClick={() => onTagClick?.(tag)}
                className="text-xs font-semibold text-pink-300 hover:bg-pink-500/30 bg-pink-500/20 px-2.5 py-1 rounded-xl transition-colors border border-pink-500/30 cursor-pointer"
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Media Attachments */}
      {post.mediaUrl && (
        <div className="mt-4 rounded-2xl overflow-hidden border border-white/20 aspect-video bg-black/40 flex items-center justify-center">
          {post.mediaType === 'image' && (
            <img
              src={post.mediaUrl}
              alt="Shared Media Content"
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          )}
          {post.mediaType === 'video' && (
            <video src={post.mediaUrl} controls className="w-full h-full object-contain" />
          )}
        </div>
      )}

      {/* Post Actions Control Bar */}
      <div className="flex items-center gap-6 mt-4 pt-4 border-t border-white/10 text-white/50 text-xs sm:text-sm">
        {/* Like Button */}
        <button
          onClick={handleLikeToggle}
          id={`like-btn-${post.postId}`}
          className={`flex items-center gap-1.5 transition-colors cursor-pointer ${
            liked ? 'text-pink-500 font-semibold' : 'hover:text-pink-400'
          }`}
        >
          <Heart size={18} fill={liked ? 'currentColor' : 'none'} className={liked ? 'animate-bounce' : ''} />
          <span>{formatCount(likesCount)}</span>
        </button>

        {/* Comment Button */}
        <button
          onClick={() => setShowComments(!showComments)}
          className={`flex items-center gap-1.5 hover:text-pink-300 transition-colors cursor-pointer ${
            showComments ? 'text-pink-300 font-semibold' : ''
          }`}
        >
          <MessageSquare size={18} />
          <span>{formatCount(commentsCount)}</span>
        </button>

        {/* Share Button (simulate copy link) */}
        <button
          onClick={() => {
            navigator.clipboard.writeText(`${window.location.origin}/posts/${post.postId}`);
            alert("Post link copied to clipboard!");
          }}
          className="flex items-center gap-1.5 hover:text-pink-300 transition-colors ml-auto cursor-pointer"
        >
          <Share2 size={16} />
          <span className="hidden sm:inline">Share</span>
        </button>
      </div>

      {/* Expanded Comments Panel */}
      {showComments && (
        <div className="mt-4 pt-4 border-t border-dashed border-white/10">
          <CommentsSection
            postId={docId}
            onCommentAdded={() => {
              // Comments count is updated globally via onSnapshot, so we don't have to increment locally
            }}
          />
        </div>
      )}
    </div>
  );
};
