import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Mail, Phone, Globe, Send } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import ThemeToggle from "../../components/ThemeToggle/ThemeToggle";
import evangadiForumLogo from "../../assets/Logo.png";
import { INFO_PAGES, INFO_TABS } from "./infoContent";
import styles from "./InfoPage.module.css";

/**
 * Clean, open editorial document page shared by
 * /about, /privacy, /terms, and /contact.
 */
export default function InfoPage({ page = "about" }) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const standalone = !isAuthenticated;
  const data = INFO_PAGES[page] || INFO_PAGES.about;

  const [topic, setTopic] = useState("General Question");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sentNotice, setSentNotice] = useState(false);

  const handleQuickSend = (event) => {
    event.preventDefault();
    const finalSubject = subject.trim()
      ? `[${topic}] ${subject.trim()}`
      : `[${topic}] Evangadi Forum Inquiry`;
    const mailtoUrl = `mailto:solomontareke41@gmail.com?subject=${encodeURIComponent(
      finalSubject,
    )}&body=${encodeURIComponent(message.trim())}`;

    window.location.href = mailtoUrl;
    setSentNotice(true);
  };

  return (
    <div className={standalone ? styles.standaloneShell : styles.embeddedWrap}>
      {standalone && (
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

      <article className={styles.document}>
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
                Fill out a short note below to launch a pre-addressed email to
                our cohort support desk.
              </p>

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
                    setSentNotice(false);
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
                    setSentNotice(false);
                  }}
                  placeholder="Include your question, steps to reproduce, or helpful details..."
                  rows={6}
                  className={styles.fieldTextarea}
                  maxLength={1500}
                  required
                />
              </label>

              <button type="submit" className={styles.submitBtn}>
                <Send size={14} />
                <span>Compose Email</span>
              </button>

              {sentNotice && (
                <p className={styles.sentNotice} role="status">
                  Your email client was opened. If nothing appeared, email{" "}
                  <a href="mailto:solomontareke41@gmail.com">
                    solomontareke41@gmail.com
                  </a>{" "}
                  directly.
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

      {standalone && (
        <footer className={styles.standaloneFooter}>
          <span>© 2026 Evangadi Forum. For educational use.</span>
        </footer>
      )}
    </div>
  );
}
