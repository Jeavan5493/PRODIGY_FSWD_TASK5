export interface UserProfile {
  uid: string;
  displayName: string;
  username: string;
  photoURL: string;
  bio: string;
  followersCount: number;
  followingCount: number;
  createdAt: any; // ServerTimestamp or Date
}

export interface Post {
  postId: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorPhoto: string;
  content: string;
  mediaUrl: string;
  mediaType: 'image' | 'video' | 'none';
  tags: string[];
  likesCount: number;
  commentsCount: number;
  createdAt: any; // ServerTimestamp or Date
}

export interface Comment {
  commentId: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  content: string;
  createdAt: any;
}

export interface Like {
  userId: string;
  createdAt: any;
}

export interface Follow {
  followerId: string;
  followingId: string;
  createdAt: any;
}

export interface Notification {
  notificationId: string;
  userId: string; // The recipient of notification
  actorId: string; // The initiator
  actorName: string;
  actorPhoto: string;
  type: 'like' | 'comment' | 'follow';
  postId?: string;
  commentId?: string;
  isRead: boolean;
  createdAt: any;
}
