import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface WorkspaceState {
  activeOrganizationId: string | null;
  activeWorkspaceId: string | null;
  setActiveOrganization: (orgId: string | null) => void;
  setActiveWorkspace: (workspaceId: string | null) => void;
  reset: () => void;
}

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set) => ({
      activeOrganizationId: null,
      activeWorkspaceId: null,
      setActiveOrganization: (activeOrganizationId) =>
        set({ activeOrganizationId }),
      setActiveWorkspace: (activeWorkspaceId) => set({ activeWorkspaceId }),
      reset: () =>
        set({ activeOrganizationId: null, activeWorkspaceId: null }),
    }),
    {
      name: 'collabflow-workspace',
    },
  ),
);
