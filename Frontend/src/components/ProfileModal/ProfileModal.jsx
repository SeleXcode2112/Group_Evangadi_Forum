import { useState, useRef, useEffect, useCallback } from "react";
import {
    X,
    Camera,
    User,
    Check,
    AlertCircle,
    Eye,
    EyeOff,
    AlertTriangle,
    Trash2,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { userService } from "../../services/user/user.service.js";
import { getUserInitials, resolveAvatarUrl } from "../../utils/avatarHelper.js";
import Cropper from "react-easy-crop";
import styles from "./ProfileModal.module.css";

const MAX_AVATAR_DIMENSION = 512;

/**
 * Creates a cropped (and safely downscaled <= 512px) image blob using canvas.
 */
const createCroppedImage = (imageSrc, pixelCrop, fileType) => {
    return new Promise((resolve, reject) => {
        const image = new Image();

        image.onload = () => {
            const canvas = document.createElement("canvas");
            const context = canvas.getContext("2d");

            if (!context) {
                reject(new Error("Could not create image canvas."));
                return;
            }

            const maxSide = Math.max(pixelCrop.width, pixelCrop.height, 1);
            const scale =
                maxSide > MAX_AVATAR_DIMENSION
                    ? MAX_AVATAR_DIMENSION / maxSide
                    : 1;

            canvas.width = Math.max(1, Math.round(pixelCrop.width * scale));
            canvas.height = Math.max(1, Math.round(pixelCrop.height * scale));

            context.drawImage(
                image,
                pixelCrop.x,
                pixelCrop.y,
                pixelCrop.width,
                pixelCrop.height,
                0,
                0,
                canvas.width,
                canvas.height,
            );

            const outputType =
                fileType === "image/webp" || fileType === "image/png"
                    ? fileType
                    : "image/jpeg";

            canvas.toBlob(
                (blob) => {
                    if (blob) {
                        resolve(blob);
                    } else {
                        reject(new Error("Could not crop image."));
                    }
                },
                outputType,
                0.9,
            );
        };

        image.onerror = () => reject(new Error("Could not load image."));
        image.src = imageSrc;
    });
};

export default function ProfileModal({
    user,
    onClose,
    onUpdate,
    onDeleteError,
    initialTab = "profile",
}) {
    const { logout } = useAuth();
    const [activeTab, setActiveTab] = useState(
        initialTab === "delete" ? "delete" : "profile",
    );

    // Profile fields
    const [firstName, setFirstName] = useState(user?.firstName || "");
    const [lastName, setLastName] = useState(user?.lastName || "");
    const [bio, setBio] = useState(user?.bio || "");

    // Crop fields
    const [cropImage, setCropImage] = useState(null);
    const [crop, setCrop] = useState({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
    const [isCropOpen, setIsCropOpen] = useState(false);
    const [cropFileType, setCropFileType] = useState("image/jpeg");

    // Delete account confirmation fields
    const [deletePassword, setDeletePassword] = useState("");
    const [showDeletePassword, setShowDeletePassword] = useState(false);

    // Avatar fields
    const [avatarPreview, setAvatarPreview] = useState(user?.avatar || null);
    const [avatarFile, setAvatarFile] = useState(null);
    const [avatarError, setAvatarError] = useState("");
    const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);
    const fileInputRef = useRef(null);

    // Status
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState("");
    const [error, setError] = useState("");

    const MAX_MB = 5;

    // Cancel cropping
    const handleCropCancel = useCallback(() => {
        if (cropImage) {
            URL.revokeObjectURL(cropImage);
        }

        setCropImage(null);
        setCroppedAreaPixels(null);
        setIsCropOpen(false);
        setAvatarError("");
    }, [cropImage]);

    // Close on Escape
    useEffect(() => {
        const onKey = (e) => {
            if (e.key === "Escape") {
                if (isCropOpen) {
                    handleCropCancel();
                } else {
                    onClose();
                }
            }
        };

        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose, isCropOpen, handleCropCancel]);

    // Prevent body scrolling while modal is open
    useEffect(() => {
        document.body.style.overflow = "hidden";

        return () => {
            document.body.style.overflow = "";
        };
    }, []);

    const clearStatus = () => {
        setSuccess("");
        setError("");
    };

    // Select avatar image
    const handleAvatarChange = (e) => {
        const file = e.target.files?.[0];

        if (!file) return;

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif",
        ];

        if (!allowedTypes.includes(file.type)) {
            setAvatarError("Please select a JPG, PNG, WebP, or GIF image.");
            e.target.value = "";
            return;
        }

        if (file.size > MAX_MB * 1024 * 1024) {
            setAvatarError(`Image must not exceed ${MAX_MB} MB.`);
            e.target.value = "";
            return;
        }

        setAvatarError("");
        clearStatus();

        const imageUrl = URL.createObjectURL(file);

        setCropFileType(file.type);
        setCropImage(imageUrl);
        setCrop({ x: 0, y: 0 });
        setZoom(1);
        setCroppedAreaPixels(null);
        setIsCropOpen(true);

        e.target.value = "";
    };

    // Crop completion
    const handleCropComplete = (_, croppedPixels) => {
        setCroppedAreaPixels(croppedPixels);
    };

    // Save cropped image
    const handleCropSave = async () => {
        if (!cropImage || !croppedAreaPixels) {
            setAvatarError("Please wait for the image crop to finish.");
            return;
        }

        try {
            const croppedBlob = await createCroppedImage(
                cropImage,
                croppedAreaPixels,
                cropFileType,
            );

            const outputType =
                croppedBlob.type ||
                (cropFileType === "image/webp" || cropFileType === "image/png"
                    ? cropFileType
                    : "image/jpeg");
            const extension =
                outputType === "image/png"
                    ? "png"
                    : outputType === "image/webp"
                      ? "webp"
                      : "jpg";

            const croppedFile = new File(
                [croppedBlob],
                `avatar-${Date.now()}.${extension}`,
                { type: outputType },
            );

            if (croppedFile.size > MAX_MB * 1024 * 1024) {
                setAvatarError(`Cropped image must not exceed ${MAX_MB} MB.`);
                return;
            }

            if (avatarPreview?.startsWith("blob:")) {
                URL.revokeObjectURL(avatarPreview);
            }
            setAvatarFile(croppedFile);

            setAvatarPreview(URL.createObjectURL(croppedFile));

            setAvatarError("");
            setIsCropOpen(false);

            URL.revokeObjectURL(cropImage);
            setCropImage(null);
            setCroppedAreaPixels(null);
        } catch (err) {
            console.error("Image cropping failed:", err);
            setAvatarError("Could not crop this image. Please try another.");
        }
    };

    // Upload avatar
    const handleAvatarUpload = async () => {
        if (!avatarFile) return;

        clearStatus();
        setLoading(true);

        try {
            const updatedUser = await userService.updateAvatar(avatarFile);

            if (updatedUser?.avatar) {
                if (avatarPreview?.startsWith("blob:")) {
                    URL.revokeObjectURL(avatarPreview);
                }
                setAvatarPreview(updatedUser.avatar);
                setFailedAvatarUrl(null);
            }

            onUpdate(updatedUser);

            setAvatarFile(null);
            setAvatarError("");
            setError("");
            setSuccess("Profile picture updated!");
        } catch (err) {
            setError(
                err.response?.data?.msg ||
                    err.response?.data?.message ||
                    err.message ||
                    "Failed to upload avatar.",
            );
        } finally {
            setLoading(false);
        }
    };

    // Save profile information

    const handleProfileSave = async (e) => {
        e.preventDefault();
        clearStatus();

        if (!firstName.trim() || !lastName.trim()) {
            setError("First name and last name are required.");
            return;
        }

        setLoading(true);

        try {
            let updatedUser = await userService.updateProfile({
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                bio: bio.trim(),
            });

            // Upload the selected photo if one is waiting.
            if (avatarFile) {
                updatedUser = await userService.updateAvatar(avatarFile);
                if (updatedUser?.avatar) {
                    if (avatarPreview?.startsWith("blob:")) {
                        URL.revokeObjectURL(avatarPreview);
                    }
                    setAvatarPreview(updatedUser.avatar);
                    setFailedAvatarUrl(null);
                }
                setAvatarFile(null);
                setAvatarError("");
            }

            onUpdate(updatedUser);
            setSuccess("Profile updated successfully!");
        } catch (err) {
            setError(
                err.response?.data?.msg ||
                    err.response?.data?.message ||
                    err.message ||
                    "Failed to update profile.",
            );
        } finally {
            setLoading(false);
        }
    };

    // Validate current password and permanently delete account
    const handleDeleteAccount = async (submitEvent) => {
        submitEvent.preventDefault();
        clearStatus();

        if (!deletePassword) {
            setError("Please enter your current password to verify account deletion.");
            return;
        }

        setLoading(true);

        try {
            await userService.deleteAccount(deletePassword);
            onClose();
            logout();
        } catch (requestError) {
            const deleteErrorMessage =
                requestError.response?.data?.msg ||
                requestError.response?.data?.message ||
                requestError.message ||
                "Could not delete account. Please check your password.";

            // Dismiss the delete account modal and surface the existing error banner on the parent view
            if (onDeleteError) {
                onDeleteError(deleteErrorMessage);
                onClose();
            } else {
                setError(deleteErrorMessage);
            }
        } finally {
            setLoading(false);
        }
    };

    const avatarSrc = resolveAvatarUrl(avatarPreview);
    const showAvatarImage = Boolean(avatarSrc) && failedAvatarUrl !== avatarSrc;

    return (
        <div
            className={styles.overlay}
            onClick={() => {
                if (isCropOpen) {
                    handleCropCancel();
                } else {
                    onClose();
                }
            }}
        >
            <div
                className={styles.modal}
                role="dialog"
                aria-modal="true"
                aria-label="Edit profile"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className={styles.modal__header}>
                    <h2 className={styles.modal__title}>Edit Profile</h2>

                    <button
                        type="button"
                        className={styles.modal__close}
                        onClick={onClose}
                        aria-label="Close profile editor"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Modal body */}
                <div className={styles.modal__body}>
                    {/* Avatar section (hidden on Delete Account tab so warning & password input fit cleanly) */}
                    {activeTab !== "delete" && (
                        <div className={styles.modal__avatar}>
                        <div className={styles["modal__avatar-wrap"]}>
                            {showAvatarImage ? (
                                <img
                                    src={avatarSrc}
                                    alt="Profile picture"
                                    referrerPolicy="no-referrer"
                                    onError={() => setFailedAvatarUrl(avatarSrc)}
                                />
                            ) : (
                                <div className={styles["modal__avatar-initials"]}>
                                    {getUserInitials(user)}
                                </div>
                            )}

                            <button
                                type="button"
                                className={styles["modal__avatar-btn"]}
                                onClick={() => fileInputRef.current?.click()}
                                aria-label="Change profile picture"
                            >
                                <Camera size={15} />
                            </button>

                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/gif"
                                className={styles.hidden}
                                onChange={handleAvatarChange}
                            />
                        </div>

                        <div className={styles["modal__avatar-actions"]}>
                            {avatarFile ? (
                                <button
                                    type="button"
                                    className={styles["modal__avatar-save"]}
                                    onClick={handleAvatarUpload}
                                    disabled={loading}
                                >
                                    {loading ? "Uploading…" : "Save photo"}
                                </button>
                            ) : (
                                <p className={styles["modal__avatar-hint"]}>
                                    Click the camera icon to change · max{" "}
                                    {MAX_MB} MB
                                </p>
                            )}

                            {avatarError && (
                                <p className={styles["modal__avatar-error"]}>
                                    <AlertCircle size={13} />
                                    {avatarError}
                                </p>
                            )}
                        </div>
                    </div>
                    )}

                    {/* Tabs */}
                    <div className={styles.modal__tabs} role="tablist">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === "profile"}
                            className={`${styles.modal__tab} ${
                                activeTab === "profile"
                                    ? styles["modal__tab--active"]
                                    : ""
                            }`}
                            onClick={() => {
                                setActiveTab("profile");
                                clearStatus();
                            }}
                        >
                            <User size={14} />
                            Profile
                        </button>

                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === "delete"}
                            className={`${styles.modal__tab} ${
                                activeTab === "delete"
                                    ? styles["modal__tab--dangerActive"]
                                    : styles["modal__tab--danger"]
                            }`}
                            onClick={() => {
                                setActiveTab("delete");
                                clearStatus();
                            }}
                        >
                            <Trash2 size={14} />
                            Delete Account
                        </button>
                    </div>

                    {/* Status messages */}
                    {success && (
                        <div className={styles["modal__status--success"]}>
                            <Check size={14} />
                            {success}
                        </div>
                    )}

                    {error && (
                        <div className={styles["modal__status--error"]}>
                            <AlertCircle size={14} />
                            {error}
                        </div>
                    )}

                    {/* Profile tab */}
                    {activeTab === "profile" && (
                        <form
                            className={styles.modal__form}
                            onSubmit={handleProfileSave}
                        >
                            <div className={styles.modal__grid}>
                                <div className={styles.modal__row}>
                                    <label
                                        className={styles.modal__label}
                                        htmlFor="pf-firstName"
                                    >
                                        First name
                                    </label>

                                    <input
                                        id="pf-firstName"
                                        type="text"
                                        className={styles.modal__input}
                                        value={firstName}
                                        onChange={(e) =>
                                            setFirstName(e.target.value)
                                        }
                                        autoComplete="given-name"
                                        placeholder="First name"
                                    />
                                </div>

                                <div className={styles.modal__row}>
                                    <label
                                        className={styles.modal__label}
                                        htmlFor="pf-lastName"
                                    >
                                        Last name
                                    </label>

                                    <input
                                        id="pf-lastName"
                                        type="text"
                                        className={styles.modal__input}
                                        value={lastName}
                                        onChange={(e) =>
                                            setLastName(e.target.value)
                                        }
                                        autoComplete="family-name"
                                        placeholder="Last name"
                                    />
                                </div>
                            </div>

                            <div className={styles.modal__row}>
                                <label
                                    className={styles.modal__label}
                                    htmlFor="pf-bio"
                                >
                                    Bio{" "}
                                    <span
                                        className={styles["modal__label-hint"]}
                                    >
                                        (visible to others · optional)
                                    </span>
                                </label>

                                <textarea
                                    id="pf-bio"
                                    className={styles.modal__textarea}
                                    value={bio}
                                    onChange={(e) => setBio(e.target.value)}
                                    placeholder="Tell the community a little about yourself…"
                                    rows={3}
                                    maxLength={300}
                                />

                                <p className={styles["modal__char-count"]}>
                                    {bio.length}/300
                                </p>
                            </div>

                            <div className={styles.modal__row}>
                                <label className={styles.modal__label}>
                                    Email
                                </label>

                                <input
                                    type="email"
                                    className={`${styles.modal__input} ${styles["modal__input--readonly"]}`}
                                    value={user?.email || ""}
                                    readOnly
                                    tabIndex={-1}
                                />

                                <p className={styles["modal__field-note"]}>
                                    Email cannot be changed.
                                </p>
                            </div>

                            <div className={styles.modal__actions}>
                                <button
                                    type="button"
                                    className={styles.modal__cancel}
                                    onClick={onClose}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className={styles.modal__submit}
                                    disabled={loading}
                                >
                                    {loading ? "Saving…" : "Save changes"}
                                </button>
                            </div>
                        </form>
                    )}

                    {/* Delete Account (Danger Zone) tab: warning banner and password verification */}
                    {activeTab === "delete" && (
                        <form
                            className={styles.modal__form}
                            onSubmit={handleDeleteAccount}
                        >
                            {/* Styled warning banner explaining permanent data removal */}
                            <div
                                className={styles.dangerWarningCard}
                                role="region"
                                aria-label="Account deletion warning"
                            >
                                <div className={styles.dangerWarningHeader}>
                                    <AlertTriangle size={18} />
                                    <strong>Permanent Account Deletion</strong>
                                </div>
                                <p className={styles.dangerWarningText}>
                                    Deleting your account will immediately and
                                    permanently remove:
                                </p>
                                <ul className={styles.dangerWarningList}>
                                    <li>Your profile, avatar, bio, and reputation points</li>
                                    <li>All questions, answers, and follow-up comments you posted</li>
                                    <li>Your saved threads and private Knowledge Base PDF uploads</li>
                                </ul>
                                <p className={styles.dangerWarningFooter}>
                                    This action cannot be undone.
                                </p>
                            </div>

                            {/* Password verification field required before deleting account */}
                            <div className={styles.modal__row}>
                                <label
                                    className={styles.modal__label}
                                    htmlFor="pf-delete-pw"
                                >
                                    Enter your password to confirm
                                </label>
                                <div className={styles["modal__input-wrap"]}>
                                    <input
                                        id="pf-delete-pw"
                                        type={
                                            showDeletePassword
                                                ? "text"
                                                : "password"
                                        }
                                        className={styles.modal__input}
                                        value={deletePassword}
                                        onChange={(inputEvent) =>
                                            setDeletePassword(inputEvent.target.value)
                                        }
                                        placeholder="Enter your current password"
                                        autoComplete="current-password"
                                        autoFocus
                                        required
                                    />
                                    <button
                                        type="button"
                                        className={styles["modal__pw-toggle"]}
                                        onClick={() =>
                                            setShowDeletePassword(
                                                (previousVisibility) =>
                                                    !previousVisibility,
                                            )
                                        }
                                        aria-label={
                                            showDeletePassword ? "Hide" : "Show"
                                        }
                                    >
                                        {showDeletePassword ? (
                                            <EyeOff size={15} />
                                        ) : (
                                            <Eye size={15} />
                                        )}
                                    </button>
                                </div>
                            </div>

                            <div className={styles.modal__actions}>
                                <button
                                    type="button"
                                    className={styles.modal__cancel}
                                    onClick={onClose}
                                    disabled={loading}
                                >
                                    Keep My Account
                                </button>

                                <button
                                    type="submit"
                                    className={styles.modal__dangerSubmit}
                                    disabled={loading || !deletePassword}
                                >
                                    <Trash2 size={14} />
                                    <span>
                                        {loading
                                            ? "Deleting..."
                                            : "Permanently Delete"}
                                    </span>
                                </button>
                            </div>
                        </form>
                    )}
                </div>

                {/* Crop dialog - outside the forms */}
                {isCropOpen && cropImage && (
                    <div className={styles.cropOverlay}>
                        <div
                            className={styles.cropDialog}
                            onClick={(e) => e.stopPropagation()}
                        >
                            <h3>Crop your profile picture</h3>

                            <div className={styles.cropContainer}>
                                <Cropper
                                    image={cropImage}
                                    crop={crop}
                                    zoom={zoom}
                                    minZoom={1}
                                    maxZoom={3}
                                    aspect={1}
                                    cropShape="rect"
                                    showGrid={true}
                                    onCropChange={setCrop}
                                    onZoomChange={setZoom}
                                    onCropComplete={handleCropComplete}
                                />
                            </div>

                            {avatarError && (
                                <p className={styles["modal__avatar-error"]}>
                                    <AlertCircle size={13} />
                                    {avatarError}
                                </p>
                            )}

                            <div className={styles.cropActions}>
                                <button
                                    type="button"
                                    onClick={handleCropCancel}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="button"
                                    onClick={handleCropSave}
                                    disabled={!croppedAreaPixels}
                                >
                                    Crop & Continue
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
