import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
    LayoutDashboard,
    LogOut,
    MessageSquare,
    Bookmark,
    FileText,
    PanelLeftClose,
    PanelLeftOpen,
    Plus,
    AlertCircle,
    ShieldCheck,
    X,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import evangadiForumLogo from "../../assets/Logo.png";
import ProfileModal from "../ProfileModal/ProfileModal.jsx";
import { isStaff } from "../../services/admin/admin.service.js";
import styles from "./Sidebar.module.css";

/**
 * Primary navigation: paths must match App.jsx routes.
 */
const NAV_ITEMS = [
    { icon: LayoutDashboard, label: "Home", path: "/dashboard" },
    { icon: MessageSquare, label: "Your Topics", path: "/my-questions" },
    { icon: Bookmark, label: "Saved Threads", path: "/saved-questions" },
    { icon: FileText, label: "Knowledge Base", path: "/rag-documents" },
];

/** Shown only to moderators and super admins. */
const ADMIN_NAV_ITEM = { icon: ShieldCheck, label: "Admin", path: "/admin" };

export default function Sidebar({
    isSidebarCollapsed = false,
    onToggleSidebar,
    isMobileOpen = false,
    onCloseMobile,
}) {
    const navigate = useNavigate();
    const { user, logout, updateUser } = useAuth();
    const [profileOpen, setProfileOpen] = useState(false);
    const [deleteAccountError, setDeleteAccountError] = useState("");

    // Close mobile drawer on Escape key
    useEffect(() => {
        if (!isMobileOpen || !onCloseMobile) return;
        const handleKeyDown = (e) => {
            if (e.key === "Escape") onCloseMobile();
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isMobileOpen, onCloseMobile]);

    // Auto-dismiss sidebar deletion error toast after 5 seconds
    useEffect(() => {
        if (!deleteAccountError) return;

        const timerId = setTimeout(() => {
            setDeleteAccountError("");
        }, 5000);

        return () => clearTimeout(timerId);
    }, [deleteAccountError]);

    return (
        <>
            {isMobileOpen && (
                <div
                    className={styles.sidebarBackdrop}
                    onClick={onCloseMobile}
                    aria-hidden="true"
                />
            )}
            <aside
                className={`${styles.sidebar} ${
                    isSidebarCollapsed ? styles["sidebar--collapsed"] : ""
                } ${isMobileOpen ? styles["sidebar--mobileOpen"] : ""}`}
            >
                <div className={styles.sidebar__header}>
                    <div
                        className={`${styles.sidebar__branding} ${
                            isSidebarCollapsed
                                ? styles["sidebar__branding--hideDesktop"]
                                : ""
                        }`}
                        onClick={() => {
                            navigate("/");
                            onCloseMobile?.();
                        }}
                        title="Go to Home"
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                navigate("/");
                                onCloseMobile?.();
                            }
                        }}
                    >
                        <div className={styles.sidebar__brandWrap}>
                            <img
                                src={evangadiForumLogo}
                                alt="Evangadi Forum Logo"
                                className={styles.sidebar__logoImg}
                            />
                            <p className={styles.sidebar__tagline}>
                                Learn together. Ask with context.
                            </p>
                        </div>
                    </div>

                    {onToggleSidebar && (
                        <button
                            type="button"
                            onClick={onToggleSidebar}
                            className={styles.sidebar__toggleButton}
                            aria-label={
                                isSidebarCollapsed
                                    ? "Expand sidebar"
                                    : "Collapse sidebar"
                            }
                            aria-expanded={!isSidebarCollapsed}
                            title={
                                isSidebarCollapsed
                                    ? "Expand sidebar"
                                    : "Collapse sidebar"
                            }
                        >
                            {isSidebarCollapsed ? (
                                <PanelLeftOpen size={18} />
                            ) : (
                                <PanelLeftClose size={18} />
                            )}
                        </button>
                    )}

                    {onCloseMobile && (
                        <button
                            type="button"
                            onClick={onCloseMobile}
                            className={styles.sidebar__mobileClose}
                            aria-label="Close navigation menu"
                            title="Close menu"
                        >
                            <X size={18} />
                        </button>
                    )}
                </div>

                <nav className={styles.sidebar__nav} aria-label="Main navigation">
                    <p
                        className={`${styles.sidebar__navLabel} ${
                            isSidebarCollapsed
                                ? styles["sidebar__label--hideDesktop"]
                                : ""
                        }`}
                    >
                        Navigate
                    </p>

                    {[...NAV_ITEMS, ...(isStaff(user) ? [ADMIN_NAV_ITEM] : [])].map((item) => (
                        <div
                            key={item.path}
                            className={styles["sidebar__nav-item-wrapper"]}
                        >
                            <NavLink
                                to={item.path}
                                onClick={() => onCloseMobile?.()}
                                title={isSidebarCollapsed ? item.label : undefined}
                                aria-label={item.label}
                                className={({ isActive }) =>
                                    `${styles.sidebar__link} ${
                                        isActive
                                            ? styles["sidebar__link--active"]
                                            : styles["sidebar__link--inactive"]
                                    }`
                                }
                            >
                                {({ isActive }) => (
                                    <>
                                        <item.icon
                                            size={18}
                                            className={`${styles.sidebar__icon} ${
                                                isActive
                                                    ? styles[
                                                          "sidebar__icon--active"
                                                      ]
                                                    : styles[
                                                          "sidebar__icon--inactive"
                                                      ]
                                            }`}
                                        />
                                        <span
                                            className={
                                                isSidebarCollapsed
                                                    ? styles[
                                                          "sidebar__label--hideDesktop"
                                                      ]
                                                    : ""
                                            }
                                        >
                                            {item.label}
                                        </span>
                                    </>
                                )}
                            </NavLink>
                        </div>
                    ))}
                </nav>

                <div className={styles.sidebar__footer}>
                    <button
                        type="button"
                        onClick={() => {
                            navigate("/questions/ask");
                            onCloseMobile?.();
                        }}
                        className={styles.sidebar__button}
                        title={isSidebarCollapsed ? "New Question" : undefined}
                        aria-label="New Question"
                    >
                        {isSidebarCollapsed ? (
                            <>
                                <Plus
                                    size={18}
                                    className={styles.sidebar__plusIconDesktop}
                                />
                                <span className={styles.sidebar__mobileOnlyText}>
                                    New Question
                                </span>
                            </>
                        ) : (
                            "New Question"
                        )}
                    </button>

                    <div className={styles.sidebar__user}>
                        <div className={styles.sidebar__profile}>
                            <button
                                type="button"
                                className={styles.sidebar__avatar}
                                onClick={() => {
                                    if (user?.id) {
                                        navigate(`/members/${user.id}`);
                                    } else {
                                        setProfileOpen(true);
                                    }
                                    onCloseMobile?.();
                                }}
                                title="View your profile"
                                aria-label="View your profile"
                            >
                                <img
                                    src={
                                        user?.avatar ||
                                        `https://ui-avatars.com/api/?name=${
                                            user?.firstName || "User"
                                        }+${user?.lastName || ""}&background=random`
                                    }
                                    alt={`${user?.firstName || "User"} ${user?.lastName || ""}`}
                                    className={styles["sidebar__avatar-image"]}
                                    referrerPolicy="no-referrer"
                                />
                            </button>

                            <button
                                type="button"
                                className={`${styles.sidebar__info} ${
                                    isSidebarCollapsed
                                        ? styles["sidebar__label--hideDesktop"]
                                        : ""
                                }`}
                                onClick={() => {
                                    setDeleteAccountError("");
                                    setProfileOpen(true);
                                }}
                                title="Edit your profile"
                                aria-label="Open profile settings"
                            >
                                <p className={styles.sidebar__name}>
                                    {user?.firstName} {user?.lastName}
                                </p>

                                <p className={styles.sidebar__role}>
                                    {user?.bio
                                        ? user.bio.slice(0, 28) +
                                          (user.bio.length > 28 ? "…" : "")
                                        : "Edit your profile"}
                                </p>
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                onCloseMobile?.();
                                logout();
                            }}
                            className={styles.sidebar__logout}
                            title={isSidebarCollapsed ? "Logout" : undefined}
                            aria-label="Logout"
                        >
                            <LogOut size={16} />
                            <span
                                className={
                                    isSidebarCollapsed
                                        ? styles["sidebar__label--hideDesktop"]
                                        : ""
                                }
                            >
                                Logout
                            </span>
                        </button>
                    </div>
                </div>

                {profileOpen && (
                    <ProfileModal
                        user={user}
                        onClose={() => setProfileOpen(false)}
                        onDeleteError={(message) => setDeleteAccountError(message)}
                        onUpdate={(updatedUser) => {
                            updateUser(updatedUser);
                        }}
                    />
                )}

                {/* Floating error toast if account deletion fails from the sidebar modal */}
                {deleteAccountError && (
                    <div className={styles.sidebar__deleteToast} role="alert">
                        <AlertCircle size={16} />
                        <span>{deleteAccountError}</span>
                        <button
                            type="button"
                            onClick={() => setDeleteAccountError("")}
                            className={styles.sidebar__deleteToastClose}
                            aria-label="Dismiss error message"
                        >
                            <X size={14} />
                        </button>
                    </div>
                )}
            </aside>
        </>
    );
}
