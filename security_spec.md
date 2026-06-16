# Security Specification & Hardened Rules

## Data Invariants
1. **User Identity Isolation**: A user can only create or edit their own profile (`/users/{userId}`).
2. **Profile Integrity**: A user cannot modify their own statistics like `followersCount` or `followingCount` directly from the client; they can only be changed by system processes or derived counters.
3. **Post Ownership**: Posts (`/posts/{postId}`) can only be created by signed-in users where the `authorId` matches their authenticated UID.
4. **Post Immutability**: The `authorId` and `createdAt` of a post cannot be changed. Only the original author can edit the post's text content or delete the post.
5. **Like Authenticity**: A like document under `/posts/{postId}/likes/{userId}` can only be created or deleted by the user where `userId` matches the auth UID.
6. **Comment Rules**: Comments under `/posts/{postId}/comments/{commentId}` can only be written by the authenticated user matching `authorId`. Only the comment author can delete a comment.
7. **Follow Restrictions**: A follow document under `/follows/{followId}` must have `followerId` matching the auth UID. Any user can follow another, but they cannot impersonate others.
8. **Notification Privacy**: Notifications under `/notifications/{notificationId}` can only be read, updated (as read), or deleted by the recipient corresponding to `userId`.

---

## The "Dirty Dozen" Payloads (Verification Plan)
The following exploits will be blocked with `PERMISSION_DENIED`:

1. **Profile Spoofing**: Attempt to write/update user profile `users/victimAlice` while authenticated as `userBob`.
2. **Follower Count Injection**: Bob attempts to directly increment his own follower count: `{ followersCount: 99999 }`.
3. **Post Impersonation**: Bob creates a post with `authorId: "aliceId"`.
4. **Immutability Bypass**: Bob attempts to change `createdAt` or `authorId` of an existing post.
5. **Like Impersonation**: Bob attempts to create a like under `/posts/post1/likes/aliceId` with Bob's token.
6. **Comment Hijacking**: Bob attempts to edit or delete a comment written by Alice.
7. **Phantom Notification Creation**: Bob tries to create notifications directly in Alice's inbox `/notifications/notif_bob` with arbitrary types.
8. **Follow Impersonation**: Bob writes a follow `{ followerId: 'alice', followingId: 'charlie' }`.
9. **Blanket Query Scraping**: Unauthenticated or blanket queries that list all raw follows or all users' private notification inbox without restrictions.
10. **ID Character Poisoning**: Bob attempts to create a document with ID `../../bad-document` or a 10KB string to choke query structures.
11. **Shadow Update Ghost Fields**: Bob sends a post update adding `{ isFeaturedAdminOnly: true }` when he only owns the original content fields.
12. **State Shortcutting**: Bob attempts to mark Bob's notification as read while signed out.

---

## Draft Rules Structure

Let's outline the core helpers for `firestore.rules`:
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }

    function isSignedIn() {
      return request.auth != null;
    }

    function isOwner(userId) {
      return isSignedIn() && request.auth.uid == userId;
    }

    function isValidId(id) {
      return id is string && id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\-]+$');
    }

    function incoming() {
      return request.resource.data;
    }

    function existing() {
      return resource.data;
    }
    
    // Additional helpers will be generated...
  }
}
```
