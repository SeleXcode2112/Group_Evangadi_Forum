import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Calendar,
  CheckCircle2,
  Eye,
  Heart,
  HelpCircle,
  MessageSquare,
  Pencil,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { userService } from "../../services/user/user.service";
import ProfileModal from "../../components/ProfileModal/ProfileModal.jsx";
import { RoleBadge } from "../Admin/AdminUI.jsx";
import ForumLoader from "../../components/ForumLoader/ForumLoader.jsx";
import {
  MEMBER_PROFILE_PATH,
  getStoredSelectedMemberId,
  persistSelectedMemberId,
  timeAgo,
} from "../../lib/utils";
import styles from "./MemberProfile.module.css";

// Build two-letter fallback initials when a member has no profile photo
function getMemberInitials(member) {
  if (!member) return "U";

  const firstInitial = member.firstName?.trim()?.[0] || "";
  const lastInitial = member.lastName?.trim()?.[0] || "";
  const combinedInitials = `${firstInitial}${lastInitial}`.toUpperCase();

  return combinedInitials || "U";
}

// Format the user's registration timestamp into a readable join label
function formatJoinedDate(dateValue) {
  if (!dateValue) return "Cohort Member";

  const parsedDate = new Date(dateValue);
  if (Number.isNaN(parsedDate.getTime())) return "Cohort Member";

  return `Joined ${parsedDate.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  })}`;
}

