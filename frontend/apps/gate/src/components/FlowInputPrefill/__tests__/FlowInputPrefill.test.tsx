// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {render} from '@testing-library/react';
import type {EmbeddedFlowComponent} from '@thunderid/react';
import {describe, expect, it, vi} from 'vitest';
import FlowInputPrefill from '../FlowInputPrefill';

const components = [
  {
    id: 'block',
    type: 'BLOCK',
    components: [
      {id: 'a', ref: 'department', type: 'TEXT_INPUT', value: 'Science'},
      {id: 'b', ref: 'notes', type: 'TEXT_INPUT'},
    ],
  },
] as unknown as EmbeddedFlowComponent[];

describe('FlowInputPrefill', () => {
  it('writes server values of nested inputs into the form', () => {
    const onChange = vi.fn();
    render(<FlowInputPrefill components={components} values={{}} onChange={onChange} />);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('department', 'Science');
  });

  it('does nothing when the server sends no values', () => {
    const onChange = vi.fn();
    const noValues = [{id: 'b', ref: 'notes', type: 'TEXT_INPUT'}] as unknown as EmbeddedFlowComponent[];
    render(<FlowInputPrefill components={noValues} values={{}} onChange={onChange} />);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps what the user typed once the value is applied', () => {
    const onChange = vi.fn();
    const {rerender} = render(<FlowInputPrefill components={components} values={{}} onChange={onChange} />);
    rerender(<FlowInputPrefill components={components} values={{department: 'Arts'}} onChange={onChange} />);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('applies the value again when the form is cleared', () => {
    const onChange = vi.fn();
    const {rerender} = render(<FlowInputPrefill components={components} values={{}} onChange={onChange} />);
    rerender(<FlowInputPrefill components={components} values={{department: 'Science'}} onChange={onChange} />);
    rerender(<FlowInputPrefill components={components} values={{}} onChange={onChange} />);
    expect(onChange).toHaveBeenCalledTimes(2);
  });
});
