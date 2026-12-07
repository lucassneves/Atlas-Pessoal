import { create } from 'zustand';

interface UIState {
  mobileSidebarOpen: boolean;
  searchOpen: boolean;
  isOffline: boolean;
  setMobileSidebarOpen: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
  setIsOffline: (offline: boolean) => void;
}

export const useUIStore = create<UIState>((set) => ({
  mobileSidebarOpen: false,
  searchOpen: false,
  isOffline: typeof navigator !== 'undefined' ? !navigator.onLine : false,
  setMobileSidebarOpen: (mobileSidebarOpen) => set({ mobileSidebarOpen }),
  setSearchOpen: (searchOpen) => set({ searchOpen }),
  setIsOffline: (isOffline) => set({ isOffline }),
}));
