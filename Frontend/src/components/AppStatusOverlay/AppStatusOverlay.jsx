import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import {
  getAppMainTarget,
  subscribeAppMainTarget,
} from "../Layout/appMainSlot.js";
import ForumLoader from "../ForumLoader/ForumLoader.jsx";

const SPLASH_KEY = "evangadi_initial_splash_shown";
const INITIAL_SPLASH_MS = 800;
const PAGE_TRANSITION_MS = 100;

const ROUTE_LOADER_LABELS = [
  ["/dashboard", "Loading questions & answers..."],
  ["/my-questions", "Loading your topics..."],
  ["/saved-questions", "Loading saved threads..."],
  ["/questions/ask", "Preparing question editor..."],
  ["/questions/published", "Loading published question..."],
  ["/rag-documents", "Loading Knowledge Base..."],
  ["/admin", "Loading admin console..."],
  ["/about", "Loading About Evangadi Forum..."],
  ["/privacy", "Loading Privacy Policy..."],
  ["/terms", "Loading Terms of Service..."],
  ["/contact", "Loading Contact & Support..."],
  ["/auth", "Loading sign in..."],
  ["/reset-password", "Loading password reset..."],
];

function getRouteLoaderLabel(pathname = "") {
  if (pathname === "/") return "Loading Evangadi Forum...";
  for (const [routePath, label] of ROUTE_LOADER_LABELS) {
    if (pathname === routePath) return label;
  }
  if (pathname.startsWith("/question")) return "Loading discussion...";
  if (pathname.startsWith("/members/")) return "Loading member profile...";
  return "Loading page...";
}

/**
 * Global status overlay for initial launch, route transitions, and connection health:
 * 1. Shows the loader for 0.8 seconds when the website first opens in a tab.
 * 2. Shows the loader for 0.1 seconds whenever navigating to another page after initial open.
 * 3. Shows the loader when GET requests take > 2s (slow) or when offline/unstable with Retry.
 */
export default function AppStatusOverlay() {
  const location = useLocation();
  const routeKey = `${location.pathname}${location.search}`;
  const lastRouteRef = useRef(routeKey);

  const [showInitialSplash, setShowInitialSplash] = useState(() => {
    try {
      return !sessionStorage.getItem(SPLASH_KEY);
    } catch {
      return false;
    }
  });
  const [showRouteLoader, setShowRouteLoader] = useState(false);
  const contentPortalTarget = useSyncExternalStore(
    subscribeAppMainTarget,
    getAppMainTarget,
    () => null,
  );
  const [networkState, setNetworkState] = useState(() =>
    typeof navigator === "undefined" || navigator.onLine
      ? "healthy"
      : "unstable",
  );

  // 1. Initial website open: show loader for 2 seconds once per tab
  useEffect(() => {
    if (!showInitialSplash) return undefined;

    const timer = setTimeout(() => {
      setShowInitialSplash(false);
      try {
        sessionStorage.setItem(SPLASH_KEY, "1");
      } catch {
        // Ignore storage errors in restricted environments
      }
    }, INITIAL_SPLASH_MS);

    return () => clearTimeout(timer);
  }, [showInitialSplash]);

  // 2. Subsequent page opens: show loader for 1 second on route change
  useEffect(() => {
    if (lastRouteRef.current === routeKey) {
      return undefined;
    }

    lastRouteRef.current = routeKey;
    setShowRouteLoader(true);

    const timer = setTimeout(() => {
      setShowRouteLoader(false);
    }, PAGE_TRANSITION_MS);

    return () => clearTimeout(timer);
  }, [routeKey]);

  // 3. Browser online/offline + api.client.js slow/unstable network events
  useEffect(() => {
    const handleOnline = () => setNetworkState("healthy");
    const handleOffline = () => setNetworkState("unstable");
    const handleNetworkEvent = (event) => {
      const next = event.detail?.type;
      if (next === "healthy" || next === "slow" || next === "unstable") {
        setNetworkState(next);
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("app:network", handleNetworkEvent);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("app:network", handleNetworkEvent);
    };
  }, []);

  if (networkState === "unstable") {
    return (
      <ForumLoader
        variant="fullscreen"
        isOffline
        label="Connection is unstable or offline"
        sublabel="Check your internet connection. We'll reconnect automatically once you're back online."
        onRetry={() => window.location.reload()}
      />
    );
  }

  if (showInitialSplash) {
    return (
      <ForumLoader
        variant="fullscreen"
        label="Loading Evangadi Forum..."
        sublabel="Preparing your discussions and cohort workspace"
      />
    );
  }

  const loaderVariant = contentPortalTarget ? "content" : "fullscreen";
  const routeLoaderLabel = getRouteLoaderLabel(location.pathname);

  if (showRouteLoader) {
    return <ForumLoader variant={loaderVariant} label={routeLoaderLabel} />;
  }

  if (networkState === "slow") {
    return (
      <ForumLoader
        variant={loaderVariant}
        label={routeLoaderLabel}
        sublabel="Connection seems slow — still loading your content"
      />
    );
  }

  return null;
}