export default function MemberProfile() {
  const { userId: paramUserId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user: currentUser, updateUser } = useAuth();

  const routeMemberId = location.state?.memberId;
  const targetMemberId =
    paramUserId ||
    routeMemberId ||
    getStoredSelectedMemberId() ||
    currentUser?.id;

  // Hide legacy /members/:userId URLs by replacing with /members/profile + router state
  useEffect(() => {
    if (paramUserId) {
      persistSelectedMemberId(paramUserId);
      navigate(MEMBER_PROFILE_PATH, {
        replace: true,
        state: { memberId: paramUserId },
      });
    } else if (routeMemberId) {
      persistSelectedMemberId(routeMemberId);
    }
  }, [paramUserId, routeMemberId, navigate]);

  // Member profile payload and page status state
  const [profileData, setProfileData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [hasAvatarLoadError, setHasAvatarLoadError] = useState(false);

  // Activity tab switcher and profile settings modal state
  const [activeActivityTab, setActiveActivityTab] = useState("questions");
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [profileModalTab, setProfileModalTab] = useState("profile");
  const [deleteAccountError, setDeleteAccountError] = useState("");

  // Fetch the member's public profile, contribution counts, and recent posts
  useEffect(() => {
    if (!targetMemberId) return undefined;

    let isCancelled = false;

    const timerId = setTimeout(async () => {
      try {
        setIsLoading(true);
        setErrorMessage("");
        setHasAvatarLoadError(false);

        const memberProfileData =
          await userService.getMemberProfile(targetMemberId);
        if (!isCancelled) {
          setProfileData(memberProfileData);
        }
      } catch (requestError) {
        if (!isCancelled) {
          setErrorMessage(
            requestError?.response?.data?.message ||
              requestError?.response?.data?.msg ||
              "Could not load member profile.",
          );
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }, 0);

    return () => {
      isCancelled = true;
      clearTimeout(timerId);
    };
  }, [targetMemberId]);

  // Missing target member fallback
  if (!targetMemberId) {
    return (
      <div className={styles.page}>
        <div className={`${styles.stateCard} ${styles.stateError}`}>
          <p>Member not found.</p>
          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className={styles.backBtn}
          >
            <ArrowLeft size={16} />
            Back to Forum
          </button>
        </div>
      </div>
    );
  }

  // Loading state while waiting for API response
  if (isLoading) {
    return (
      <ForumLoader variant="content" label="Loading member portfolio..." />
    );
  }

  // Error or missing member fallback
  if (errorMessage || !profileData) {
    return (
      <div className={styles.page}>
        <div className={`${styles.stateCard} ${styles.stateError}`}>
          <p>{errorMessage || "Member not found."}</p>
          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className={styles.backBtn}
          >
            <ArrowLeft size={16} />
            Back to Forum
          </button>
        </div>
      </div>
    );
  }

  const {
    member,
    stats,
    topTopics = [],
    questions = [],
    answers = [],
  } = profileData;
  const isOwnProfile = Number(currentUser?.id) === Number(member.id);
  const memberRole = member.role || (isOwnProfile ? currentUser?.role : "user");
  const defaultRoleBio =
    memberRole === "super_admin"
      ? "Evangadi Forum Super Admin."
      : memberRole === "moderator"
        ? "Evangadi Forum Moderator."
        : "Evangadi Forum learner & contributor.";

  // Keep hero profile summary synchronized immediately after saving changes in ProfileModal
  const handleProfileUpdated = (updatedUser) => {
    updateUser(updatedUser);
    setProfileData((previousProfile) => {
      if (!previousProfile) return previousProfile;

      const updatedFullName =
        `${updatedUser.firstName || ""} ${updatedUser.lastName || ""}`.trim();

      return {
        ...previousProfile,
        member: {
          ...previousProfile.member,
          firstName: updatedUser.firstName,
          lastName: updatedUser.lastName,
          fullName: updatedFullName,
          bio: updatedUser.bio || "",
          avatar: updatedUser.avatar || previousProfile.member.avatar,
        },
      };
    });
  };

  return (
    <div className={styles.page}>
      {/* Top navigation bar: previous page & main forum feed */}
      <div className={styles.topBar}>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className={styles.backLink}
        >
          <ArrowLeft size={16} />
          <span>Back</span>
        </button>

        <Link to="/dashboard" className={styles.feedLink}>
          Browse All Questions
        </Link>
      </div>

      {/* Inline error banner shown if account deletion fails (e.g. incorrect password) */}
      {deleteAccountError && (
        <div className={styles.deleteErrorBanner} role="alert">
          <div className={styles.deleteErrorContent}>
            <AlertCircle size={17} />
            <span>{deleteAccountError}</span>
          </div>
          <button
            type="button"
            onClick={() => setDeleteAccountError("")}
            className={styles.deleteErrorClose}
            aria-label="Dismiss error message"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Hero identity card: avatar, name, bio, active topics, and owner actions */}
      <section className={styles.heroCard}>
        <div className={styles.heroIdentity}>
          <div className={styles.avatarCircle}>
            {member.avatar && !hasAvatarLoadError ? (
              <img
                src={member.avatar}
                alt={member.fullName}
                className={styles.avatarImg}
                onError={() => setHasAvatarLoadError(true)}
                referrerPolicy="no-referrer"
              />
            ) : (
              <span>{getMemberInitials(member)}</span>
            )}
          </div>

          <div className={styles.heroInfo}>
            <div className={styles.nameRow}>
              <h1 className={styles.memberName}>{member.fullName}</h1>
              {(memberRole === "super_admin" || memberRole === "moderator") && (
                <RoleBadge role={memberRole} />
              )}
            </div>

            <p className={styles.memberBio}>
              {member.bio || defaultRoleBio}
            </p>

            <div className={styles.metaRow}>
              <span className={styles.metaItem}>
                <Calendar size={14} />
                {formatJoinedDate(member.joinedAt)}
              </span>
              <span className={styles.metaItem}>
                <MessageSquare size={14} />
                {stats.commentsPosted} follow-up replies
              </span>
            </div>

            {topTopics.length > 0 && (
              <div className={styles.topicsRow} aria-label="Frequent topics">
                <span className={styles.topicsLabel}>
                  <Sparkles size={13} />
                  Active Topics:
                </span>
                {topTopics.map((topic) => (
                  <Link
                    key={topic.name}
                    to={`/dashboard?q=${encodeURIComponent(topic.name)}`}
                    className={styles.topicChip}
                    title={`Search questions about ${topic.name}`}
                  >
                    {topic.name}
                    <span className={styles.topicCount}>{topic.count}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Owner-only actions to edit profile details or delete account */}
        {isOwnProfile && (
          <div className={styles.heroActions}>
            <button
              type="button"
              onClick={() => {
                setProfileModalTab("profile");
                setIsProfileModalOpen(true);
              }}
              className={styles.editProfileBtn}
            >
              <Pencil size={15} />
              <span>Edit Profile</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDeleteAccountError("");
                setProfileModalTab("delete");
                setIsProfileModalOpen(true);
              }}
              className={styles.deleteAccountBtn}
            >
              <Trash2 size={15} />
              <span>Delete Account</span>
            </button>
          </div>
        )}
      </section>

      {/* Contribution summary KPI cards */}
      <section
        className={styles.kpiGrid}
        aria-label="Member contribution metrics"
      >
        <div className={styles.kpiCard}>
          <div className={styles.kpiIconOrange}>
            <Award size={18} />
          </div>
          <div>
            <span className={styles.kpiLabel}>Reputation</span>
            <strong className={styles.kpiValue}>
              {stats.reputation.toLocaleString()} pts
            </strong>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiIconGreen}>
            <CheckCircle2 size={18} />
          </div>
          <div>
            <span className={styles.kpiLabel}>Accepted Solutions</span>
            <strong className={styles.kpiValue}>
              {stats.acceptedSolutions.toLocaleString()}
            </strong>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiIconBlue}>
            <HelpCircle size={18} />
          </div>
          <div>
            <span className={styles.kpiLabel}>Questions Asked</span>
            <strong className={styles.kpiValue}>
              {stats.questionsAsked.toLocaleString()}
            </strong>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiIconRose}>
            <Heart size={18} />
          </div>
          <div>
            <span className={styles.kpiLabel}>Likes Received</span>
            <strong className={styles.kpiValue}>
              {stats.likesReceived.toLocaleString()}
            </strong>
          </div>
        </div>
      </section>

      {/* Tabbed activity history: Questions Asked vs Answers & Solutions */}
      <section className={styles.activityCard}>
        <div
          className={styles.tabsHeader}
          role="tablist"
          aria-label="Member activity"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeActivityTab === "questions"}
            onClick={() => setActiveActivityTab("questions")}
            className={`${styles.tabBtn} ${
              activeActivityTab === "questions" ? styles.tabBtnActive : ""
            }`}
          >
            Questions Asked ({stats.questionsAsked})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeActivityTab === "answers"}
            onClick={() => setActiveActivityTab("answers")}
            className={`${styles.tabBtn} ${
              activeActivityTab === "answers" ? styles.tabBtnActive : ""
            }`}
          >
            Answers & Solutions ({stats.answersPosted})
          </button>
        </div>

        {activeActivityTab === "questions" ? (
          questions.length === 0 ? (
            <p className={styles.emptyMsg}>
              {member.firstName} has not asked any questions yet.
            </p>
          ) : (
            <div className={styles.activityList}>
              {questions.map((question) => (
                <Link
                  key={question.questionHash}
                  to={`/questions/${question.questionHash}`}
                  className={styles.activityItem}
                >
                  <div className={styles.itemTop}>
                    <h3 className={styles.itemTitle}>{question.title}</h3>
                    {question.hasAcceptedAnswer && (
                      <span className={styles.solvedPill}>
                        <CheckCircle2 size={12} />
                        Solved
                      </span>
                    )}
                  </div>

                  {question.preview && (
                    <p className={styles.itemPreview}>{question.preview}</p>
                  )}

                  <div className={styles.itemMeta}>
                    <span>
                      <MessageSquare size={13} /> {question.answerCount} answers
                    </span>
                    <span>
                      <Heart size={13} /> {question.likesCount} likes
                    </span>
                    <span>
                      <Eye size={13} /> {question.viewCount} views
                    </span>
                    <span>{timeAgo(question.createdAt)}</span>
                  </div>
                </Link>
              ))}
            </div>
          )
        ) : answers.length === 0 ? (
          <p className={styles.emptyMsg}>
            {member.firstName} has not posted any answers yet.
          </p>
        ) : (
          <div className={styles.activityList}>
            {answers.map((answer) => (
              <Link
                key={answer.id}
                to={`/questions/${answer.questionHash}`}
                className={styles.activityItem}
              >
                <div className={styles.itemTop}>
                  <h3 className={styles.itemTitle}>{answer.questionTitle}</h3>
                  {answer.isAccepted && (
                    <span className={styles.solvedPill}>
                      <CheckCircle2 size={12} />
                      Accepted Solution
                    </span>
                  )}
                </div>

                {answer.preview && (
                  <p className={styles.itemPreview}>{answer.preview}</p>
                )}

                <div className={styles.itemMeta}>
                  <span>
                    <Heart size={13} /> {answer.likesCount} likes
                  </span>
                  <span>Answered {timeAgo(answer.createdAt)}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Profile edit & permanent account deletion modal */}
      {isProfileModalOpen && (
        <ProfileModal
          user={currentUser}
          initialTab={profileModalTab}
          onClose={() => setIsProfileModalOpen(false)}
          onDeleteError={(message) => setDeleteAccountError(message)}
          onUpdate={handleProfileUpdated}
        />
      )}
    </div>
  );
}
