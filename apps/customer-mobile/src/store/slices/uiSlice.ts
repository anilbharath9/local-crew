import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type UiState = {
  lastRouteName: string | null;
};

const initialState: UiState = {
  lastRouteName: null,
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setLastRouteName(state, action: PayloadAction<string | null>) {
      state.lastRouteName = action.payload;
    },
  },
});

export const { setLastRouteName } = uiSlice.actions;
export const uiReducer = uiSlice.reducer;
