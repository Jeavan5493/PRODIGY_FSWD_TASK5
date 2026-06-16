import React, { useEffect, useState } from 'react';
import { Send, Trash } from 'lucide-react';
import { collection, query, orderBy, onSnapshot, addDoc, doc, updateDoc, deleteDoc, increment } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Comment } from '../types';
import { useAuth } from '../context/AuthContext';
import { formatTimestamp } from '../utils/helpers';

interface CommentsSectionProps {
  postId: string; // The Firestore parent post ID
  onCommentAdded?: () => void;
}

export const CommentsSection: React.FC<CommentsSectionProps> = ({ postId, onCommentAdded }) => {
  const { userProfile, user } = useAuth();
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Subscribe to comments
    const commentsRef = collection(db, 'posts', postId, 'comments');
    const q = query(commentsRef, orderBy('createdAt', 'asc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched: Comment[] = [];
      snapshot.forEach((doc) => {
        fetched.push({
          commentId: doc.id,
          ...doc.data()
        } as Comment);
      });
      setComments(fetched);
      setLoading(false);
    }, (err) => {
      console.error('Error fetching comments in Snapshot:', err);
      // If index is missing or something else, handle gracefully without crashing
      setLoading(false);
    });

    return () => unsubscribe();
  }, [postId]);

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !userProfile) return;

    setSubmitting(true);
    const commentId = `comment_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    const commentPayload = {
      commentId,
      postId,
      authorId: userProfile.uid,
      authorName: userProfile.displayName,
      authorPhoto: userProfile.photoURL,
      content: newComment.trim(),
      createdAt: new Date().toISOString()
    };

    const commentsCollectionPath = `posts/${postId}/comments`;
    const postRef = doc(db, 'posts', postId);

    try {
      // 1. Add comment doc
      await addDoc(collection(db, 'posts', postId, 'comments'), commentPayload);
      
      // 2. Increment comment counter
      await updateDoc(postRef, {
        commentsCount: increment(1)
      });

      // 3. Create notification for post owner if it's someone else
      // Let's fetch post to get original owner if needed, but since our parent component can pass it or we fetch it from firestore,
      // let's fetch the post author
      const postSnap = await getDoc(postRef);
      if (postSnap.exists()) {
        const postData = postSnap.data() as any;
        if (postData.authorId !== userProfile.uid) {
          const notifId = `notif_comment_${commentId}`;
          await setDoc(doc(db, 'notifications', notifId), {
            notificationId: notifId,
            userId: postData.authorId,
            actorId: userProfile.uid,
            actorName: userProfile.displayName,
            actorPhoto: userProfile.photoURL,
            type: 'comment',
            postId,
            commentId,
            isRead: false,
            createdAt: new Date().toISOString()
          });
        }
      }

      setNewComment('');
      if (onCommentAdded) onCommentAdded();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, commentsCollectionPath);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentDocId: string) => {
    if (!window.confirm("Delete your comment?")) return;
    const postRef = doc(db, 'posts', postId);
    const commentRef = doc(db, 'posts', postId, 'comments', commentDocId);

    try {
      await deleteDoc(commentRef);
      await updateDoc(postRef, {
        commentsCount: increment(-1)
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posts/${postId}/comments/${commentDocId}`);
    }
  };

  // Import helper for setting up notification securely on comment creation
  async function getDoc(ref: any) {
    const { getDoc: fbGetDoc } = await import('firebase/firestore');
    return fbGetDoc(ref);
  }
  async function setDoc(ref: any, data: any) {
    const { setDoc: fbSetDoc } = await import('firebase/firestore');
    return fbSetDoc(ref, data);
  }

  return (
    <div id="comments-container" className="flex flex-col gap-3">
      {/* List of comments */}
      {loading ? (
        <div className="flex justify-center p-3">
          <span className="w-5 h-5 border-2 border-pink-500 border-t-transparent rounded-full animate-spin"></span>
        </div>
      ) : comments.length === 0 ? (
        <p className="text-xs text-white/45 font-medium italic py-1">No comments yet. Start the conversation!</p>
      ) : (
        <div id="comments-list" className="flex flex-col gap-2.5 max-h-[250px] overflow-y-auto pr-1">
          {comments.map((comment, idx) => (
            <div key={idx} className="flex gap-2.5 items-start bg-white/5 p-3 rounded-2xl border border-white/10">
              <img
                src={comment.authorPhoto || 'https://api.dicebear.com/7.x/adventurer/svg?seed=guest'}
                alt={`${comment.authorName} comment avatar`}
                className="w-7 h-7 rounded-full object-cover border border-white/10"
              />
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white/90">{comment.authorName}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] text-white/40 font-semibold">{formatTimestamp(comment.createdAt)}</span>
                    {userProfile && comment.authorId === userProfile.uid && (
                      <button
                        onClick={() => handleDeleteComment(comment.commentId)}
                        className="text-white/30 hover:text-rose-400 transition-colors p-0.5 cursor-pointer"
                        title="Delete Comment"
                      >
                        <Trash size={10} />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-white/80 mt-1 leading-relaxed whitespace-pre-wrap">{comment.content}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Input box */}
      {userProfile && (
        <form onSubmit={handlePostComment} className="flex gap-2.5 items-center mt-2.5">
          <img
            src={userProfile.photoURL}
            alt="My Mini Comment Avatar"
            className="w-7 h-7 rounded-full object-cover border border-white/10 hidden sm:block"
          />
          <div className="flex-1 relative flex items-center">
            <input
              type="text"
              placeholder="Write a supportive comment..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              disabled={submitting}
              className="w-full bg-white/5 border border-white/10 rounded-xl pl-3.5 pr-10 py-2 text-xs text-white outline-none focus:bg-white/15 focus:border-pink-500 transition-all placeholder-white/30"
            />
            <button
              type="submit"
              disabled={!newComment.trim() || submitting}
              className="absolute right-1 text-pink-400 hover:text-pink-300 disabled:opacity-30 p-1.5 transition-colors cursor-pointer"
            >
              {submitting ? (
                <span className="w-3.5 h-3.5 border-2 border-pink-500 border-t-transparent rounded-full animate-spin block"></span>
              ) : (
                <Send size={14} />
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
