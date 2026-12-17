import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

const STORAGE_KEY = "hrms_active_workspace_id";

function readInitialWorkspaceId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

type WorkspaceState = {
  activeWorkspaceId: string | null;
};

const initialState: WorkspaceState = {
  activeWorkspaceId: readInitialWorkspaceId(),
};

const workspaceSlice = createSlice({
  name: "workspace",
  initialState,
  reducers: {
    setActiveWorkspaceId(state, action: PayloadAction<string | null>) {
      state.activeWorkspaceId = action.payload;
      if (typeof window !== "undefined") {
        try {
          if (action.payload) {
            window.localStorage.setItem(STORAGE_KEY, action.payload);
          } else {
            window.localStorage.removeItem(STORAGE_KEY);
          }
        } catch {
          // ignore storage errors
        }
      }
    },
  },
});

export const { setActiveWorkspaceId } = workspaceSlice.actions;
export default workspaceSlice.reducer;
