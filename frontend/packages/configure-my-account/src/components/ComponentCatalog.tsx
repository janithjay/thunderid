// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {Alert, Box, Button, Card, IconButton, Stack, TextField, Tooltip, Typography} from '@wso2/oxygen-ui';
import {
  Fingerprint,
  IdCard,
  KeyRound,
  Laptop,
  LayoutGrid,
  Link,
  MonitorSmartphone,
  Plus,
  SearchX,
  ShieldCheck,
  UserRound,
} from '@wso2/oxygen-ui-icons-react';
import {useState, type JSX, type ReactNode} from 'react';
import {useTranslation} from 'react-i18next';
import {MAX_SECTIONS_PER_TAB, type SectionCatalogEntry} from '../constants/catalog';
import type {MyAccountSection, MyAccountSectionType, MyAccountTab} from '../models/my-account';
import {sectionTag} from '../utils/labels';
import {allowedSections} from '../utils/layoutEditing';

/**
 * What adding a component produces: the component, and the text a link shows.
 */
export interface AddedComponent {
  description?: string;
  section: Omit<MyAccountSection, 'id'>;
  title?: string;
}

const ICONS: Record<MyAccountSectionType, ReactNode> = {
  'home.personalInfo': <IdCard size={16} />,
  'home.securityCheckup': <ShieldCheck size={16} />,
  'home.devices': <Laptop size={16} />,
  'home.apps': <LayoutGrid size={16} />,
  profile: <UserRound size={16} />,
  credential: <KeyRound size={16} />,
  passkeys: <Fingerprint size={16} />,
  sessions: <MonitorSmartphone size={16} />,
  link: <Link size={16} />,
};

const CREDENTIAL_ATTRIBUTE_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const LINK_URL_PATTERN = /^https:\/\/[^\s/]+/;

interface ComponentFieldsProps {
  onAdd: (added: AddedComponent) => void;
  onCancel: () => void;
  type: 'credential' | 'link';
}

/** The details a credential component or a link needs before it is added. */
function ComponentFields({onAdd, onCancel, type}: ComponentFieldsProps): JSX.Element {
  const {t} = useTranslation('myAccountConfig');
  const [attribute, setAttribute] = useState<string>('');
  const [url, setUrl] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');

  const attributeValid: boolean = CREDENTIAL_ATTRIBUTE_PATTERN.test(attribute);
  const urlValid: boolean = LINK_URL_PATTERN.test(url);
  const canAdd: boolean = type === 'credential' ? attributeValid : urlValid && title.trim() !== '';

  return (
    <Stack
      component="form"
      spacing={1.5}
      sx={{pt: 1.5}}
      onSubmit={(event) => {
        event.preventDefault();
        if (!canAdd) return;
        onAdd(
          type === 'credential'
            ? {section: {type, attribute: attribute.trim()}}
            : {section: {type, url: url.trim()}, title: title.trim(), description: description.trim()},
        );
      }}
    >
      {type === 'credential' ? (
        <TextField
          id="my-account-credential-attribute"
          size="small"
          label={t('addComponent.attribute', 'Credential attribute')}
          helperText={t(
            'addComponent.attributeHint',
            'The name of the credential attribute in the user type, such as password or pin.',
          )}
          value={attribute}
          error={attribute !== '' && !attributeValid}
          onChange={(event) => setAttribute(event.target.value)}
          required
          fullWidth
        />
      ) : (
        <>
          <TextField
            id="my-account-link-url"
            size="small"
            label={t('addComponent.url', 'Address')}
            placeholder="https://"
            helperText={t('addComponent.urlHint', 'The page opens in a new tab. It must start with https://.')}
            value={url}
            error={url !== '' && !urlValid}
            onChange={(event) => setUrl(event.target.value)}
            required
            fullWidth
          />
          <TextField
            id="my-account-link-title"
            size="small"
            label={t('addComponent.linkTitle', 'Title')}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            required
            fullWidth
          />
          <TextField
            id="my-account-link-description"
            size="small"
            label={t('addComponent.linkDescription', 'Description')}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            multiline
            minRows={2}
            fullWidth
          />
          <Alert severity="info" sx={{py: 0}}>
            {t(
              'addComponent.linkLanguage',
              'The title and description are saved for the language selected under Text. Add them for other languages there.',
            )}
          </Alert>
        </>
      )}
      <Stack direction="row" spacing={1} justifyContent="flex-end">
        <Button size="small" onClick={onCancel}>
          {t('common:actions.cancel', 'Cancel')}
        </Button>
        <Button size="small" type="submit" variant="contained" disabled={!canAdd}>
          {t('addComponent.add', 'Add')}
        </Button>
      </Stack>
    </Stack>
  );
}

