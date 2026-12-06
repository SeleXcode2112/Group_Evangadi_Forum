import { Moon, Sun } from "lucide-react";
import { useTheme } from "../../contexts/ThemeContext";
import styles from "./ThemeToggle.module.css";

/**
 * Switches between bright (light) and night (dark) themes.
 * Uses `variant="pill"` on public headers (Landing / Auth) and compact icon button in Navbar.
 */
export default function ThemeToggle({ variant = "icon", className = "" }) {
  const { isDark, toggleTheme } = useTheme();
  const label = isDark ? "Switch to light mode" : "Switch to night mode";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={`${styles.toggle} ${
        variant === "pill" ? styles.pill : styles.iconOnly
      } ${className}`}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
    >
      {isDark ? (
        <Sun size={18} aria-hidden="true" />
      ) : (
        <Moon size={18} aria-hidden="true" />
      )}
      {variant === "pill" && (
        <span className={styles.label}>{isDark ? "Light" : "Night"}</span>
      )}
    </button>
  );
}
