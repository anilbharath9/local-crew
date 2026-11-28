import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { AuthUser, PendingAuthAction } from '../domain/types';

export type AuthStatus = 'unknown' | 'authenticated' | 'anonymous';

export type AuthState = {
  status: AuthStatus;
  user: AuthUser | null;
  pendingPhone: string | null;
  pendingAction: PendingAuthAction | null;
};

const initialState: AuthState = {
  status: 'unknown',
  user: null,
  pendingPhone: null,
  pendingAction: null,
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
    setAnonymous(state) {
      state.status = 'anonymous';
      state.user = null;
    },
    setPendingPhone(state, action: PayloadAction<string | null>) {
      state.pendingPhone = action.payload;
    },
    setPendingAction(state, action: PayloadAction<PendingAuthAction | null>) {
      state.pendingAction = action.payload;
    },
  },
});

export const { setAuthenticated, setAnonymous, setPendingPhone, setPendingAction } =
  authSlice.actions;
export const authReducer = authSlice.reducer;
