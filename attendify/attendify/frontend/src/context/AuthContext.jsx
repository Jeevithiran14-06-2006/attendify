import { createContext, useContext, useEffect, useState } from 'react';
import api, { tokenStore } from '../services/api';
import {
  firebaseRegisterEmail,
  firebaseResetPassword,
  firebaseSignInEmail,
  firebaseSignInGoogle,
  firebaseSignOut,
  isFirebaseConfigured,
} from '../services/firebase';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(tokenStore.get()));
  const [backendFirebase, setBackendFirebase] = useState(false);

  const firebaseEnabled = isFirebaseConfigured() && backendFirebase;

  useEffect(() => {
    api.get('/auth/config')
      .then(({ data }) => setBackendFirebase(Boolean(data.firebaseEnabled)))
      .catch(() => setBackendFirebase(false));

    const onLogout = () => setUser(null);
    window.addEventListener('attendify:logout', onLogout);
    if (tokenStore.get()) {
      api.get('/auth/me')
        .then(({ data }) => setUser(data.user))
        .catch(() => setUser(null))
        .finally(() => setLoading(false));
    }
    return () => window.removeEventListener('attendify:logout', onLogout);
  }, []);

  const exchangeFirebaseToken = async (idToken) => {
    const { data } = await api.post('/auth/firebase', { idToken });
    tokenStore.set(data.token);
    setUser(data.user);
  };

  const login = async ({ email, password }) => {
    if (firebaseEnabled) {
      const idToken = await firebaseSignInEmail(email, password);
      await exchangeFirebaseToken(idToken);
      return;
    }
    const { data } = await api.post('/auth/login', { email, password });
    tokenStore.set(data.token);
    setUser(data.user);
  };

  const register = async ({ name, email, password }) => {
    const idToken = await firebaseRegisterEmail(name, email, password);
    await exchangeFirebaseToken(idToken);
  };

  const loginWithGoogle = async () => {
    const idToken = await firebaseSignInGoogle();
    await exchangeFirebaseToken(idToken);
  };

  const resetPassword = async (email) => firebaseResetPassword(email);

  const logout = () => {
    tokenStore.clear();
    firebaseSignOut().catch(() => {});
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{
      user,
      setUser,
      loading,
      firebaseEnabled,
      clientFirebaseConfigured: isFirebaseConfigured(),
      login,
      register,
      loginWithGoogle,
      resetPassword,
      logout,
    }}
    >
      {children}
    </AuthContext.Provider>
  );
}
