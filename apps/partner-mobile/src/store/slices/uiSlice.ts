import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type UiState = {
  isOnDuty: boolean;
  lastRouteName: string | null;
};

const initialState: UiState = {
  isOnDuty: false,
  lastRouteName: null,
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setOnDuty(state, action: PayloadAction<boolean>) {
      state.isOnDuty = action.payload;
    },
    setLastRouteName(state, action: PayloadAction<string | null>) {
      state.lastRouteName = action.payload;
    },
  },
});

export const { setOnDuty, setLastRouteName } = uiSlice.actions;
export const uiReducer = uiSlice.reducer;
