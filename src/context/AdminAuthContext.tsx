import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onIdTokenChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase';

export const ALLOWED_ADMIN_EMAIL = 'alifahra467@gmail.com';

interface AdminAuthContextValue {
  adminToken: string | null;
  adminEmail: string | null;
  adminName: string | null;
  adminPhotoUrl: string | null;
  isAuthenticated: boolean;
  authStatusLoading: boolean;
  signingIn: boolean;
  authError: string | null;
  getFreshAdminToken: (forceRefresh?: boolean) => Promise<string | null>;
  loginWithGoogle: () => Promise<boolean>;
  logoutAdmin: () => Promise<void>;
  clearAuthError: () => void;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

async function verifyAdminGoogleTokenOnServer(
  idToken: string
): Promise<{ authorized: boolean; email?: string; error?: string }> {
  try {
    const res = await fetch('/api/admin/verify-google', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({}),
    });
    const data = (await res.json()) as {
      authorized?: boolean;
      email?: string;
      error?: string;
    };
    return {
      authorized: Boolean(res.ok && data.authorized),
      email: data.email,
      error: data.error,
    };
  } catch {
    return {
      authorized: false,
      error: 'Tidak dapat terhubung ke server verifikasi Admin.',
    };
  }
}

export const AdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Token ID Google Firebase disimpan hanya di memori React (diperbarui otomatis oleh onIdTokenChanged)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [adminName, setAdminName] = useState<string | null>(null);
  const [adminPhotoUrl, setAdminPhotoUrl] = useState<string | null>(null);
  const [authStatusLoading, setAuthStatusLoading] = useState<boolean>(true);
  const [signingIn, setSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearSessionState = useCallback(() => {
    setAdminToken(null);
    setAdminEmail(null);
    setAdminName(null);
    setAdminPhotoUrl(null);
  }, []);

  const authorizeFirebaseUser = useCallback(
    async (fbUser: User): Promise<boolean> => {
      const email = fbUser.email?.trim().toLowerCase() ?? '';
      if (!email || !fbUser.emailVerified || email !== ALLOWED_ADMIN_EMAIL) {
        clearSessionState();
        const attemptedLabel = fbUser.email ? ` (${fbUser.email})` : '';
        setAuthError(
          `Akses ditolak${attemptedLabel}. Hanya akun Google ${ALLOWED_ADMIN_EMAIL} yang boleh masuk ke Panel Admin.`
        );
        if (auth) {
          try {
            await signOut(auth);
          } catch {
            // Abaikan kegagalan signOut tambahan
          }
        }
        return false;
      }

      const idToken = await fbUser.getIdToken();
      const verification = await verifyAdminGoogleTokenOnServer(idToken);
      if (!verification.authorized) {
        clearSessionState();
        setAuthError(
          verification.error ||
            `Akses ditolak. Hanya akun Google ${ALLOWED_ADMIN_EMAIL} yang boleh masuk.`
        );
        if (auth) {
          try {
            await signOut(auth);
          } catch {
            // Abaikan
          }
        }
        return false;
      }

      setAdminToken(idToken);
      setAdminEmail(fbUser.email ?? ALLOWED_ADMIN_EMAIL);
      setAdminName(fbUser.displayName ?? 'Admin Kelompok 12');
      setAdminPhotoUrl(fbUser.photoURL ?? null);
      setAuthError(null);
      return true;
    },
    [clearSessionState]
  );

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthStatusLoading(false);
      setAuthError('Autentikasi Google Firebase belum dikonfigurasi.');
      return;
    }

    let active = true;
    const unsubscribe = onIdTokenChanged(auth, async (nextUser) => {
      if (!active) return;
      if (!nextUser) {
        clearSessionState();
        setAuthStatusLoading(false);
        return;
      }

      await authorizeFirebaseUser(nextUser);
      if (active) {
        setAuthStatusLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [authorizeFirebaseUser, clearSessionState]);

  const getFreshAdminToken = useCallback(
    async (forceRefresh = false): Promise<string | null> => {
      const currentUser = auth?.currentUser;
      if (currentUser) {
        const email = currentUser.email?.trim().toLowerCase() ?? '';
        if (currentUser.emailVerified && email === ALLOWED_ADMIN_EMAIL) {
          try {
            const freshToken = await currentUser.getIdToken(forceRefresh);
            if (freshToken) {
              setAdminToken(freshToken);
              return freshToken;
            }
          } catch {
            // Fallback ke token memori jika refresh gagal sementara
          }
        }
      }
      return adminToken;
    },
    [adminToken]
  );

  const loginWithGoogle = useCallback(async (): Promise<boolean> => {
    if (!isFirebaseConfigured || !auth) {
      setAuthError('Autentikasi Google Firebase belum siap.');
      return false;
    }
    setAuthError(null);
    setSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return await authorizeFirebaseUser(cred.user);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Jendela login Google ditutup sebelum selesai.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Popup login diblokir browser. Izinkan popup lalu coba masuk dengan Google lagi.');
      } else {
        setAuthError('Gagal masuk dengan akun Google. Silakan coba lagi.');
      }
      return false;
    } finally {
      setSigningIn(false);
    }
  }, [authorizeFirebaseUser]);

  const logoutAdmin = useCallback(async () => {
    clearSessionState();
    setAuthError(null);
    if (auth) {
      try {
        await signOut(auth);
      } catch {
        // Abaikan error signOut jaringan
      }
    }
  }, [clearSessionState]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  return (
    <AdminAuthContext.Provider
      value={{
        adminToken,
        adminEmail,
        adminName,
        adminPhotoUrl,
        isAuthenticated: Boolean(adminToken),
        authStatusLoading,
        signingIn,
        authError,
        getFreshAdminToken,
        loginWithGoogle,
        logoutAdmin,
        clearAuthError,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
};

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error('useAdminAuth harus digunakan di dalam AdminAuthProvider.');
  }
  return ctx;
}
