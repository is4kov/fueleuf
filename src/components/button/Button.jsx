import styles from './Button.module.css';

/** Look of a button: the main action, a secondary one, or a quiet text-style action. */
const VARIANTS = Object.freeze({ primary: 'primary', secondary: 'secondary', text: 'text' });

/**
 * The app's button. Defaults to `type="button"`, so only a real submit button submits a form.
 * @param {object} props
 * @param {'primary' | 'secondary' | 'text'} [props.variant='primary'] - look of the button
 * @param {'button' | 'submit'} [props.type='button'] - button type
 * @param {string} [props.className] - extra class for layout
 * @returns {JSX.Element} the button
 */
export default function Button({ variant = 'primary', type = 'button', className, ...props }) {
  const classes = [styles.button, styles[VARIANTS[variant]], className].filter(Boolean).join(' ');
  return <button className={classes} type={type} {...props} />;
}
