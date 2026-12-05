import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { apiRequest, clearAuthSession, isTokenValid, parseJwtPayload } from '../utils/api';

const getHomePathByRole = (role) =>
  role === 'peserta' ? '/katalog-modul' : '/dashboard';

export function ProtectedRoute({ allowedRoles = [], children }) {
  const location = useLocation();
  const [sessionState, setSessionState] = useState('checking'); // 'checking' | 'valid' | 'expired'

  const token = localStorage.getItem('auth_token');
  const payload = parseJwtPayload(token);
  const tokenValid = isTokenValid(token);
  const role = payload?.role || localStorage.getItem('user_role');

  useEffect(() => {
    let isMounted = true;

    if (!token || !tokenValid) {
      if (token) {
        clearAuthSession();
      }
      return () => {
        isMounted = false;
      };
    }

    const verifyWithServer = async () => {
      try {
        const data = await apiRequest('/api/auth/me');
        if (!isMounted) return;
        if (data?.user) {
          localStorage.setItem('user_role', data.user.role);
          localStorage.setItem('user_email', data.user.email);
          localStorage.setItem('user_name', data.user.nama || '');
          localStorage.setItem('user_id', String(data.user.id));
        }
        setSessionState('valid');
      } catch (err) {
        if (!isMounted) return;
        if (err.status === 401 || err.status === 403 || err.status === 404) {
          clearAuthSession();
          setSessionState('expired');
        } else {
          setSessionState(isTokenValid(localStorage.getItem('auth_token')) ? 'valid' : 'expired');
        }
      }
    };

    verifyWithServer();

    const interval = setInterval(() => {
      const currentToken = localStorage.getItem('auth_token');
      if (!isTokenValid(currentToken)) {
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
    return <Navigate to="/login" state={{ sessionExpired: Boolean(token) }} replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(role)) {
    return <Navigate to={getHomePathByRole(role)} replace />;
  }

  return children;
}

export function GuestRoute({ children }) {
  const token = localStorage.getItem('auth_token');
  const payload = parseJwtPayload(token);

  if (isTokenValid(token) && payload?.role) {
    return <Navigate to={getHomePathByRole(payload.role)} replace />;
  }

  return children;
}
