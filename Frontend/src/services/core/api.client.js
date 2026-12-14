import axios from "axios";

let activeGetRequests = 0;

function emitNetworkEvent(type) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("app:network", { detail: { type } }));
  }
}

function clearSlowRequestTimer(config) {
  if (config?._slowTimer) {
    clearTimeout(config._slowTimer);
    config._slowTimer = null;
    activeGetRequests = Math.max(0, activeGetRequests - 1);
  }
}

/**
 * Centralized Axios client for application API requests.
 * Defines the base URL, standard request timeout, and default headers
 * so individual services do not need to configure them repeatedly.
 */
const runtimeApiBaseUrl =
  typeof window !== "undefined"
    ? window.__APP_CONFIG__?.API_BASE_URL?.trim()
    : "";

const apiClient = axios.create({
  baseURL:
    runtimeApiBaseUrl ||
    import.meta.env.VITE_API_BASE_URL ||
    "https://api.abdusebur.com",
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

/**
 * Request interceptor:
 * Automatically reads the JWT from local storage and attaches it as a Bearer
 * token to outgoing requests, ensuring authenticated endpoints receive the credential.
 */
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    if (
      typeof window !== "undefined" &&
      (config.method || "get").toLowerCase() === "get"
    ) {
      activeGetRequests += 1;
      config._slowTimer = setTimeout(() => {
        emitNetworkEvent("slow");
      }, 2000);
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

/**
 * Response interceptor:
 * Handles 401 Unauthorized responses globally by clearing stale session data
 * and redirecting the user to the login screen.
 * Login and registration requests are excluded so validation errors can be displayed
 * directly on the form.
 *
 * Future improvement: Add token refresh logic to renew sessions seamlessly before logout.
 */
apiClient.interceptors.response.use(
  (response) => {
    clearSlowRequestTimer(response.config);
    if (activeGetRequests === 0) {
      emitNetworkEvent("healthy");
    }
    return response;
  },
  (error) => {
    clearSlowRequestTimer(error.config);

    const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
    const isNetworkFailure =
      isOffline ||
      error.code === "ECONNABORTED" ||
      (!error.response && error.message === "Network Error");

    if (isNetworkFailure) {
      emitNetworkEvent("unstable");
    } else if (activeGetRequests === 0) {
      emitNetworkEvent("healthy");
    }
    // Skip global 401 redirect for auth endpoints so components can handle login/register errors
    const isAuthEndpoint =
      error.config?.url?.includes("/api/auth/login") ||
      error.config?.url?.includes("/api/auth/register") ||
      error.config?.url?.includes("/api/auth/google");

    if (error.response?.status === 401 && !isAuthEndpoint) {
      // Clear authentication data
      localStorage.removeItem("token");
      localStorage.removeItem("user");

      // Redirect to login page
      window.location.href = "/auth";
    }

    // A suspended account gets 403 on every request: end the session too.
    const isSuspended =
      error.response?.status === 403 &&
      /suspended/i.test(error.response?.data?.msg || "");

    if (isSuspended && !isAuthEndpoint) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/auth";
    }
    return Promise.reject(error);
  },
);

export { apiClient };
