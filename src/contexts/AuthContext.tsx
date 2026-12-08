import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import type { UserProfile } from '@/types/domain';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isDemoSession: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  enterDemoMode: () => void;
}

const DEMO_USER: UserProfile = {
  id: 'demo-user-aman',
  email: 'aman.demo@tripsplit.example',
  displayName: 'Aman (Demo Admin)',
  upiId: 'aman.tripsplit@okaxis',
};

const AuthContext = createContext<AuthContextValue | null>(null);

function getDisplayName(metadataName: unknown, email: string | undefined): string {
  if (typeof metadataName === 'string' && metadataName.trim()) {
    return metadataName;
  }
  return email?.split('@')[0] || 'Traveler';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isDemoSession, setIsDemoSession] = useState(false);

  useEffect(() => {
    const savedDemo = localStorage.getItem('tripsplit_demo_auth') === '1';

    if (!isSupabaseConfigured || !supabase) {
      if (savedDemo) {
        setUser(DEMO_USER);
        setIsDemoSession(true);
      }
      setLoading(false);
      return;
    }

    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) throw error;
        const sessionUser = data.session?.user;
        if (sessionUser) {
          setUser({
            id: sessionUser.id,
            email: sessionUser.email ?? '',
            displayName: getDisplayName(
              sessionUser.user_metadata?.display_name,
              sessionUser.email
            ),
          });
          setIsDemoSession(false);
        } else if (savedDemo) {
          setUser(DEMO_USER);
          setIsDemoSession(true);
        }
      })
      .catch((error: unknown) => {
        console.error('Unable to restore the Supabase session:', error);
        setUser(null);
      })
      .finally(() => setLoading(false));

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        localStorage.removeItem('tripsplit_demo_auth');
        setUser({
          id: session.user.id,
          email: session.user.email ?? '',
          displayName: getDisplayName(
            session.user.user_metadata?.display_name,
            session.user.email
          ),
        });
        setIsDemoSession(false);
      } else if (localStorage.getItem('tripsplit_demo_auth') !== '1') {
        setUser(null);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    if (!isSupabaseConfigured || !supabase) {
      localStorage.setItem('tripsplit_demo_auth', '1');
      setUser({
        id: 'demo-user-aman',
        email,
        displayName: email.split('@')[0],
      });
      setIsDemoSession(true);
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signUp = async (email: string, password: string, displayName: string) => {
    if (!isSupabaseConfigured || !supabase) {
      localStorage.setItem('tripsplit_demo_auth', '1');
      setUser({ id: 'demo-user-aman', email, displayName });
      setIsDemoSession(true);
      return;
    }
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName } },
    });
    if (error) throw error;
  };

  const signOut = async () => {
    localStorage.removeItem('tripsplit_demo_auth');
    setIsDemoSession(false);
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
  };

  const resetPassword = async (email: string) => {
    if (!isSupabaseConfigured || !supabase) {
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth`,
    });
    if (error) throw error;
  };

  const enterDemoMode = () => {
    localStorage.setItem('tripsplit_demo_auth', '1');
    setUser(DEMO_USER);
    setIsDemoSession(true);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isDemoSession,
        signIn,
        signUp,
        signOut,
        resetPassword,
        enterDemoMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
