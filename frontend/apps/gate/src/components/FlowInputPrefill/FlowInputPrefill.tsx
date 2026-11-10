// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import type {EmbeddedFlowComponent} from '@thunderid/react';
import {useEffect, useRef} from 'react';

interface FlowInputPrefillProps {
  components: EmbeddedFlowComponent[];
  onChange: (name: string, value: string) => void;
  values: Record<string, string>;
}

function collectPrefilledInputs(components: EmbeddedFlowComponent[]): Record<string, string> {
  const prefilled: Record<string, string> = {};
  const walk = (items: EmbeddedFlowComponent[]): void => {
    items.forEach((component) => {
      const {ref, value, components: children} = component as EmbeddedFlowComponent & {value?: unknown};
      if (typeof ref === 'string' && ref && typeof value === 'string' && value) prefilled[ref] = value;
      if (Array.isArray(children)) walk(children);
    });
  };
  walk(components);
  return prefilled;
}

/**
 * Puts the input values sent by the server into the form. The form can be cleared after this has run,
 * so the values are applied again when every prefilled field is empty.
 */
export default function FlowInputPrefill({components, onChange, values}: FlowInputPrefillProps): null {
  const appliedRef = useRef<string>('');
  const prefilled = collectPrefilledInputs(components);
  const prefilledKey = JSON.stringify(prefilled);
  const isEmpty = Object.keys(prefilled).every((field) => !values[field]);

  useEffect(() => {
    if (prefilledKey === '{}') return;
    if (appliedRef.current === prefilledKey && !isEmpty) return;

    appliedRef.current = prefilledKey;
    Object.entries(JSON.parse(prefilledKey) as Record<string, string>).forEach(([field, value]) =>
      onChange(field, value),
    );
  }, [prefilledKey, isEmpty, onChange]);

  return null;
}
