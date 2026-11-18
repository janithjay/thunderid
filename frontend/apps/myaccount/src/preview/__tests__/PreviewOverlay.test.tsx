// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {fireEvent, render, screen} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import PreviewOverlay from '../PreviewOverlay';

const LABELS: Record<string, string> = {'tab:security': 'Tab: Security', 'section:passkeys': '<Passkeys />'};

// A page with a tab in the menu and a component with a link in it, marked as the preview marks them.
const renderPage = (onSelect = vi.fn(), selection: {sectionId?: string; tabId: string} = {tabId: 'security'}) => {
  render(
    <>
      <div className="preview-region" data-preview-kind="tab" data-preview-id="security">
        <button type="button">Security</button>
      </div>
      <div className="preview-region" data-preview-kind="section" data-preview-id="passkeys">
        <a href="https://example.com/passkeys">Manage passkeys</a>
      </div>
      <PreviewOverlay accent="#ff7300" labels={LABELS} selection={selection} tabId="security" onSelect={onSelect} />
    </>,
  );
  return onSelect;
};

describe('PreviewOverlay', () => {
  beforeEach(() => {
    // As a browser's does, it reports each observed element once when it starts observing it.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private readonly callback: () => void;
        constructor(callback: () => void) {
          this.callback = callback;
        }
        disconnect = vi.fn();
        observe(): void {
          this.callback();
        }
      },
    );
    vi.stubGlobal('CSS', {escape: (value: string) => value});
  });

  it('names the selected tab', () => {
    renderPage();

    expect(screen.getByText('Tab: Security')).toBeInTheDocument();
    expect(screen.queryByText('<Passkeys />')).not.toBeInTheDocument();
  });

  it('names the component under the pointer as code', () => {
    renderPage();

    fireEvent.mouseMove(screen.getByText('Manage passkeys'));

    expect(screen.getByText('<Passkeys />')).toBeInTheDocument();
  });

  it('selects what is clicked instead of acting on the page', () => {
    const onSelect = renderPage();

    const opened: boolean = fireEvent.click(screen.getByText('Manage passkeys'));
    expect(opened).toBe(false);
    expect(onSelect).toHaveBeenLastCalledWith({tabId: 'security', sectionId: 'passkeys'});

    fireEvent.click(screen.getByText('Security'));
    expect(onSelect).toHaveBeenLastCalledWith({tabId: 'security'});
  });
});
