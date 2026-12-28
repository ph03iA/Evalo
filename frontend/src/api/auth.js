import axiosInstance from "../lib/axios";

export const authApi = {
  // null when nobody is signed in
  getMe: async () => {
    const response = await axiosInstance.get("/auth/me", { validateStatus: (status) => status === 200 || status === 401 });
    return response.data.user ?? null;
  },

  signOut: () => axiosInstance.post("/auth/sign-out"),
};

// Google sends the person back to the page they are on now, so an invite link survives signing in.
export const signInUrl = () =>
  `${axiosInstance.defaults.baseURL}/auth/google?returnTo=${encodeURIComponent(window.location.pathname)}`;
