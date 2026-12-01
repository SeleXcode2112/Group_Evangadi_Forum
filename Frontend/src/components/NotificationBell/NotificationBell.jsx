// ===== START by RG: notifications =====
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../../services/notification/notification.service.js';
import styles from './NotificationBell.module.css';

const REFRESH_MS = 30000; // ask the server every 30 seconds

export default function NotificationBell() {
  const navigate = useNavigate();
  const wrapRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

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

  const formatTime = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
  };

  return (
    <div className={styles.bell} ref={wrapRef}>
      <button
        type='button'
        className={styles.bell__button}
        onClick={() => setIsOpen((open) => !open)}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={isOpen}
      >
        <svg
          width='20'
          height='20'
          viewBox='0 0 24 24'
          fill='none'
          stroke='currentColor'
          strokeWidth='2'
          strokeLinecap='round'
          strokeLinejoin='round'
          aria-hidden='true'
        >
          <path d='M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9' />
          <path d='M13.73 21a2 2 0 0 1-3.46 0' />
        </svg>
        {unreadCount > 0 && (
          <span className={styles.bell__badge}>
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className={styles.bell__panel}>
          <div className={styles.bell__header}>
            <span className={styles.bell__title}>Notifications</span>
            {unreadCount > 0 && (
              <button
                type='button'
                className={styles.bell__readAll}
                onClick={handleReadAll}
              >
                Mark all read
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <p className={styles.bell__empty}>No notifications yet.</p>
          ) : (
            <ul className={styles.bell__list}>
              {notifications.map((note) => (
                <li key={note.id}>
                  <button
                    type='button'
                    className={`${styles.bell__item} ${
                      note.isRead ? '' : styles['bell__item--unread']
                    }`}
                    onClick={() => handleOpenNote(note)}
                  >
                    <span className={styles.bell__message}>{note.message}</span>
                    <span className={styles.bell__time}>
                      {formatTime(note.createdAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
// ===== END by RG: notifications =====