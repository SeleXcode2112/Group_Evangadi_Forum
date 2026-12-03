import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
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
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { userService } from "../../services/user/user.service";
import ProfileModal from "../../components/ProfileModal/ProfileModal.jsx";
import { timeAgo } from "../../lib/utils";
import styles from "./MemberProfile.module.css";

function getInitials(member) {
  if (!member) return "U";
  const first = member.firstName?.trim()?.[0] || "";
  const last = member.lastName?.trim()?.[0] || "";
  return `${first}${last}`.toUpperCase() || "U";
}

function formatJoinedDate(dateValue) {
  if (!dateValue) return "Cohort Member";
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return "Cohort Member";
  return `Joined ${parsed.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  })}`;
}

export default function MemberProfile() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const { user: currentUser, updateUser } = useAuth();

  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("questions");
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [modalInitialTab, setModalInitialTab] = useState("profile");
  const [avatarFailed, setAvatarFailed] = useState(false);

  const loadProfile = async (idToFetch, isCancelled) => {
    try {
      setLoading(true);
      setError("");
      setAvatarFailed(false);
      const data = await userService.getMemberProfile(idToFetch);
      if (!isCancelled()) {
        setProfileData(data);
      }
    } catch (err) {
      if (!isCancelled()) {
        setError(
          err?.response?.data?.message ||
            err?.response?.data?.msg ||
            "Could not load member profile.",
        );
      }
    } finally {
      if (!isCancelled()) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      void loadProfile(userId, () => cancelled);
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userId]);

  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.stateCard}>Loading member portfolio...</div>
      </div>
    );
  }

  if (error || !profileData) {
    return (
      <div className={styles.page}>
        <div className={`${styles.stateCard} ${styles.stateError}`}>
          <p>{error || "Member not found."}</p>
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

  const { member, stats, topTopics = [], questions = [], answers = [] } = profileData;
  const isOwnProfile = Number(currentUser?.id) === Number(member.id);

  return (
    <div className={styles.page}>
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

      {/* Member Hero Card */}
      <section className={styles.heroCard}>
        <div className={styles.heroIdentity}>
          <div className={styles.avatarCircle}>
            {member.avatar && !avatarFailed ? (
              <img
                src={member.avatar}
                alt={member.fullName}
                className={styles.avatarImg}
                onError={() => setAvatarFailed(true)}
                referrerPolicy="no-referrer"
              />
            ) : (
              <span>{getInitials(member)}</span>
            )}
          </div>

          <div className={styles.heroInfo}>
            <div className={styles.nameRow}>
              <h1 className={styles.memberName}>{member.fullName}</h1>
              {isOwnProfile && <span className={styles.youBadge}>You</span>}
            </div>

            <p className={styles.memberBio}>
              {member.bio || "Evangadi Forum learner & contributor."}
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

        {isOwnProfile && (
          <div className={styles.heroActions}>
            <button
              type="button"
              onClick={() => {
                setModalInitialTab("profile");
                setEditModalOpen(true);
              }}
              className={styles.editProfileBtn}
            >
              <Pencil size={15} />
              <span>Edit Profile</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setModalInitialTab("delete");
                setEditModalOpen(true);
              }}
              className={styles.deleteAccountBtn}
            >
              <Trash2 size={15} />
              <span>Delete Account</span>
            </button>
          </div>
        )}
      </section>

      {/* Contribution KPI Grid */}
      <section className={styles.kpiGrid} aria-label="Member contribution metrics">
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

      {/* Activity Tabs */}
      <section className={styles.activityCard}>
        <div className={styles.tabsHeader} role="tablist" aria-label="Member activity">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "questions"}
            onClick={() => setActiveTab("questions")}
            className={`${styles.tabBtn} ${
              activeTab === "questions" ? styles.tabBtnActive : ""
            }`}
          >
            Questions Asked ({stats.questionsAsked})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "answers"}
            onClick={() => setActiveTab("answers")}
            className={`${styles.tabBtn} ${
              activeTab === "answers" ? styles.tabBtnActive : ""
            }`}
          >
            Answers & Solutions ({stats.answersPosted})
          </button>
        </div>

        {activeTab === "questions" ? (
          questions.length === 0 ? (
            <p className={styles.emptyMsg}>
              {member.firstName} has not asked any questions yet.
            </p>
          ) : (
            <div className={styles.activityList}>
              {questions.map((q) => (
                <Link
                  key={q.questionHash}
                  to={`/questions/${q.questionHash}`}
                  className={styles.activityItem}
                >
                  <div className={styles.itemTop}>
                    <h3 className={styles.itemTitle}>{q.title}</h3>
                    {q.hasAcceptedAnswer && (
                      <span className={styles.solvedPill}>
                        <CheckCircle2 size={12} />
                        Solved
                      </span>
                    )}
                  </div>

                  {q.preview && <p className={styles.itemPreview}>{q.preview}</p>}

                  <div className={styles.itemMeta}>
                    <span>
                      <MessageSquare size={13} /> {q.answerCount} answers
                    </span>
                    <span>
                      <Heart size={13} /> {q.likesCount} likes
                    </span>
                    <span>
                      <Eye size={13} /> {q.viewCount} views
                    </span>
                    <span>{timeAgo(q.createdAt)}</span>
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
            {answers.map((ans) => (
              <Link
                key={ans.id}
                to={`/questions/${ans.questionHash}`}
                className={styles.activityItem}
              >
                <div className={styles.itemTop}>
                  <h3 className={styles.itemTitle}>{ans.questionTitle}</h3>
                  {ans.isAccepted && (
                    <span className={styles.solvedPill}>
                      <CheckCircle2 size={12} />
                      Accepted Solution
                    </span>
                  )}
                </div>

                {ans.preview && <p className={styles.itemPreview}>{ans.preview}</p>}

                <div className={styles.itemMeta}>
                  <span>
                    <Heart size={13} /> {ans.likesCount} likes
                  </span>
                  <span>Answered {timeAgo(ans.createdAt)}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {editModalOpen && (
        <ProfileModal
          user={currentUser}
          initialTab={modalInitialTab}
          onClose={() => setEditModalOpen(false)}
          onUpdate={(updatedUser) => {
            updateUser(updatedUser);
            setProfileData((prev) =>
              prev
                ? {
                    ...prev,
                    member: {
                      ...prev.member,
                      firstName: updatedUser.firstName,
                      lastName: updatedUser.lastName,
                      fullName: `${updatedUser.firstName || ""} ${updatedUser.lastName || ""}`.trim(),
                      bio: updatedUser.bio || "",
                      avatar: updatedUser.avatar || prev.member.avatar,
                    },
                  }
                : prev,
            );
          }}
        />
      )}
    </div>
  );
}
