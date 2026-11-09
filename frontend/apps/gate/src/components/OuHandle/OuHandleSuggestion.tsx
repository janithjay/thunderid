// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import type {EmbeddedFlowComponent} from '@thunderid/react';
import {useEffect, useRef} from 'react';
import {hasOuHandleField, OU_HANDLE_FIELD, OU_NAME_FIELD} from './ouHandle';

interface OuHandleSuggestionProps {
  additionalData?: Record<string, unknown>;
  components: EmbeddedFlowComponent[];
  onChange: (name: string, value: string) => void;
  values: Record<string, string>;
}

/**
 * Puts a handle suggested by the server into the form. The form is cleared when the server returns the
 * prompt, and can be cleared after this has run, so the suggestion is applied again to an empty form.
 */
export default function OuHandleSuggestion({
  additionalData = undefined,
  components,
  onChange,
  values,
}: OuHandleSuggestionProps): null {
  const appliedRef = useRef<string>('');
  const suggestedHandle = additionalData?.suggestedOuHandle as string | undefined;
  const submittedName = (additionalData?.submittedOuName as string | undefined) ?? '';
  const isFormEmpty = !values[OU_HANDLE_FIELD] && !values[OU_NAME_FIELD];
  const hasHandleField = hasOuHandleField(components);

  useEffect(() => {
    if (!suggestedHandle || !hasHandleField) return;
    if (appliedRef.current === suggestedHandle && !isFormEmpty) return;

    appliedRef.current = suggestedHandle;
    onChange(OU_NAME_FIELD, submittedName);
    onChange(OU_HANDLE_FIELD, suggestedHandle);
  }, [suggestedHandle, submittedName, hasHandleField, isFormEmpty, onChange]);

  return null;
}
