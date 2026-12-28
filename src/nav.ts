import { createContext, useContext } from 'react';
export type Route = { name: string; props?: any };
export type Nav = { go: (name: string, props?: any) => void; back: () => void; tab: (name: string) => void; replace: (name: string, props?: any) => void; current: Route };
export const NavCtx = createContext<Nav>(null as any);
export const useNav = () => useContext(NavCtx);
