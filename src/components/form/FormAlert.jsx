import styles from './FormAlert.module.css';

/**
 * A form-level error (e.g. the server refused), announced at once by screen readers.
 * Renders nothing without a message.
 * @param {{ children?: import('react').ReactNode }} props - the translated message
 * @returns {JSX.Element | null} the alert
 */
export default function FormAlert({ children }) {
  if (!children) return null;
  return (
    <p className={styles.alert} role="alert">
      {children}
    </p>
  );
}
