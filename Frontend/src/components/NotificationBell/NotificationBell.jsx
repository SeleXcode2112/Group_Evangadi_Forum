// ===== START by RG: notifications =====
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  BellOff,
  CheckCheck,
  MessageSquare,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  clearAllNotifications,
} from '../../services/notification/notification.service.js';
import styles from './NotificationBell.module.css';

const REFRESH_MS = 30000; // ask the server every 30 seconds

// "Just now", "5m ago", "2h ago", "3d ago"
const timeAgo = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
};

export default function NotificationBell() {
  const navigate = useNavigate();
  const wrapRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await getNotifications();
      setNotifications(data.notifications || []);
      setUnreadCount(Number(data.unreadCount || 0));
    } catch (error) {
      console.error('Could not load notifications:', error);
    }
  }, []);

  // Load now, then every 30 seconds. Skip when the tab is hidden.
  useEffect(() => {
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  // Close the list when the user clicks outside
  useEffect(() => {
    const onClickOutside = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) {
        setIsOpen(false);
        setConfirmClear(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const handleOpenNote = async (note) => {
    try {
      if (!note.isRead) {
        await markNotificationRead(note.id);
        setNotifications((prev) =>
          prev.map((n) => (n.id === note.id ? { ...n, isRead: true } : n)),
        );
        setUnreadCount((count) => Math.max(0, count - 1));
      }
    } catch (error) {
      console.error('Could not mark as read:', error);
    }
    setIsOpen(false);
    navigate(`/questions/${note.questionHash}`);
  };

  const handleReadAll = async () => {
    try {
      await markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (error) {
      console.error('Could not mark all as read:', error);
    }
  };

  const handleDelete = async (note) => {
    try {
      await deleteNotification(note.id);
      setNotifications((prev) => prev.filter((n) => n.id !== note.id));
      if (!note.isRead) setUnreadCount((count) => Math.max(0, count - 1));
    } catch (error) {
      console.error('Could not delete notification:', error);
    }
  };

  const handleClearAll = async () => {
    try {
      await clearAllNotifications();
      setNotifications([]);
      setUnreadCount(0);
    } catch (error) {
      console.error('Could not clear notifications:', error);
    }
    setConfirmClear(false);
  };

  return (
    <div className={styles.bell} ref={wrapRef}>
      <button
        type='button'
        className={`${styles.bell__button} ${
          isOpen ? styles['bell__button--open'] : ''
        }`}
        onClick={() => {
          setIsOpen((open) => !open);
          setConfirmClear(false);
        }}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={isOpen}
        title='Notifications'
      >
        <Bell size={22} strokeWidth={2.75} className={styles.bell__icon} />
        {unreadCount > 0 && (
          <span className={styles.bell__badge}>
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          className={styles.bell__panel}
          role='dialog'
          aria-label='Notifications'
        >
          <div className={styles.bell__header}>
            <div className={styles.bell__headerLeft}>
              <span className={styles.bell__title}>Notifications</span>
              {unreadCount > 0 && (
                <span className={styles.bell__pill}>{unreadCount} new</span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type='button'
                className={styles.bell__readAll}
                onClick={handleReadAll}
              >
                <CheckCheck size={14} />
                Mark all read
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className={styles.bell__empty}>
              <BellOff size={32} strokeWidth={1.75} />
              <p className={styles.bell__emptyTitle}>You are all caught up</p>
              <p className={styles.bell__emptyText}>
                New replies and likes will show up here.
              </p>
            </div>
          ) : (
            <ul className={styles.bell__list}>
              {notifications.map((note) => {
                const isLike = note.type === 'like';
                return (
                  <li
                    key={note.id}
                    className={`${styles.bell__row} ${
                      note.isRead ? '' : styles['bell__row--unread']
                    }`}
                  >
                    <button
                      type='button'
                      className={styles.bell__item}
                      onClick={() => handleOpenNote(note)}
                    >
                      <span
                        className={`${styles.bell__avatar} ${
                          isLike
                            ? styles['bell__avatar--like']
                            : styles['bell__avatar--reply']
                        }`}
                      >
                        {isLike ? (
                          <ThumbsUp size={16} />
                        ) : (
                          <MessageSquare size={16} />
                        )}
                      </span>
                      <span className={styles.bell__body}>
                        <span className={styles.bell__message}>
                          {note.message}
                        </span>
                        <span className={styles.bell__time}>
                          {isLike ? 'Like' : 'Reply'} · {timeAgo(note.createdAt)}
                        </span>
                      </span>
                      {!note.isRead && <span className={styles.bell__dot} />}
                    </button>
                    <button
                      type='button'
                      className={styles.bell__delete}
                      onClick={() => handleDelete(note)}
                      aria-label='Delete notification'
                      title='Delete'
                    >
                      <X size={16} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {notifications.length > 0 && (
            <div className={styles.bell__footer}>
              {confirmClear ? (
                <div className={styles.bell__confirm}>
                  <span className={styles.bell__confirmText}>
                    Delete all notifications?
                  </span>
                  <div className={styles.bell__confirmActions}>
                    <button
                      type='button'
                      className={styles.bell__confirmNo}
                      onClick={() => setConfirmClear(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type='button'
                      className={styles.bell__confirmYes}
                      onClick={handleClearAll}
                    >
                      Yes, clear
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type='button'
                  className={styles.bell__clearAll}
                  onClick={() => setConfirmClear(true)}
                >
                  <Trash2 size={14} />
                  Clear all
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
// ===== END by RG: notifications =====