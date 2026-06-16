import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as fbSignOut, User } from 'firebase/auth';
import { doc, getDoc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { UserProfile } from '../types';

interface AuthContextType {
  user: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  registerProfile: (username: string, displayName: string, bio: string, photoURL: string) => Promise<void>;
  isNewUser: boolean;
  completeOnboarding: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isNewUser, setIsNewUser] = useState(false);

  useEffect(() => {
    // 1. Listen to Auth State
    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      
      if (currentUser) {
        // Test Firestore connection immediately on startup as per the skill mandate (validate connection to Firestore)
        try {
          const testRef = doc(db, 'users', currentUser.uid);
          const snap = await getDoc(testRef);
          
          if (snap.exists()) {
            setIsNewUser(false);
            setUserProfile(snap.data() as UserProfile);
            
            // Set up real-time listener for current user profile changes
            const unsubProfile = onSnapshot(testRef, (docSnap) => {
              if (docSnap.exists()) {
                setUserProfile(docSnap.data() as UserProfile);
              }
            }, (err) => {
              console.error('Profile snapshot error', err);
            });
            
            setLoading(false);
            return () => unsubProfile();
          } else {
            // Document doesn't exist, user needs to complete onboarding
            setIsNewUser(true);
            setLoading(false);
          }
        } catch (error) {
          console.error("Firestore connectivity validation error on load:", error);
          // If Firestore is empty or permissions block registration, handle gracefully
          setIsNewUser(true);
          setLoading(false);
        }
      } else {
        setUserProfile(null);
        setIsNewUser(false);
        setLoading(false);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  const signInWithGoogle = async () => {
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error('Core popup login failure', err);
      setLoading(false);
    }
  };

  const signOutUser = async () => {
    setLoading(true);
    try {
      await fbSignOut(auth);
    } catch (err) {
      console.error('Signout failed', err);
    } finally {
      setLoading(false);
    }
  };

  const registerProfile = async (username: string, displayName: string, bio: string, photoURL: string) => {
    if (!user) return;
    const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (!cleanUsername) throw new Error('Username must contain alphanumeric characters or underscores');
    
    const profileData: UserProfile = {
      uid: user.uid,
      displayName: displayName.trim() || user.displayName || 'Anonymous User',
      username: cleanUsername,
      photoURL: photoURL || user.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${cleanUsername}`,
      bio: bio.trim(),
      followersCount: 0,
      followingCount: 0,
      createdAt: serverTimestamp(),
    };

    const path = `users/${user.uid}`;
    try {
      await setDoc(doc(db, 'users', user.uid), profileData);
      setUserProfile(profileData);
      setIsNewUser(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const completeOnboarding = () => {
    setIsNewUser(false);
  };

  return (
    <AuthContext.Provider value={{
      user,
      userProfile,
      loading,
      signInWithGoogle,
      signOutUser,
      registerProfile,
      isNewUser,
      completeOnboarding
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
