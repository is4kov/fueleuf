import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import Button from '../../components/button/Button.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import NameField from '../../components/form/NameField.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import { familyErrorKey } from '../../lib/family/familyErrorKey.js';
import styles from './SettingsPage.module.css';

/**
 * A name in Settings with a "Change" button that opens a field in its place, with Save and Cancel.
 * Focus goes to the field when it opens and back to the button when it closes.
 * @param {object} props
 * @param {string} props.label - what the name is (translated)
 * @param {string} props.value - the saved name
 * @param {import('zod').ZodType<string>} props.rules - a field of `lib/family/nameRules.js`
 * @param {number} props.maxLength - most characters the name may have
 * @param {string} [props.autoComplete='off'] - the field's `autocomplete`
 * @param {boolean} [props.canEdit=true] - false shows the name only
 * @param {(name: string) => Promise<void>} props.onSave - saves the cleaned name
 * @returns {JSX.Element} the name, or its form
 */
export default function EditableName({ canEdit = true, onSave, ...field }) {
  const { t } = useTranslation(NAMESPACES.SETTINGS);
  const [isEditing, setIsEditing] = useState(false);
  const changeRef = useRef(null);
  const wasEditing = useRef(false);
  const save = useMutation({ mutationFn: onSave, onSuccess: () => setIsEditing(false) });

  useEffect(() => {
    if (wasEditing.current && !isEditing) changeRef.current?.focus();
    wasEditing.current = isEditing;
  }, [isEditing]);

  const open = () => {
    save.reset();
    setIsEditing(true);
  };

  return (
    <div>
      {canEdit && isEditing ? (
        <NameForm {...field} save={save} onCancel={() => setIsEditing(false)} />
      ) : (
        <div className={styles.nameRow}>
          <dl className={styles.details}>
            <dt>{field.label}</dt>
            <dd>{field.value}</dd>
          </dl>
          {canEdit && (
            <Button
              ref={changeRef}
              variant="secondary"
              aria-label={t('name.changeLabel', { name: field.label })}
              onClick={open}
            >
              {t('name.change')}
            </Button>
          )}
        </div>
      )}
      {canEdit && <p role="status">{save.isSuccess && !isEditing && t('name.saved')}</p>}
    </div>
  );
}

/**
 * The open field. A failed save keeps it open with what was typed.
 * @param {object} props - the name's props of `EditableName`, and:
 * @param {import('@tanstack/react-query').UseMutationResult} props.save - saves the name
 * @param {() => void} props.onCancel - closes the field without saving
 * @returns {JSX.Element} the form
 */
function NameForm({ label, value, rules, maxLength, autoComplete = 'off', save, onCancel }) {
  const { t } = useTranslation(NAMESPACES.SETTINGS);
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(z.object({ name: rules })),
    defaultValues: { name: value },
  });

  useEffect(() => setFocus('name'), [setFocus]);

  return (
    <form
      className={styles.nameForm}
      noValidate
      onSubmit={handleSubmit(({ name }) => save.mutate(name))}
    >
      <NameField
        label={label}
        autoComplete={autoComplete}
        maxLength={maxLength}
        error={errors.name}
        {...register('name')}
      />
      <FormAlert>{save.error && t(`common:${familyErrorKey(save.error)}`)}</FormAlert>
      <div className={styles.nameActions}>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? t('name.saving') : t('name.save')}
        </Button>
        <Button variant="secondary" disabled={save.isPending} onClick={onCancel}>
          {t('common:actions.cancel')}
        </Button>
      </div>
    </form>
  );
}
