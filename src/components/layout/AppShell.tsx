import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Compass,
  LayoutDashboard,
  LogOut,
  Moon,
  Plus,
  Sun,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { Badge, Button } from '@/components/ui/primitives';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, isDemoSession, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-background text-text-primary">
      <header className="sticky top-0 z-40 border-b border-separator bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to={user ? '/dashboard' : '/'} className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-text-primary text-background shadow-card">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-text-primary">
                TripSplit
              </span>
              {isDemoSession && (
                <Badge variant="warning" className="ml-2">
                  Demo Mode
                </Badge>
              )}
            </div>
          </Link>

          <div className="flex items-center gap-2">
            {user && (
              <>
                <Link to="/dashboard" className="hidden sm:inline-flex">
                  <Button variant="ghost" size="sm">
                    <LayoutDashboard className="h-4 w-4" /> Dashboard
                  </Button>
                </Link>
                <Link to="/trips/new">
                  <Button size="sm">
                    <Plus className="h-4 w-4" /> New Trip
                  </Button>
                </Link>
              </>
            )}

            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-separator text-text-secondary hover:bg-surface-secondary"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {user ? (
              <Button variant="ghost" size="sm" onClick={handleSignOut} title="Sign Out">
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Sign Out</span>
              </Button>
            ) : (
              <Link to="/auth">
                <Button size="sm" variant="secondary">
                  Sign In
                </Button>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-6 pb-24 sm:pb-12">
        {children}
      </main>
    </div>
  );
}
