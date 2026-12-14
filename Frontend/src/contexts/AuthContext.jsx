import { createContext, useContext, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { authService } from "../services/auth/auth.service.js";
import { userService } from "../services/user/user.service.js";

const AuthContext = createContext(undefined);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    // Restore the session and retrieve the latest profile from the backend.
    useEffect(() => {
        let cancelled = false;

        const restoreSession = async () => {
            const token = authService.getStoredToken();
            const storedUser = authService.getStoredUser();

            if (!token) {
                setLoading(false);
                return;
            }

            // Display stored information immediately while fetching fresh data.
            if (storedUser && !cancelled) {
                setUser(storedUser);
            }

            try {
                const freshUser = await userService.getProfile();

                if (!cancelled && freshUser) {
                    const updatedUser = {
                        ...(storedUser || {}),
                        ...freshUser,
                    };

                    setUser(updatedUser);
                    localStorage.setItem("user", JSON.stringify(updatedUser));
                }
            } catch (error) {
                console.error("Failed to refresh user profile:", error);
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        restoreSession();

        return () => {
            cancelled = true;
        };
    }, []);

    const register = async (userData) => {
        setLoading(true);

        try {
            const { user } = await authService.register(userData);
            return { success: true, user };
        } finally {
            setLoading(false);
        }
    };

    const completeSessionLogin = async (loggedInUser) => {
        let freshUser = null;

        try {
            freshUser = await userService.getProfile();
        } catch (error) {
            console.error(
                "Could not fetch updated profile after login:",
                error,
            );
        }

        const completeUser = {
            ...loggedInUser,
            ...(freshUser || {}),
        };

        setUser(completeUser);
        localStorage.setItem("user", JSON.stringify(completeUser));

        return { success: true, user: completeUser };
    };

    const login = async (credentials) => {
        setLoading(true);

        try {
            const { user: loggedInUser } = await authService.login(credentials);
            return await completeSessionLogin(loggedInUser);
        } finally {
            setLoading(false);
        }
    };

    const loginWithGoogle = async (googlePayload) => {
        setLoading(true);

        try {
            const { user: loggedInUser } =
                await authService.loginWithGoogle(googlePayload);
            return await completeSessionLogin(loggedInUser);
        } finally {
            setLoading(false);
        }
    };

    const completeOAuthLogin = async (token) => {
        setLoading(true);

        try {
            authService.setStoredToken(token);
            const freshUser = await userService.getProfile();
            if (!freshUser) {
                throw new Error("Could not load user profile for Google session.");
            }
            setUser(freshUser);
            localStorage.setItem("user", JSON.stringify(freshUser));
            return { success: true, user: freshUser };
        } catch (error) {
            authService.logout();
            setUser(null);
            throw error;
        } finally {
            setLoading(false);
        }
    };

    const logout = () => {
        authService.logout();
        setUser(null);
        navigate("/auth");
    };

    /**
     * Requests a password reset link.
     * @param {string} email
     */
    const requestPasswordReset = async (email) => {
        setLoading(true);

        try {
            return await authService.requestPasswordReset(email);
        } finally {
            setLoading(false);
        }
    };

    // Keep existing user fields when an API response omits optional fields.
    const updateUser = (updatedUser) => {
        const mergedUser = {
            ...(user || {}),
            ...(updatedUser || {}),
        };

        setUser(mergedUser);
        localStorage.setItem("user", JSON.stringify(mergedUser));
    };

    const value = {
        user,
        loading,
        register,
        login,
        loginWithGoogle,
        completeOAuthLogin,
        logout,
        requestPasswordReset,
        updateUser,
        isAuthenticated: !!user,
    };

    return (
        <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);

    if (context === undefined) {
        throw new Error("useAuth must be used within an AuthProvider");
    }

    return context;
}
