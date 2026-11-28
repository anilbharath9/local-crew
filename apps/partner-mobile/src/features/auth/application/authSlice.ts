import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { AuthUser } from '../domain/types';

export type AuthStatus = 'unknown' | 'authenticated' | 'unauthenticated';

export type AuthState = {
  status: AuthStatus;
  user: AuthUser | null;
  pendingPhone: string | null;
};

const initialState: AuthState = {
  status: 'unknown',
  user: null,
  pendingPhone: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setAuthenticated(state, action: PayloadAction<AuthUser>) {
      state.status = 'authenticated';
      state.user = action.payload;
      state.pendingPhone = null;
    },
    setUnauthenticated(state) {
      state.status = 'unauthenticated';
      state.user = null;
    },
    setPendingPhone(state, action: PayloadAction<string>) {
      state.pendingPhone = action.payload;
    },
    clearPendingPhone(state) {
      state.pendingPhone = null;
    },
  },
});

export const { setAuthenticated, setUnauthenticated, setPendingPhone, clearPendingPhone } =
  authSlice.actions;
export const authReducer = authSlice.reducer;
