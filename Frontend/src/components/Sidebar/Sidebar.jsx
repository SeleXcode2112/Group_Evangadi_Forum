import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
    LayoutDashboard,
    LogOut,
    MessageSquare,
    Bookmark,
    FileText,
    PanelLeftClose,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import evangadiForumLogo from "../../assets/Logo.png";
import ProfileModal from "../ProfileModal/ProfileModal.jsx";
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

export default function Sidebar({
    isSidebarVisible = true,
    onToggleSidebar,
}) {
    const navigate = useNavigate();
    const { user, logout, updateUser } = useAuth();
    const [profileOpen, setProfileOpen] = useState(false);

    return (
        <aside
            className={`${styles.sidebar} ${
                !isSidebarVisible ? styles["sidebar--hidden"] : ""
            }`}
            aria-hidden={!isSidebarVisible}
        >
            <div className={styles.sidebar__header}>
                <div
                    className={styles.sidebar__branding}
                    onClick={() => navigate("/")}
                    title="Go to Home"
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            navigate("/");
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
                        aria-label="Hide sidebar"
                        title="Hide sidebar"
                    >
                        <PanelLeftClose size={18} />
                    </button>
                )}
            </div>

            <nav className={styles.sidebar__nav} aria-label="Main navigation">
                <p className={styles.sidebar__navLabel}>Navigate</p>

                {NAV_ITEMS.map((item) => (
                    <div
                        key={item.path}
                        className={styles["sidebar__nav-item-wrapper"]}
                    >
                        <NavLink
                            to={item.path}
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
                                    <span>{item.label}</span>
                                </>
                            )}
                        </NavLink>
                    </div>
                ))}
            </nav>

            <div className={styles.sidebar__footer}>
                <button
                    type="button"
                    onClick={() => navigate("/questions/ask")}
                    className={styles.sidebar__button}
                >
                    New Question
                </button>

                <div className={styles.sidebar__user}>
                    <button
                        type="button"
                        className={styles.sidebar__profile}
                        onClick={() => setProfileOpen(true)}
                        title="Edit your profile"
                        aria-label="Open profile settings"
                    >
                        <div className={styles.sidebar__avatar}>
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
                        </div>

                        <div className={styles.sidebar__info}>
                            <p className={styles.sidebar__name}>
                                {user?.firstName} {user?.lastName}
                            </p>

                            <p className={styles.sidebar__role}>
                                {user?.bio
                                    ? user.bio.slice(0, 28) +
                                      (user.bio.length > 28 ? "…" : "")
                                    : "Edit your profile"}
                            </p>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={logout}
                        className={styles.sidebar__logout}
                    >
                        <LogOut size={16} />
                        <span>Logout</span>
                    </button>
                </div>
            </div>

            {profileOpen && (
                <ProfileModal
                    user={user}
                    onClose={() => setProfileOpen(false)}
                    onUpdate={(updatedUser) => {
                        updateUser(updatedUser);
                    }}
                />
            )}
        </aside>
    );
}
