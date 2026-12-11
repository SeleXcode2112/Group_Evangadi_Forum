import { useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { motion as Motion } from "framer-motion";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { authService } from "../../services/auth/auth.service";
import PasswordRequirements from "../../components/PasswordRequirements/PasswordRequirements";
import { validatePasswordStrength } from "../../utils/passwordValidator";
import styles from "./ResetPassword.module.css";
import evangadiForumLogo from "../../assets/Logo.png";

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);

  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!token) {
      setError(
        "Missing reset token. Please request a new password reset link.",
      );
      return;
    }

    if (!password.trim()) {
      setError("Password is required.");
      return;
    }

    const passwordError = validatePasswordStrength(password);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      await authService.resetPassword({
        token,
        newPassword: password,
      });

      setSuccess(
        "Your password has been reset successfully! Redirecting to login...",
      );
      setTimeout(() => {
        navigate("/auth");
      }, 2000);
    } catch (err) {
      setError(err.message || "Failed to reset password. Link may be expired.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.resetPasswordPage}>
      {/* Top Left Header Logo */}
      <header className={styles.topHeader}>
        <Link to="/" className={styles.topLogoLink} title="Evangadi Forum">
          <img
            src={evangadiForumLogo}
            alt="Evangadi Forum Logo"
            className={styles.topLogoImg}
          />
        </Link>
      </header>

      <Motion.div
        className={styles.resetCard}
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        <div className={styles.header}>
          <h1 className={styles.title}>Update Password</h1>
          <p className={styles.subtitle}>Reset your password</p>
        </div>

        {success ? (
          <div className={styles.successBox}>{success}</div>
        ) : (
          <form className={styles.form} onSubmit={handleSubmit}>
            {!token && (
              <div className={styles.errorBox}>
                No reset token found in link. Please click the button inside the
                reset email.
              </div>
            )}

            <div className={styles.inputGroup}>
              <label htmlFor="newPassword" className={styles.label}>
                Password
              </label>
              <div
                className={styles.passwordWrap}
                onFocus={() => setIsPasswordFocused(true)}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) {
                    setIsPasswordFocused(false);
                  }
                }}
              >
                <input
                  id="newPassword"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  className={`${styles.input} ${styles.inputPassword}`}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={!token || loading}
                />
                <button
                  type="button"
                  className={styles.passwordToggle}
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {(isPasswordFocused || password.length > 0) && (
                <PasswordRequirements password={password} />
              )}
            </div>

            <div className={styles.inputGroup}>
              <label htmlFor="confirmPassword" className={styles.label}>
                Confirm password
              </label>
              <div className={styles.passwordWrap}>
                <input
                  id="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="confirm your password"
                  className={`${styles.input} ${styles.inputPassword}`}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={!token || loading}
                />
                <button
                  type="button"
                  className={styles.passwordToggle}
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  aria-label={
                    showConfirmPassword ? "Hide password" : "Show password"
                  }
                >
                  {showConfirmPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
            </div>

            {error && <div className={styles.errorBox}>{error}</div>}

            <div className={styles.buttonContainer}>
              <button
                type="submit"
                className={styles.buttonPrimary}
                disabled={!token || loading}
              >
                {loading ? "Updating..." : "Reset"}
                {!loading && <ArrowRight size={16} />}
              </button>
            </div>
          </form>
        )}

        <div className={styles.footer}>
          <Link to="/auth" className={styles.footerLink}>
            Back to sign in
          </Link>
        </div>
      </Motion.div>
    </div>
  );
}
