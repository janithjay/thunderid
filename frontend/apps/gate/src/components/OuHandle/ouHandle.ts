// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import type {EmbeddedFlowComponent} from '@thunderid/react';
import {generateHandle} from '@thunderid/utils';

export const OU_NAME_FIELD = 'ouName';
export const OU_HANDLE_FIELD = 'ouHandle';

/**
 * Whether the components of a prompt include the organization handle field.
 */
export function hasOuHandleField(components: EmbeddedFlowComponent[]): boolean {
  return components.some(
    (component: EmbeddedFlowComponent) =>
      component.ref === OU_HANDLE_FIELD || (component.components ? hasOuHandleField(component.components) : false),
  );
}

/**
 * The handle to show the user instead of submitting, when the prompt's handle field is still empty.
 *
 * @returns The handle generated from the organization name, or `null` when the action should go ahead.
 */
export function getMissingOuHandle(
  action: EmbeddedFlowComponent,
  components: EmbeddedFlowComponent[],
  values: Record<string, string>,
): string | null {
  if (action.eventType === 'TRIGGER' || values[OU_HANDLE_FIELD]?.trim()) return null;

  const handle = generateHandle(values[OU_NAME_FIELD] ?? '');
  return handle && hasOuHandleField(components) ? handle : null;
}
