import { Check, Circle } from "lucide-react";
import { PASSWORD_REQUIREMENTS } from "../../utils/passwordValidator";
import styles from "./PasswordRequirements.module.css";

/**
 * Displays password validation criteria up front (before typing begins)
 * and updates each rule's status live as the user types.
 */
export default function PasswordRequirements({ password = "" }) {
  const hasInput = password.length > 0;

  return (
    <div
      className={styles.box}
      aria-live="polite"
      aria-label="Password requirements"
    >
      <p className={styles.heading}>Password requirements:</p>
      <ul className={styles.list}>
        {PASSWORD_REQUIREMENTS.map((rule) => {
          const met = hasInput && rule.test(password);
          const itemClass = met
            ? styles.itemMet
            : hasInput
              ? styles.itemPending
              : styles.item;

          return (
            <li key={rule.id} className={itemClass}>
              {met ? (
                <Check size={14} className={styles.iconMet} aria-hidden />
              ) : (
                <Circle size={12} className={styles.iconIdle} aria-hidden />
              )}
              <span>{rule.label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
