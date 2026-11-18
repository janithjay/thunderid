// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {Button, MenuItem, Stack, TextField, Typography} from '@wso2/oxygen-ui';
import {Plus} from '@wso2/oxygen-ui-icons-react';
import {useState, type JSX} from 'react';
import {useTranslation} from 'react-i18next';
import {BUILT_IN_TABS, DEFAULT_TEXT_LANGUAGE} from '../constants/catalog';
import type {MyAccountTab, MyAccountText} from '../models/my-account';
import {tabLabel} from '../utils/labels';
import {setText} from '../utils/layoutEditing';

// My Account's own headings of the built-in tabs, which a field shows as its placeholder.
const DEFAULT_HEADINGS: Record<string, [string, string]> = {
  personal: ['Personal info', 'Manage the basic profile info others may see.'],
  security: ['Security', 'Manage your password, passkeys and other credentials.'],
  devices: [
    'Your devices',
    "Where you're signed in, and the apps you used there. Sign out of any device you don't recognize.",
  ],
};

const LANGUAGE_PATTERN = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;

/** One piece of text the editor offers: its key, its label, and My Account's own text for it. */
interface EditableText {
  defaultValue: string;
  key: string;
  label: string;
  multiline?: boolean;
}

interface TextEditorProps {
  language: string;
  onChange: (text: MyAccountText) => void;
  onLanguageChange: (language: string) => void;
  readOnly: boolean;
  /** Limits the fields to one link of the tab: its title and description. */
  sectionId?: string;
  /** The tab whose text is edited: its name and headings, or one of its links. */
  tab: MyAccountTab;
  text: MyAccountText;
}

/**
 * The text My Account shows for a tab, in one language at a time: its name and headings, or the title and
 * description of one of its links. An empty field keeps My Account's own text.
 */
export default function TextEditor({
  language,
  onChange,
  onLanguageChange,
  readOnly,
  sectionId = undefined,
  tab,
  text,
}: TextEditorProps): JSX.Element {
  const {t} = useTranslation('myAccountConfig');
  const [newLanguage, setNewLanguage] = useState<string>('');
  const languages: string[] = Array.from(new Set([DEFAULT_TEXT_LANGUAGE, ...Object.keys(text), language]));

  const name: string = tabLabel(t, tab, {}, language);
  const builtIn: boolean = !tab.custom && tab.id in BUILT_IN_TABS;
  const fields: EditableText[] = [];
  if (sectionId) {
    fields.push(
      {
        key: `sections.${sectionId}.title`,
        label: t('text.linkTitle', 'Link {{id}}: title', {id: sectionId}),
        defaultValue: '',
      },
      {
        key: `sections.${sectionId}.description`,
        label: t('text.linkDescription', 'Link {{id}}: description', {id: sectionId}),
        defaultValue: '',
        multiline: true,
      },
    );
  } else {
    fields.push({
      key: `tabs.${tab.id}`,
      label: t('text.tabName', '{{tab}}: name', {tab: name}),
      defaultValue: builtIn ? name : '',
    });
    if (tab.id !== 'home' || tab.custom) {
      const [title, subtitle] = (builtIn && DEFAULT_HEADINGS[tab.id]) || ['', ''];
      if (builtIn) {
        fields.push({
          key: `${tab.id}.title`,
          label: t('text.tabTitle', '{{tab}}: heading', {tab: name}),
          defaultValue: title,
        });
      }
      fields.push({
        key: `${tab.id}.subtitle`,
        label: t('text.tabSubtitle', '{{tab}}: introduction', {tab: name}),
        defaultValue: subtitle,
        multiline: true,
      });
    }
  }

  return (
    <Stack spacing={2}>
      <Stack direction={{xs: 'column', sm: 'row'}} spacing={1} alignItems={{sm: 'flex-start'}}>
        <TextField
          id="my-account-text-language"
          select
          size="small"
          label={t('text.language', 'Language')}
          value={language}
          onChange={(event) => onLanguageChange(event.target.value)}
          sx={{minWidth: 160}}
        >
          {languages.map((option: string) => (
            <MenuItem key={option} value={option}>
              {option}
            </MenuItem>
          ))}
        </TextField>
        {!readOnly && (
          <Stack direction="row" spacing={1} alignItems="flex-start">
            <TextField
              id="my-account-text-new-language"
              size="small"
              label={t('text.addLanguage', 'Add a language')}
              placeholder="fr-FR"
              value={newLanguage}
              error={newLanguage !== '' && !LANGUAGE_PATTERN.test(newLanguage)}
              onChange={(event) => setNewLanguage(event.target.value.trim())}
            />
            <Button
              startIcon={<Plus size={16} />}
              disabled={!LANGUAGE_PATTERN.test(newLanguage)}
              onClick={() => {
                onLanguageChange(newLanguage);
                setNewLanguage('');
              }}
            >
              {t('text.add', 'Add')}
            </Button>
          </Stack>
        )}
      </Stack>
      <Typography variant="body2" color="text.secondary">
        {t('text.hint', "Leave a field empty to keep My Account's own text, which is shown as its placeholder.")}
      </Typography>
      {fields.map((field: EditableText) => (
        <TextField
          key={`${language}-${field.key}`}
          id={`my-account-text-${field.key}`}
          label={field.label}
          placeholder={field.defaultValue}
          value={text[language]?.[field.key] ?? ''}
          onChange={(event) => onChange(setText(text, language, field.key, event.target.value))}
          slotProps={{input: {readOnly}, htmlInput: {maxLength: 500}}}
          multiline={field.multiline}
          size="small"
          fullWidth
        />
      ))}
    </Stack>
  );
}
