'use client';

import { createContext, useContext, useEffect } from 'react';
import { leave } from './leave';

/** Who is signed in, decided by the server when the page loaded. For what to show; the API decides what is allowed. */
export interface ViewerInfo {
  id: string;
  name: string;
  email: string;
  college: string;
  isOffice: boolean;
  /** False for staff who did not graduate from here. */
  isAlum: boolean;
  /** Runs events: the alumni office, and people who lead a chapter. */
  canOrganise: boolean;
  /** Looks after the college’s plan with us. */
  isAdmin: boolean;
  /** The college is raising money for something right now. */
  hasAppeals: boolean;
  gradYear: number | null;
}

const ViewerContext = createContext<ViewerInfo | null>(null);

export function ViewerProvider({ viewer, children }: { viewer: ViewerInfo; children: React.ReactNode }) {
  useEffect(() => {
    // Signed out everywhere, or a new password: the next request says so, and the page should not pretend otherwise.
    const onUnauthorized = () => void leave('/login?error=session_ended');
    window.addEventListener('api:unauthorized', onUnauthorized);
    return () => window.removeEventListener('api:unauthorized', onUnauthorized);
  }, []);
  return <ViewerContext.Provider value={viewer}>{children}</ViewerContext.Provider>;
}

export function useViewer(): ViewerInfo {
  const viewer = useContext(ViewerContext);
  if (!viewer) throw new Error('useViewer needs a ViewerProvider above it.');
  return viewer;
}
