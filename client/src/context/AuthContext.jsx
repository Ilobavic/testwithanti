import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import { useTheme } from './ThemeContext';

const AuthContext = createContext(null);

const ROLE_WEIGHT = { OWNER: 4, ADMIN: 3, MANAGER: 2, MEMBER: 1 };

export function AuthProvider({ children }) {
  const { setTheme } = useTheme();
  const [user, setUser] = useState(null);
  const [workspaces, setWorkspaces] = useState([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState(() =>
    localStorage.getItem('nexus_workspace_id')
  );
  const [loading, setLoading] = useState(true);

  const selectWorkspace = useCallback((workspaceId) => {
    setActiveWorkspaceId(workspaceId);
    if (workspaceId) {
      localStorage.setItem('nexus_workspace_id', workspaceId);
    } else {
      localStorage.removeItem('nexus_workspace_id');
    }
  }, []);

  const syncSession = useCallback(
    (data) => {
      setUser(data.user);
      if (data.user?.themePreference) {
        setTheme(data.user.themePreference);
      }
      const list = data.workspaces || [];
      setWorkspaces(list);
      const saved = localStorage.getItem('nexus_workspace_id');
      const validSaved = list.find((w) => w.id === saved);
      const nextWsId = validSaved ? validSaved.id : list[0]?.id || null;
      selectWorkspace(nextWsId);
    },
    [selectWorkspace, setTheme]
  );

  const refreshMe = useCallback(async () => {
    const token = localStorage.getItem('nexus_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const data = await api.get('/auth/me');
      syncSession(data);
    } catch {
      localStorage.removeItem('nexus_token');
      localStorage.removeItem('nexus_workspace_id');
      setUser(null);
      setWorkspaces([]);
      setActiveWorkspaceId(null);
    } finally {
      setLoading(false);
    }
  }, [syncSession]);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (credentials) => {
    const data = await api.post('/auth/login', credentials);
    localStorage.setItem('nexus_token', data.token);
    syncSession(data);
    return data;
  };

  const register = async (payload) => {
    const data = await api.post('/auth/register', payload);
    localStorage.setItem('nexus_token', data.token);
    syncSession(data);
    return data;
  };

  const logout = () => {
    localStorage.removeItem('nexus_token');
    localStorage.removeItem('nexus_workspace_id');
    setUser(null);
    setWorkspaces([]);
    setActiveWorkspaceId(null);
  };

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0] || null,
    [workspaces, activeWorkspaceId]
  );

  const hasRole = useCallback(
    (minRole) => {
      const current = ROLE_WEIGHT[activeWorkspace?.role] || 0;
      const required = ROLE_WEIGHT[minRole] || 0;
      return current >= required;
    },
    [activeWorkspace]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        workspaces,
        setWorkspaces,
        activeWorkspace,
        activeWorkspaceId: activeWorkspace?.id || null,
        selectWorkspace,
        loading,
        login,
        register,
        logout,
        refreshMe,
        hasRole,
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
