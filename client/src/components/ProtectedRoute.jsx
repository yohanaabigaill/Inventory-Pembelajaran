import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import {
  apiRequest,
  clearAuthSession,
  getAuthItem,
  getAuthToken,
  hasSessionExpiredFlag,
  isTokenValid,
  markSessionExpired,
  parseJwtPayload,
  SESSION_EXPIRED_EVENT,
  updateAuthUser,
} from '../utils/api';

let verifiedSessionToken = null;

const getHomePathByRole = (role) =>
  role === 'santri' ? '/katalog-modul' : '/dashboard';

export function ProtectedRoute({ allowedRoles = [], children }) {
  const location = useLocation();
  const token = getAuthToken();
  const payload = parseJwtPayload(token);
  const tokenValid = isTokenValid(token);
  const role = payload?.role || getAuthItem('user_role');

  const [sessionState, setSessionState] = useState(() =>
    token && tokenValid && verifiedSessionToken === token ? 'valid' : 'checking'
  ); // 'checking' | 'valid' | 'expired'

  useEffect(() => {
    const handleSessionExpired = () => {
      verifiedSessionToken = null;
      setSessionState('expired');
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
  }, []);

  useEffect(() => {
    let isMounted = true;

    if (!token || !tokenValid) {
      verifiedSessionToken = null;
      if (token) {
        markSessionExpired();
        clearAuthSession();
      }
      return () => {
        isMounted = false;
      };
    }

    if (verifiedSessionToken !== token) {
      setSessionState('checking');
    }

    const verifyWithServer = async () => {
      try {
        const data = await apiRequest('/api/auth/me');
        if (!isMounted) return;
        if (data?.user) {
          updateAuthUser(data.user);
        }
        verifiedSessionToken = token;
        setSessionState('valid');
      } catch (err) {
        if (!isMounted) return;
        if (err.status === 401 || err.status === 403 || err.status === 404) {
          verifiedSessionToken = null;
          markSessionExpired();
          clearAuthSession();
          setSessionState('expired');
        } else {
          setSessionState(isTokenValid(getAuthToken()) ? 'valid' : 'expired');
        }
      }
    };

    verifyWithServer();

    const interval = setInterval(() => {
      const currentToken = getAuthToken();
      if (!isTokenValid(currentToken)) {
        verifiedSessionToken = null;
        markSessionExpired();
        clearAuthSession();
        if (isMounted) setSessionState('expired');
      }
    }, 30000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [token, tokenValid, location.pathname]);

  if (!token || !tokenValid || sessionState === 'expired') {
    return (
      <Navigate
        to="/login"
        state={{ sessionExpired: Boolean(token) || sessionState === 'expired' || hasSessionExpiredFlag() }}
        replace
      />
    );
  }

  if (sessionState === 'checking') {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#f8fafc',
          color: '#475569',
          fontSize: '14px',
          fontWeight: '600',
        }}
      >
        Memeriksa sesi login...
      </div>
    );
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(role)) {
    return <Navigate to={getHomePathByRole(role)} replace />;
  }

  return children;
}

export function GuestRoute({ children }) {
  const token = getAuthToken();
  const payload = parseJwtPayload(token);

  if (isTokenValid(token) && payload?.role) {
    return <Navigate to={getHomePathByRole(payload.role)} replace />;
  }

  return children;
}
