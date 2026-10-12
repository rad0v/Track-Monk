import { useState, type RefObject } from 'react';
import { AccessibilityInfo, type TextInput, type View } from 'react-native';

import { haptic } from '@/motion/haptics';

import type { FieldError } from './AuthParts';

/**
 * Field-level errors for the auth forms. On a failed submit: Warning haptic
 * (moment 29); one error focuses its field, several move focus to the summary
 * at the top (section 9). Refs are owned by the screen and only read in handlers.
 */
export function useFormErrors<F extends string>(
  fields: Record<F, RefObject<TextInput | null>>,
  summaryRef: RefObject<View | null>,
) {
  const [errors, setErrors] = useState<Partial<Record<F, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const focus = (field: F) => fields[field].current?.focus();

  /** Shows the errors; returns true when the form is valid. */
  const check = (found: Partial<Record<F, string>>): boolean => {
    setErrors(found);
    setFormError(null);
    const keys = Object.keys(found) as F[];
    if (keys.length === 0) return true;
    haptic.warning();
    if (keys.length === 1) {
      focus(keys[0]!);
    } else {
      setTimeout(() => {
        if (summaryRef.current)
          AccessibilityInfo.sendAccessibilityEvent(summaryRef.current, 'focus');
      }, 50);
    }
    return false;
  };

  const active = (Object.keys(errors) as F[]).filter((f) => errors[f]);

  const summary = (labels: Record<F, string>): FieldError[] =>
    active.map((f) => ({ field: f, label: labels[f], message: errors[f]!, focus: () => focus(f) }));

  /** Error from the server, shown next to a field when it is about one. */
  const fail = (message: string, field?: F) => {
    haptic.warning();
    if (field && field in fields) {
      setErrors({ [field]: message } as Partial<Record<F, string>>);
      focus(field);
    } else {
      setFormError(message);
    }
  };

  const clear = (field: F) => {
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  return {
    errors,
    formError,
    setFormError,
    check,
    summary,
    fail,
    clear,
    focus,
    hasSummary: active.length > 1,
  };
}
