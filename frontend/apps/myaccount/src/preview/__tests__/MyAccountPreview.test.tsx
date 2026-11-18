// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {act, render, screen, within} from '@testing-library/react';
import {createContext, type ReactElement, type ReactNode} from 'react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {AccountTab} from '../../layout/accountLayout';
import MyAccountPreview from '../MyAccountPreview';
import {PREVIEW_MESSAGE_SOURCE, type PreviewState} from '../protocol';

vi.mock('@thunderid/react', () => ({
  Button: ({children, startIcon = null, ...props}: {children: ReactNode; startIcon?: ReactNode}) => (
    <button type="button" {...props}>
      {startIcon}
      {children}
    </button>
  ),
  I18nProvider: ({children}: {children: ReactNode}) => children,
  ThemeProvider: ({children}: {children: ReactNode}) => children,
  ThunderIDContext: createContext(null),
  Typography: ({children}: {children: ReactNode}) => <div>{children}</div>,
  UserDropdown: () => null,
  UserIcon: () => <svg />,
}));

vi.mock('../../components/AppShell', () => ({
  default: ({children, name}: {children: ReactNode; name: string}): ReactElement => (
    <div>
      <header>{name}</header>
      {children}
    </div>
  ),
}));

vi.mock('../../components/AccountHome', () => ({
  AccountHomeView: ({sections}: {sections: {id: string}[]}): ReactElement => (
    <div>Home cards: {sections.map((section) => section.id).join(', ')}</div>
  ),
}));

vi.mock('../PreviewSectionView', () => ({
  default: ({section}: {section: {id: string}}): ReactElement => <div>Component {section.id}</div>,
}));

vi.mock('../PreviewOverlay', () => ({
  default: ({selection}: {selection: {sectionId?: string; tabId: string}}): ReactElement => (
    <div>Selected {selection.sectionId ?? selection.tabId}</div>
  ),
}));

const TABS: AccountTab[] = [
  {id: 'home', sections: [{id: 'apps-summary', type: 'home.apps'}]},
  {id: 'security', sections: [{id: 'passkeys', type: 'passkeys'}]},
  {id: 'devices', hidden: true, sections: []},
];

const stateOf = (overrides: Partial<PreviewState> = {}): PreviewState => ({
  accent: '#ff7300',
  application: {name: 'Acme Account'},
  colorScheme: 'light',
  designTheme: null,
  labels: {},
  language: 'en-US',
  selection: {tabId: 'security'},
  tabs: TABS,
  text: {},
  ...overrides,
});

// A message as the Console's editor sends it: from the parent window, on this origin.
const send = (state: PreviewState, origin: string = window.location.origin): void => {
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', {
        data: {source: PREVIEW_MESSAGE_SOURCE, type: 'state', state},
        origin,
        source: window.parent,
      }),
    );
  });
};

const menu = (): string[] =>
  within(screen.getByRole('navigation'))
    .getAllByRole('button')
    .map((button: HTMLElement) => button.textContent ?? '');

describe('MyAccountPreview', () => {
  let post: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    post = vi.spyOn(window.parent, 'postMessage');
  });

  it('tells the editor it is ready, and renders nothing until it has the draft', () => {
    const {container} = render(<MyAccountPreview />);

    expect(post).toHaveBeenCalledWith({type: 'ready', source: PREVIEW_MESSAGE_SOURCE}, window.location.origin);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders the draft's shown tabs in order, with its text, on the selected tab", () => {
    render(<MyAccountPreview />);

    send(stateOf({text: {'tabs.security': 'Sign-in'}}));

    expect(screen.getByText('Acme Account')).toBeInTheDocument();
    expect(menu()).toEqual(['Home', 'Sign-in']);
    expect(screen.getByText('Component passkeys')).toBeInTheDocument();
    expect(screen.getByText('Selected security')).toBeInTheDocument();
  });

  it("shows My Account's own text again when the draft's is cleared", () => {
    render(<MyAccountPreview />);

    send(stateOf({text: {'tabs.security': 'Sign-in'}}));
    send(stateOf({text: {}}));

    expect(menu()).toEqual(['Home', 'Security']);
  });

  it('ignores a draft from another origin', () => {
    const {container} = render(<MyAccountPreview />);

    send(stateOf(), 'https://evil.example.com');

    expect(container).toBeEmptyDOMElement();
  });
});
