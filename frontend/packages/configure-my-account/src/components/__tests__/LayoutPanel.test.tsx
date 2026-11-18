// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import userEvent from '@testing-library/user-event';
import {render, screen, within} from '@thunderid/test-utils';
import {useState, type JSX} from 'react';
import {beforeEach, describe, expect, it} from 'vitest';
import {DEFAULT_TABS} from '../../constants/catalog';
import type {MyAccountTab, MyAccountText} from '../../models/my-account';
import type {PreviewSelection} from '../../utils/previewState';
import LayoutPanel from '../LayoutPanel';

// The layout as the panel last changed it.
const state: {tabs: MyAccountTab[]; text: MyAccountText} = {tabs: DEFAULT_TABS, text: {}};

/** The panel with the layout it edits, as the page holds it. */
function Harness({readOnly = false}: {readOnly?: boolean}): JSX.Element {
  const [tabs, setTabs] = useState<MyAccountTab[]>(DEFAULT_TABS);
  const [text, setText] = useState<MyAccountText>({});
  const [selection, setSelection] = useState<PreviewSelection>({tabId: 'security'});
  return (
    <LayoutPanel
      applicationName="My Account"
      tabs={tabs}
      text={text}
      language="en-US"
      selection={selection}
      readOnly={readOnly}
      onSelect={setSelection}
      onPanelToggle={() => undefined}
      onChange={(nextTabs: MyAccountTab[], nextText: MyAccountText) => {
        state.tabs = nextTabs;
        state.text = nextText;
        setTabs(nextTabs);
        setText(nextText);
      }}
    />
  );
}

// The tabs My Account shows, in order.
const shownTabs = (): string[] =>
  state.tabs.filter((tab: MyAccountTab) => !tab.hidden).map((tab: MyAccountTab) => tab.id);
const lastSection = (tabId: string): MyAccountTab['sections'][number] | undefined =>
  state.tabs.find((tab: MyAccountTab) => tab.id === tabId)?.sections.at(-1);

describe('LayoutPanel', () => {
  beforeEach(() => {
    state.tabs = DEFAULT_TABS;
    state.text = {};
  });

  it('hides a tab and moves another', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('checkbox', {name: 'Show Home'}));
    await user.click(screen.getByRole('button', {name: 'Move Devices up'}));

    expect(shownTabs()).toEqual(['personal', 'devices', 'security']);
  });

  it('removes a component, and adds one from the catalog without leaving the panel', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', {name: 'Remove Passkeys'}));
    expect(state.tabs.find((tab: MyAccountTab) => tab.id === 'security')?.sections.map((s) => s.type)).toEqual([
      'credential',
    ]);

    await user.click(screen.getByRole('button', {name: 'Add Passkeys'}));
    expect(lastSection('security')).toMatchObject({type: 'passkeys'});

    await user.click(screen.getByRole('button', {name: 'Add Change credential'}));
    await user.type(screen.getByRole('textbox', {name: /Credential attribute/}), 'pin');
    await user.click(screen.getByRole('button', {name: 'Add'}));

    expect(lastSection('security')).toMatchObject({type: 'credential', attribute: 'pin'});
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('only offers the components the selected tab can show, and narrows them by search', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    expect(screen.queryByRole('button', {name: 'Add Apps card'})).not.toBeInTheDocument();
    expect(screen.getByText('<ActiveSessions />')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', {name: /Search components/}), 'passkey');

    expect(screen.getByRole('button', {name: 'Add Passkeys'})).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Add Profile'})).not.toBeInTheDocument();
  });

  it('adds a custom tab in the panel, then a link to it, named in the text', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', {name: 'Add tab'}));
    const form: HTMLElement = screen.getByRole('form', {name: 'Add a tab'});
    await user.type(within(form).getByRole('textbox', {name: /Name/}), 'Help');
    await user.click(within(form).getByRole('button', {name: 'Add tab'}));

    const tab: MyAccountTab | undefined = state.tabs.at(-1);
    expect(tab).toMatchObject({custom: true});
    expect(state.text['en-US']?.[`tabs.${tab?.id}`]).toBe('Help');

    await user.click(screen.getByRole('button', {name: 'Add Link'}));
    await user.type(screen.getByRole('textbox', {name: /Address/}), 'https://help.example.com');
    await user.type(screen.getByRole('textbox', {name: /Title/}), 'Help center');
    await user.click(screen.getByRole('button', {name: 'Add'}));

    expect(lastSection(tab?.id ?? '')).toMatchObject({type: 'link', url: 'https://help.example.com'});
    expect(Object.values(state.text['en-US'] ?? {})).toContain('Help center');
  });

  it('only shows the layout when it is read only', () => {
    render(<Harness readOnly />);

    expect(screen.queryByRole('button', {name: 'Add tab'})).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Add Passkeys'})).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', {name: 'Show Home'})).toBeDisabled();
  });
});