interface ComponentCatalogProps {
  onAdd: (added: AddedComponent) => void;
  /** Text to narrow the catalog to, matched against each component's name, description and code name. */
  search: string;
  /** The tab components are added to. */
  tab: MyAccountTab | undefined;
  tabName: string;
}

/**
 * The components the selected tab can show, as cards like the flow builder's resources: each with its name,
 * what it does, and the component that renders it. The add button puts one at the end of the tab; a credential
 * component or a link first asks for its details in the card itself.
 */
export default function ComponentCatalog({onAdd, search, tab, tabName}: ComponentCatalogProps): JSX.Element {
  const {t} = useTranslation('myAccountConfig');
  const [expanded, setExpanded] = useState<MyAccountSectionType | null>(null);

  if (!tab) {
    return (
      <Typography variant="body2" color="text.secondary">
        {t('catalog.noTab', 'Select a tab to add components to it.')}
      </Typography>
    );
  }

  const query: string = search.trim().toLowerCase();
  const full: boolean = tab.sections.length >= MAX_SECTIONS_PER_TAB;
  const entries: SectionCatalogEntry[] = allowedSections(tab).filter(
    (entry: SectionCatalogEntry) =>
      query === '' ||
      [t(entry.name[0], entry.name[1]), t(entry.description[0], entry.description[1]), entry.component].some(
        (value: string) => value.toLowerCase().includes(query),
      ),
  );

  const add = (added: AddedComponent): void => {
    setExpanded(null);
    onAdd(added);
  };

  return (
    <Stack spacing={1}>
      <Typography variant="caption" color="text.secondary">
        {full
          ? t('catalog.full', 'This tab has as many components as it can show.')
          : t('catalog.addingTo', 'Added at the end of {{tab}}.', {tab: tabName})}
      </Typography>
      {entries.map((entry: SectionCatalogEntry) => {
        const name: string = t(entry.name[0], entry.name[1]);
        const needsDetails: boolean = entry.type === 'credential' || entry.type === 'link';
        const open: boolean = expanded === entry.type;
        return (
          <Card
            key={entry.type}
            elevation={0}
            sx={{
              p: 1.5,
              border: 1,
              borderColor: open ? 'primary.main' : 'transparent',
              transition: 'background-color 0.2s ease-in-out',
              '&:hover': {backgroundColor: 'action.hover'},
            }}
          >
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Box
                aria-hidden
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 32,
                  height: 32,
                  flexShrink: 0,
                  borderRadius: 1,
                  bgcolor: 'action.selected',
                }}
              >
                {ICONS[entry.type]}
              </Box>
              <Stack spacing={0.25} sx={{flex: 1, minWidth: 0}}>
                <Typography variant="body2" fontWeight={500}>
                  {name}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{lineHeight: 1.3}}>
                  {t(entry.description[0], entry.description[1])}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{fontFamily: 'monospace'}}>
                  {sectionTag({id: entry.type, type: entry.type})}
                </Typography>
              </Stack>
              <Tooltip title={t('catalog.add', 'Add {{name}}', {name})}>
                <span>
                  <IconButton
                    size="small"
                    aria-label={t('catalog.add', 'Add {{name}}', {name})}
                    aria-expanded={needsDetails ? open : undefined}
                    disabled={full}
                    onClick={() =>
                      needsDetails ? setExpanded(open ? null : entry.type) : add({section: {type: entry.type}})
                    }
                    sx={{
                      width: 28,
                      height: 28,
                      border: 1,
                      borderColor: 'divider',
                      borderRadius: 1,
                      bgcolor: 'action.selected',
                      '&:hover': {
                        bgcolor: 'primary.main',
                        borderColor: 'primary.main',
                        color: 'primary.contrastText',
                      },
                    }}
                  >
                    <Plus size={14} />
                  </IconButton>
                </span>
              </Tooltip>
            </Stack>
            {open && (entry.type === 'credential' || entry.type === 'link') && (
              <ComponentFields type={entry.type} onAdd={add} onCancel={() => setExpanded(null)} />
            )}
          </Card>
        );
      })}
      {entries.length === 0 && (
        <Stack alignItems="center" spacing={1} sx={{py: 3, color: 'text.secondary'}}>
          <SearchX size={24} />
          <Typography variant="body2">{t('catalog.noResults', 'No matching components')}</Typography>
        </Stack>
      )}
    </Stack>
  );
}
