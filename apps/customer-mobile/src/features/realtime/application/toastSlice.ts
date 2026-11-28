import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { ToastMessage } from '../domain/types';

export type ToastState = {
  current: ToastMessage | null;
};

const initialState: ToastState = {
  current: null,
};

const toastSlice = createSlice({
  name: 'toast',
  initialState,
  reducers: {
    showToast(state, action: PayloadAction<Omit<ToastMessage, 'id'> & { id?: string }>) {
      state.current = {
        id: action.payload.id ?? `toast-${Date.now()}`,
        title: action.payload.title,
        body: action.payload.body,
      };
    },
    clearToast(state) {
      state.current = null;
    },
  },
});

export const { showToast, clearToast } = toastSlice.actions;
export const toastReducer = toastSlice.reducer;
