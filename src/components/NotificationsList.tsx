import React, { useEffect, useState } from 'react';
import { CollectionReference, query, collection, where, orderBy, limit, onSnapshot, writeBatch, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { Heart, MessageSquare, UserPlus, CheckCheck, Trash, BellOff } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Notification } from '../types';
import { useAuth } from '../context/AuthContext';
import { formatTimestamp } from '../utils/helpers';

interface NotificationsListProps {
  onPostClick?: (postId: string) => void;
  onProfileClick?: (userId: string) => void;
}

export const NotificationsList: React.FC<NotificationsListProps> = ({ onPostClick, onProfileClick }) => {
  const { userProfile } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userProfile) return;

    // Load notifications for the current logged-in user
    const notificationsRef = collection(db, 'notifications');
    const q = query(
      notificationsRef,
      where('userId', '==', userProfile.uid),
      limit(50)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched: Notification[] = [];
      snapshot.forEach((docRef) => {
        fetched.push({
          notificationId: docRef.id,
          ...docRef.data()
        } as Notification);
      });
      // Sort client-side to prevent composite index requirements
      fetched.sort((a, b) => {
        const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tB - tA;
      });
      setNotifications(fetched);
      setLoading(false);
    }, (err) => {
      console.error('Error fetching notifications:', err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [userProfile]);

  const handleMarkAsRead = async (notifId: string) => {
    try {
      await updateDoc(doc(db, 'notifications', notifId), {
        isRead: true
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
    }
  };

  const handleMarkAllAsRead = async () => {
    const unread = notifications.filter(n => !n.isRead);
    if (unread.length === 0) return;

    // Let's mark all as read!
    const unreadPromises = unread.map(async (n) => {
      try {
        await updateDoc(doc(db, 'notifications', n.notificationId), {
          isRead: true
        });
      } catch (e) {
        console.error(e);
      }
    });

    await Promise.all(unreadPromises);
  };

  const handleDeleteNotification = async (notifId: string) => {
    try {
      await deleteDoc(doc(db, 'notifications', notifId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `notifications/${notifId}`);
    }
  };

  if (!userProfile) return null;

  return (
    <div id="notifications-box" className="bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-6 shadow-2xl text-white">
      <div className="flex items-center justify-between pb-4 border-b border-white/10">
        <div>
          <h2 className="text-lg font-bold text-white">My Interactions</h2>
          <p className="text-xs text-white/50">Activity and engagement updates</p>
        </div>

        {notifications.filter(n => !n.isRead).length > 0 && (
          <button
            onClick={handleMarkAllAsRead}
            id="mark-all-read-btn"
            className="inline-flex items-center gap-1 text-xs text-pink-300 hover:text-pink-200 font-semibold cursor-pointer"
          >
            <CheckCheck size={14} />
            Mark all read
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center items-center py-10">
          <span className="w-8 h-8 border-3 border-pink-500 border-t-transparent rounded-full animate-spin"></span>
        </div>
      ) : notifications.length === 0 ? (
        <div id="no-notifications" className="flex flex-col items-center justify-center text-center py-12 px-4 text-white/40">
          <BellOff size={40} className="stroke-1 text-white/30 mb-3" />
          <p className="text-sm font-semibold text-white/60">Inbox is empty</p>
          <p className="text-xs text-white/40 max-w-xs mt-1 leading-relaxed">
            When users interact with your posts or follow you, updates will show up here as they happen!
          </p>
        </div>
      ) : (
        <div id="notifications-list" className="flex flex-col mt-4 gap-2.5 mr-[-4px]">
          {notifications.map((notif) => (
            <div
              key={notif.notificationId}
              className={`flex items-start gap-4 p-4 rounded-2xl border transition-all ${
                notif.isRead
                  ? 'bg-white/5 border-white/15'
                  : 'bg-pink-500/10 border-pink-500/25 shadow-lg shadow-pink-500/5'
              }`}
            >
              {/* Initiator Avatar */}
              <img
                src={notif.actorPhoto || 'https://api.dicebear.com/7.x/adventurer/svg?seed=guest'}
                alt={`${notif.actorName}'s photo`}
                onClick={() => onProfileClick?.(notif.actorId)}
                className="w-10 h-10 rounded-full object-cover border border-white/10 cursor-pointer hover:opacity-90"
              />

              {/* Notification Body */}
              <div className="flex-1">
                <p className="text-xs sm:text-sm text-white/90">
                  <span
                    onClick={() => onProfileClick?.(notif.actorId)}
                    className="font-bold text-white cursor-pointer hover:underline"
                  >
                    {notif.actorName}
                  </span>{' '}
                  {notif.type === 'like' && 'liked your post'}
                  {notif.type === 'comment' && 'commented on your post'}
                  {notif.type === 'follow' && 'started following you'}
                </p>

                <p className="text-[10px] sm:text-xs text-white/45 font-semibold mt-1">
                  {formatTimestamp(notif.createdAt)}
                </p>

                {/* View post anchor if relevant */}
                {notif.postId && (
                  <button
                    onClick={() => onPostClick?.(notif.postId!)}
                    className="mt-2 text-xs font-semibold text-pink-300 bg-pink-500/20 hover:bg-pink-500/30 px-3 py-1.5 rounded-xl border border-pink-500/30 transition-colors cursor-pointer"
                  >
                    View Post
                  </button>
                )}
              </div>

              {/* Direct Actions: Read/Delete */}
              <div className="flex flex-col items-center gap-2">
                {!notif.isRead && (
                  <button
                    onClick={() => handleMarkAsRead(notif.notificationId)}
                    className="bg-white/10 hover:bg-white/20 border border-white/10 text-white rounded-lg p-1.5 transition-colors cursor-pointer"
                    title="Mark as Read"
                  >
                    <CheckCheck size={14} />
                  </button>
                )}
                <button
                  onClick={() => handleDeleteNotification(notif.notificationId)}
                  className="text-white/40 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg p-1.5 transition-colors cursor-pointer"
                  title="Delete notification"
                >
                  <Trash size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
