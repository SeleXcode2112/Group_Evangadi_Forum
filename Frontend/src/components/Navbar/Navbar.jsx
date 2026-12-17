import { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Search, LogOut, Sparkles, Menu } from "lucide-react";
import styles from "./Navbar.module.css";
import ProfileModal from "../ProfileModal/ProfileModal.jsx";
import ThemeToggle from "../ThemeToggle/ThemeToggle.jsx";
// ===== START by RG: notifications =====
import NotificationBell from "../NotificationBell/NotificationBell.jsx";
// ===== END by RG: notifications =====
import evangadiForumLogo from "../../assets/Logo.png";
import {
    getMemberProfileLinkProps,
    navigateToMemberProfile,
} from "../../lib/utils.js";
import { getUserInitials, resolveAvatarUrl } from "../../utils/avatarHelper.js";

/**
 * Top bar: page title, debounced text search → `/dashboard?q=…`, optional AI semantic search.
 * Search state is driven by the URL on the dashboard so bookmarks and refresh keep context.
 */
export default function Navbar({
    title,
    subtitle,
    user,
    onLogout,
    onUserUpdate,
    onOpenMobileMenu,
    hideSearch = false,
    showLogo = false,
}) {
    const navigate = useNavigate();
    const location = useLocation();
    const [profileOpen, setProfileOpen] = useState(false);
    const [failedAvatarUrl, setFailedAvatarUrl] = useState("");
    const avatarSrc = resolveAvatarUrl(user?.avatar);
    const showAvatarImage = Boolean(avatarSrc) && failedAvatarUrl !== avatarSrc;

    // Initialize searchTerm from URL if we are already on the dashboard
    const [searchTerm, setSearchTerm] = useState(() => {
        const params = new URLSearchParams(location.search);
        return params.get("q") || params.get("semantic") || "";
    });

    // Keep input in sync with URL if it changes externally
    useEffect(() => {
        if (location.pathname === "/dashboard") {
            const params = new URLSearchParams(location.search);
            setSearchTerm(params.get("q") || params.get("semantic") || "");
        } else {
            setSearchTerm("");
        }
    }, [location.search, location.pathname]);

    // Debounced keyword search: updates `?q=` while preserving active date/type filters on dashboard.
    useEffect(() => {
        const delayDebounceFn = setTimeout(() => {
            const trimmedSearch = searchTerm.trim();
            const currentParams = new URLSearchParams(location.search);

            if (trimmedSearch !== "") {
                if (
                    location.pathname === "/dashboard" &&
                    currentParams.get("semantic")?.trim() === trimmedSearch
                ) {
                    return;
                }
                const nextParams =
                    location.pathname === "/dashboard"
                        ? new URLSearchParams(location.search)
                        : new URLSearchParams();
                nextParams.delete("semantic");
                nextParams.set("q", trimmedSearch);
                navigate(`/dashboard?${nextParams.toString()}`);
            } else if (
                location.pathname === "/dashboard" &&
                currentParams.has("q") &&
                !currentParams.get("semantic")
            ) {
                currentParams.delete("q");
                const remainingQuery = currentParams.toString();
                navigate(remainingQuery ? `/dashboard?${remainingQuery}` : "/dashboard");
            }
        }, 500);

        return () => clearTimeout(delayDebounceFn);
    }, [searchTerm, navigate, location.pathname, location.search]);

    const handleSemanticSearch = (e) => {
        e.preventDefault();
        const trimmedSearch = searchTerm.trim();
        if (trimmedSearch.length >= 3) {
            const nextParams =
                location.pathname === "/dashboard"
                    ? new URLSearchParams(location.search)
                    : new URLSearchParams();
            nextParams.delete("q");
            nextParams.set("semantic", trimmedSearch);
            navigate(`/dashboard?${nextParams.toString()}`);
        }
    };

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        const trimmedSearch = searchTerm.trim();
        if (trimmedSearch) {
            const nextParams =
                location.pathname === "/dashboard"
                    ? new URLSearchParams(location.search)
                    : new URLSearchParams();
            nextParams.delete("semantic");
            nextParams.set("q", trimmedSearch);
            navigate(`/dashboard?${nextParams.toString()}`);
        }
    };

    return (
        <header className={styles.navbar}>
            <div className={styles.navbar__left}>
                {onOpenMobileMenu && (
                    <button
                        type="button"
                        onClick={onOpenMobileMenu}
                        className={styles.navbar__menuButton}
                        aria-label="Open navigation menu"
                        title="Open menu"
                    >
                        <Menu size={20} />
                    </button>
                )}
                {showLogo ? (
                    <Link
                        to="/dashboard"
                        className={styles.navbar__brandLink}
                        aria-label="Back to Evangadi Forum"
                        title="Back to Forum"
                    >
                        <img
                            src={evangadiForumLogo}
                            alt="Evangadi Forum"
                            className={styles.navbar__brandLogo}
                        />
                    </Link>
                ) : (
                    <div className={styles.navbar__titleBlock}>
                        <h2 className={styles.navbar__pageTitle}>{title}</h2>
                        {subtitle ? (
                            <p className={styles.navbar__pageSubtitle}>{subtitle}</p>
                        ) : null}
                    </div>
                )}
            </div>

            {!hideSearch && (
                <form
                    className={styles.navbar__search}
                    onSubmit={handleSearchSubmit}
                >
                <div className={styles["navbar__search-icon"]}>
                    <Search size={16} />
                </div>
                <input
                    id="search"
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search questions by keyword…"
                    className={`${styles["navbar__search-input"]} ${
                        searchTerm.length >= 3
                            ? styles["navbar__search-input--withAction"]
                            : ""
                    }`}
                    aria-label="Search questions by keyword"
                />
                {searchTerm.length >= 3 && (
                    <button
                        type="button"
                        onClick={handleSemanticSearch}
                        className={styles["navbar__semantic-button"]}
                        title="Use AI Semantic Search"
                    >
                        <Sparkles size={14} />
                        <span className={styles["navbar__semantic-text"]}>
                            AI Search
                        </span>
                    </button>
                )}
            </form>
            )}

            <div className={styles.navbar__actions}>
                <ThemeToggle variant="icon" />
                {/* ===== START by RG: notifications ===== */}
                {user && <NotificationBell />}
                {/* ===== END by RG: notifications ===== */}
                <div className={styles.navbar__user}>
                    {user?.id ? (
                        <Link
                            {...getMemberProfileLinkProps(user.id)}
                            className={`${styles["navbar__user-name"]} ${styles["navbar__user-link"]}`}
                            title="View your public profile"
                        >
                            {user.firstName} {user.lastName}
                        </Link>
                    ) : (
                        <span className={styles["navbar__user-name"]}>
                            Guest
                        </span>
                    )}
                    <button
                        type="button"
                        className={styles["navbar__user-avatar"]}
                        onClick={() => {
                            if (user?.id) {
                                navigateToMemberProfile(navigate, user.id);
                            } else {
                                setProfileOpen(true);
                            }
                        }}
                        aria-label="View your profile"
                        title="View your profile"
                    >
                        {showAvatarImage ? (
                            <img
                                src={avatarSrc}
                                alt={`${user?.firstName || "User"} ${user?.lastName || ""}`.trim()}
                                onError={() => setFailedAvatarUrl(avatarSrc)}
                                referrerPolicy="no-referrer"
                            />
                        ) : (
                            <span className={styles["navbar__user-initials"]}>
                                {getUserInitials(user)}
                            </span>
                        )}
                    </button>
                </div>
                {user && (
                    <button
                        type="button"
                        className={styles.navbar__logout}
                        onClick={onLogout}
                        aria-label="Logout"
                        title="Logout"
                    >
                        <LogOut size={20} />
                    </button>
                )}
            </div>

            {profileOpen && (
                <ProfileModal
                    user={user}
                    onClose={() => setProfileOpen(false)}
                    onUpdate={(updatedUser) => {
                        onUserUpdate?.(updatedUser);
                    }}
                />
            )}
        </header>
    );
}