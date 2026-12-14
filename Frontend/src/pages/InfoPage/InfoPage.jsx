import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Mail, Phone, Globe, Send } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import Navbar from "../../components/Navbar/Navbar.jsx";
import ThemeToggle from "../../components/ThemeToggle/ThemeToggle";
import { setAppMainTarget } from "../../components/Layout/appMainSlot.js";
import evangadiForumLogo from "../../assets/Logo.png";
import { INFO_PAGES, INFO_TABS } from "./infoContent";
import styles from "./InfoPage.module.css";

/**
 * Clean, open editorial document page shared by
 * /about, /privacy, /terms, and /contact.
 */
export default function InfoPage({ page = "about" }) {
  const navigate = useNavigate();
  const { user, isAuthenticated, logout, updateUser } = useAuth();
  const data = INFO_PAGES[page] || INFO_PAGES.about;

  const defaultName = [user?.firstName, user?.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();

  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(user?.email || "");
  const [topic, setTopic] = useState("General Question");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [sentEmail, setSentEmail] = useState("");

  const resolvedName = name || defaultName;
  const resolvedEmail = email || user?.email || "";

  const handleQuickSend = async (event) => {
    event.preventDefault();
    setErrorMsg("");
    setSentEmail("");

    const trimmedName = resolvedName.trim();
    const trimmedEmail = resolvedEmail.trim();
    const trimmedMessage = message.trim();

    if (trimmedName.length < 2) {
      setErrorMsg("Please enter your name (at least 2 characters).");
      return;
    }
    if (!trimmedEmail) {
      setErrorMsg("Please enter a valid email address so we can reply.");
      return;
    }
    if (trimmedMessage.length < 10) {
      setErrorMsg("Please write a message of at least 10 characters.");
      return;
    }

    try {
      setSending(true);
      const response = await fetch(
        "https://formsubmit.co/ajax/solomontareke41@gmail.com",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            name: trimmedName,
            email: trimmedEmail,
            _cc: "senaittamira@gmail.com",
            _replyto: trimmedEmail,
            _subject: subject.trim()
              ? `Evangadi Forum · ${topic} — ${subject.trim()}`
              : `Evangadi Forum · ${topic} — Support Inquiry`,
            _template: "table",
            _captcha: "false",
            topic,
            subject: subject.trim() || "Support Inquiry",
            message: trimmedMessage,
          }),
        },
      );

      const result = await response.json().catch(() => ({}));
      const isSuccess =
        response.ok &&
        (result?.success === true || result?.success === "true");

      if (!isSuccess) {
        setErrorMsg(
          result?.message ||
            "Could not send your message right now. Please email solomontareke41@gmail.com directly.",
        );
        return;
      }

      setSentEmail(trimmedEmail);
      setSubject("");
      setMessage("");
    } catch {
      setErrorMsg(
        "Network error while sending. Please check your connection or email solomontareke41@gmail.com directly.",
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={styles.standaloneShell}>
      <div className={styles.stickyHeaderGroup}>
        {isAuthenticated ? (
          <Navbar
            showLogo
            hideSearch
            user={user}
            onLogout={logout}
            onUserUpdate={updateUser}
          />
        ) : (
          <header className={styles.standaloneNav}>
            <div className={styles.standaloneNavInner}>
              <Link
                to="/"
                className={styles.brandLink}
                aria-label="Evangadi Forum Home"
              >
                <img
                  src={evangadiForumLogo}
                  alt="Evangadi Forum"
                  className={styles.brandLogo}
                />
              </Link>

              <div className={styles.standaloneActions}>
                <ThemeToggle variant="icon" />
                <Link to="/auth" className={styles.primaryAction}>
                  Sign in
                </Link>
              </div>
            </div>
          </header>
        )}

        <div className={styles.subNavBar}>
          <div className={styles.topBar}>
            <button
              type="button"
              onClick={() => navigate(-1)}
              className={styles.backLink}
            >
              <ArrowLeft size={15} />
              <span>Back</span>
            </button>

            <nav className={styles.tabNav} aria-label="Information pages">
              {INFO_TABS.map((tab) => (
                <Link
                  key={tab.key}
                  to={tab.path}
                  className={`${styles.tabLink} ${
                    tab.key === page ? styles.tabLinkActive : ""
                  }`}
                >
                  {tab.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      </div>

      <main
        id="app-main-content"
        ref={setAppMainTarget}
        className={styles.standaloneMain}
      >
        <article className={styles.document}>
        <header className={styles.docHeader}>
          <p className={styles.eyebrow}>{data.eyebrow}</p>
          <h1 className={styles.title}>{data.title}</h1>
          <p className={styles.metaLine}>{data.meta}</p>
          <p className={styles.lead}>{data.lead}</p>
        </header>

        {page === "contact" ? (
          <div className={styles.contactSplit}>
            <div className={styles.contactInfoCol}>
              <div className={styles.channelList}>
                {data.channels.map((channel, index) => {
                  const Icon =
                    index === 0 ? Mail : index === 1 ? Phone : Globe;
                  return (
                    <div key={channel.label} className={styles.channelItem}>
                      <span className={styles.channelIcon} aria-hidden="true">
                        <Icon size={17} />
                      </span>
                      <div>
                        <span className={styles.channelLabel}>
                          {channel.label}
                        </span>
                        {channel.href ? (
                          <a href={channel.href} className={styles.channelLink}>
                            {channel.value}
                          </a>
                        ) : (
                          <p className={styles.channelValue}>{channel.value}</p>
                        )}
                        <p className={styles.channelNote}>{channel.note}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className={styles.proseBody}>
                {data.sections.map((section) => (
                  <section key={section.heading} className={styles.proseSection}>
                    <h2 className={styles.sectionHeading}>{section.heading}</h2>
                    {section.paragraphs.map((paragraph, idx) => (
                      <p key={idx} className={styles.paragraph}>
                        {paragraph}
                      </p>
                    ))}
                  </section>
                ))}
              </div>
            </div>

            <form onSubmit={handleQuickSend} className={styles.contactForm}>
              <h2 className={styles.formTitle}>Send a message</h2>
              <p className={styles.formSubtitle}>
                Send your inquiry directly to our support inbox and we will
                reply to your email address.
              </p>

              <label className={styles.fieldLabel}>
                <span>Your Name</span>
                <input
                  type="text"
                  value={resolvedName}
                  onChange={(e) => {
                    setName(e.target.value);
                    setErrorMsg("");
                    setSentEmail("");
                  }}
                  placeholder="Full name"
                  className={styles.fieldInput}
                  maxLength={100}
                  required
                />
              </label>

              <label className={styles.fieldLabel}>
                <span>Your Email</span>
                <input
                  type="email"
                  value={resolvedEmail}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setErrorMsg("");
                    setSentEmail("");
                  }}
                  placeholder="you@example.com"
                  className={styles.fieldInput}
                  required
                />
              </label>

              <label className={styles.fieldLabel}>
                <span>Topic</span>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className={styles.fieldInput}
                >
                  <option value="General Question">General Question</option>
                  <option value="Account & Access">Account & Access</option>
                  <option value="Bug Report">Bug Report</option>
                  <option value="Feature Feedback">Feature Feedback</option>
                </select>
              </label>

              <label className={styles.fieldLabel}>
                <span>Subject</span>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    setErrorMsg("");
                    setSentEmail("");
                  }}
                  placeholder="Brief summary of your inquiry"
                  className={styles.fieldInput}
                  maxLength={120}
                />
              </label>

              <label className={styles.fieldLabel}>
                <span>Message</span>
                <textarea
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    setErrorMsg("");
                    setSentEmail("");
                  }}
                  placeholder="Include your question, steps to reproduce, or helpful details..."
                  rows={6}
                  className={styles.fieldTextarea}
                  maxLength={1500}
                  required
                />
              </label>

              <button
                type="submit"
                className={styles.submitBtn}
                disabled={sending}
              >
                <Send size={14} />
                <span>{sending ? "Sending..." : "Send Message"}</span>
              </button>

              {errorMsg && (
                <p className={styles.errorNotice} role="alert">
                  {errorMsg}
                </p>
              )}

              {sentEmail && (
                <p className={styles.sentNotice} role="status">
                  Your message has been sent automatically! Our support team
                  will reply to <strong>{sentEmail}</strong>.
                </p>
              )}
            </form>
          </div>
        ) : (
          <div className={styles.proseBody}>
            {data.sections.map((section) => (
              <section key={section.heading} className={styles.proseSection}>
                <h2 className={styles.sectionHeading}>{section.heading}</h2>

                {section.paragraphs.map((paragraph, idx) => (
                  <p key={idx} className={styles.paragraph}>
                    {paragraph}
                  </p>
                ))}

                {Array.isArray(section.bullets) && (
                  <ul className={styles.bulletList}>
                    {section.bullets.map((bullet) => (
                      <li key={bullet.label} className={styles.bulletItem}>
                        <strong className={styles.bulletLabel}>
                          {bullet.label}:
                        </strong>{" "}
                        <span>{bullet.text}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        )}
        </article>
      </main>

      <footer className={styles.standaloneFooter}>
        <div className={styles.standaloneFooterInner}>
          <div className={styles.footerBranding}>
            <Link
              to={isAuthenticated ? "/dashboard" : "/"}
              className={styles.brandLink}
              aria-label="Evangadi Forum Home"
            >
              <img
                src={evangadiForumLogo}
                alt="Evangadi Forum"
                className={styles.footerLogo}
              />
            </Link>
            <p className={styles.footerTagline}>
              A practice space for technical Q&amp;A, peer feedback, and
              AI-assisted search, built for Evangadi learners and mentors.
            </p>
            <span className={styles.footerCopy}>
              © 2026 Evangadi Forum. For educational use.
            </span>
          </div>

          <nav className={styles.footerNav} aria-label="Footer links">
            {INFO_TABS.map((tab) => (
              <Link key={tab.key} to={tab.path} className={styles.footerLink}>
                {tab.label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
