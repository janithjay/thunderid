// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import userEvent from '@testing-library/user-event';
import {render, screen} from '@thunderid/test-utils';
import {useState, type JSX} from 'react';
import {beforeEach, describe, expect, it} from 'vitest';
import {DEFAULT_TABS} from '../../constants/catalog';
import type {MyAccountTab, MyAccountText} from '../../models/my-account';
import type {PreviewSelection} from '../../utils/previewState';
import SelectionPanel from '../SelectionPanel';

const HELP_TAB: MyAccountTab = {
  id: 'help',
  custom: true,
  icon: 'help',
  sections: [{id: 'support', type: 'link', url: 'https://support.example.com'}],
};

// The layout and selection as the panel last changed them.
const state: {selection: PreviewSelection; tabs: MyAccountTab[]; text: MyAccountText} = {
  selection: {tabId: ''},
  tabs: [],
  text: {},
};

interface HarnessProps {
  readOnly?: boolean;
  selection: PreviewSelection;
}

/** The panel with the layout it edits, as the page holds it. */
function Harness({readOnly = false, selection: initial}: HarnessProps): JSX.Element {
  const [tabs, setTabs] = useState<MyAccountTab[]>(state.tabs);
  const [text, setText] = useState<MyAccountText>(state.text);
  const [selection, setSelection] = useState<PreviewSelection>(initial);
  const [language, setLanguage] = useState<string>('en-US');
  return (
    <SelectionPanel
      tabs={tabs}
      text={text}
      language={language}
      selection={selection}
      readOnly={readOnly}
      onLanguageChange={setLanguage}
      onSelect={(next: PreviewSelection) => {
        state.selection = next;
        setSelection(next);
      }}
      onChange={(nextTabs: MyAccountTab[], nextText: MyAccountText) => {
        state.tabs = nextTabs;
        state.text = nextText;
        setTabs(nextTabs);
        setText(nextText);
      }}
    />
  );
}

describe('SelectionPanel', () => {
  beforeEach(() => {
    state.tabs = [...DEFAULT_TABS, HELP_TAB];
    state.text = {};
    state.selection = {tabId: ''};
  });

  it('asks for a selection when nothing is selected', () => {
    render(<Harness selection={{tabId: 'missing'}} />);

    expect(screen.getByText('Select a tab or a component, here or in the preview.')).toBeInTheDocument();
  });

  it("edits a built-in tab's name and headings, over My Account's own text", async () => {
    const user = userEvent.setup();
    render(<Harness selection={{tabId: 'security'}} />);

    expect(screen.getByRole('textbox', {name: 'Security: heading'})).toHaveAttribute('placeholder', 'Security');
    await user.type(screen.getByRole('textbox', {name: 'Security: name'}), 'Sign-in');
    await user.type(screen.getByRole('textbox', {name: 'Security: introduction'}), 'How you sign in.');

    expect(state.text['en-US']).toEqual({'tabs.security': 'Sign-in', 'security.subtitle': 'How you sign in.'});
    expect(screen.queryByRole('textbox', {name: /Link support/})).not.toBeInTheDocument();
  });

  it('keeps the text of each language apart', async () => {
    const user = userEvent.setup();
    render(<Harness selection={{tabId: 'personal'}} />);

    await user.type(screen.getByRole('textbox', {name: 'Add a language'}), 'fr-FR');
    await user.click(screen.getByRole('button', {name: 'Add'}));
    await user.type(screen.getByRole('textbox', {name: /: name$/}), 'Profil');

    expect(state.text).toEqual({'fr-FR': {'tabs.personal': 'Profil'}});
  });

  it('hides a tab, and removes a custom one', async () => {
    const user = userEvent.setup();
    render(<Harness selection={{tabId: 'help'}} />);

    await user.click(screen.getByLabelText('Show this tab'));
    expect(state.tabs.find((tab: MyAccountTab) => tab.id === 'help')?.hidden).toBe(true);

    await user.click(screen.getByRole('button', {name: 'Remove tab'}));
    expect(state.tabs.map((tab: MyAccountTab) => tab.id)).not.toContain('help');
    expect(state.selection).toEqual({tabId: 'home'});
  });

  it("edits a link's text only, and removes the link", async () => {
    const user = userEvent.setup();
    render(<Harness selection={{tabId: 'help', sectionId: 'support'}} />);

    expect(screen.getByText('https://support.example.com')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', {name: /: name$/})).not.toBeInTheDocument();
    await user.type(screen.getByRole('textbox', {name: 'Link support: title'}), 'Support');
    expect(state.text['en-US']).toEqual({'sections.support.title': 'Support'});

    await user.click(screen.getByRole('button', {name: 'Remove component'}));
    expect(state.tabs.find((tab: MyAccountTab) => tab.id === 'help')?.sections).toEqual([]);
    expect(state.selection).toEqual({tabId: 'help'});
  });

  it('only shows a component without text, and changes nothing when read only', () => {
    render(<Harness readOnly selection={{tabId: 'security', sectionId: 'passkeys'}} />);

    expect(screen.getByText('Passkeys')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Remove component'})).not.toBeInTheDocument();
  });
});
