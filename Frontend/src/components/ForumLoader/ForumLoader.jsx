import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { RefreshCw, WifiOff } from "lucide-react";
import {
  getAppMainTarget,
  subscribeAppMainTarget,
} from "../Layout/appMainSlot.js";
import styles from "./ForumLoader.module.css";

/**
 * Theme-adaptive Evangadi Forum circular loader.
 * Supports fullscreen overlays (initial open, page transition, session check, unstable connection)
 * and inline loading states.
 */
export default function ForumLoader({
  label = "Loading questions & answers...",
  sublabel = "",
  variant = "fullscreen",
  isOffline = false,
  onRetry = null,
}) {
  const contentPortalTarget = useSyncExternalStore(
    subscribeAppMainTarget,
    getAppMainTarget,
    () => null,
  );

  const containerClass =
    variant === "inline"
      ? styles.inlineWrap
      : variant === "content"
        ? styles.contentWrap
        : styles.fullscreenWrap;

  const loaderBody = (
    <>
      <div className={styles.loaderRingBox} aria-hidden="true">
        <div className={styles.outerRing} />
        <div className={styles.innerRing} />

        <svg
          className={`${styles.arcSvg} ${isOffline ? styles.arcPaused : ""}`}
          viewBox="0 0 160 160"
        >
          <defs>
            <linearGradient
              id="evangadiGlowArc"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#fb923c" stopOpacity="0.15" />
              <stop offset="55%" stopColor="#f97316" stopOpacity="1" />
              <stop offset="100%" stopColor="#ea580c" stopOpacity="0.9" />
            </linearGradient>
          </defs>

          <circle
            cx="80"
            cy="80"
            r="68"
            fill="none"
            stroke="url(#evangadiGlowArc)"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray="125 310"
          />

          <circle
            cx="80"
            cy="80"
            r="68"
            fill="none"
            stroke="#f97316"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray="65 370"
            strokeDashoffset="-215"
            opacity="0.85"
          />
        </svg>

        <div className={styles.centerBadge}>
          {isOffline ? (
            <WifiOff size={32} className={styles.offlineIcon} />
          ) : (
            <svg
              className={styles.forumIcon}
              viewBox="0 0 48 48"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M11 16C11 12.6863 13.6863 10 17 10H31C34.3137 10 37 12.6863 37 16V27C37 30.3137 34.3137 33 31 33H21L13.5 38.5C12.8 39 11.8 38.5 11.8 37.65V32.2C11.3 31.1 11 29.8 11 28.5V16Z"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <path
                d="M18 19H27"
                stroke="currentColor"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <path
                d="M18 24H29"
                stroke="currentColor"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <circle cx="38" cy="11" r="2.2" fill="currentColor" />
              <circle cx="42" cy="16" r="1.4" fill="currentColor" />
            </svg>
          )}
        </div>
      </div>

      <p className={styles.label}>{label}</p>

      {sublabel && <p className={styles.sublabel}>{sublabel}</p>}

      {typeof onRetry === "function" && (
        <button type="button" className={styles.retryBtn} onClick={onRetry}>
          <RefreshCw size={15} />
          <span>Retry connection</span>
        </button>
      )}
    </>
  );

  const loaderElement = (
    <div
      className={containerClass}
      role="status"
      aria-live="polite"
      aria-busy={!isOffline}
    >
      {variant === "content" ? (
        <div className={styles.contentSticky}>{loaderBody}</div>
      ) : (
        loaderBody
      )}
    </div>
  );

  if (variant === "content" && contentPortalTarget) {
    return createPortal(loaderElement, contentPortalTarget);
  }

  return loaderElement;
}
