// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {Alert, Box, Button, Divider, FormControlLabel, Stack, Switch, Typography} from '@wso2/oxygen-ui';
import {Trash2} from '@wso2/oxygen-ui-icons-react';
import type {JSX} from 'react';
import {useTranslation} from 'react-i18next';
import TextEditor from './TextEditor';
import {SECTION_CATALOG, type SectionCatalogEntry} from '../constants/catalog';
import type {MyAccountSection, MyAccountTab, MyAccountText} from '../models/my-account';
import {sectionDetail} from '../utils/labels';
import {removeSection, removeTab, toggleTabHidden} from '../utils/layoutEditing';
import type {PreviewSelection} from '../utils/previewState';

interface SelectionPanelProps {
  language: string;
  onChange: (tabs: MyAccountTab[], text: MyAccountText) => void;
  onLanguageChange: (language: string) => void;
  onSelect: (selection: PreviewSelection) => void;
  readOnly: boolean;
  selection: PreviewSelection;
  tabs: MyAccountTab[];
  text: MyAccountText;
}

/**
 * What is selected in the editor or the preview: a tab, with whether it shows and its text, or a component, with
 * what it is and its text. A component has no settings of its own; it is used as it is.
 */
export default function SelectionPanel({
  language,
  onChange,
  onLanguageChange,
  onSelect,
  readOnly,
  selection,
  tabs,
  text,
}: SelectionPanelProps): JSX.Element {
  const {t} = useTranslation('myAccountConfig');
  const tab: MyAccountTab | undefined = tabs.find((item: MyAccountTab) => item.id === selection.tabId);
  const section: MyAccountSection | undefined = tab?.sections.find(
    (item: MyAccountSection) => item.id === selection.sectionId,
  );

  if (!tab) {
    return (
      <Typography variant="body2" color="text.secondary" sx={{p: 2}}>
        {t('selection.none', 'Select a tab or a component, here or in the preview.')}
      </Typography>
    );
  }

  const textEditor = (
    <TextEditor
      tab={tab}
      text={text}
      language={language}
      readOnly={readOnly}
      sectionId={section?.id}
      onLanguageChange={onLanguageChange}
      onChange={(next: MyAccountText) => onChange(tabs, next)}
    />
  );

  if (section) {
    const entry: SectionCatalogEntry | undefined = SECTION_CATALOG.find((item) => item.type === section.type);
    const detail: string | undefined = sectionDetail(section);
    return (
      <Stack spacing={2} sx={{p: 2}}>
        <Stack spacing={0.5}>
          <Typography variant="overline" color="text.secondary">
            {t('selection.component', 'Component')}
          </Typography>
          <Typography variant="subtitle1">{entry ? t(entry.name[0], entry.name[1]) : section.type}</Typography>
          {entry && (
            <Typography variant="body2" color="text.secondary">
              {t(entry.description[0], entry.description[1])}
            </Typography>
          )}
          {detail && (
            <Typography variant="body2" sx={{wordBreak: 'break-all'}}>
              {detail}
            </Typography>
          )}
        </Stack>
        <Alert severity="info">
          {t('selection.asIs', 'Components are used as they are. To change one, remove it and add another.')}
        </Alert>
        {section.type === 'link' && (
          <>
            <Divider />
            {textEditor}
          </>
        )}
        {!readOnly && (
          <Box>
            <Button
              color="error"
              variant="outlined"
              startIcon={<Trash2 size={16} />}
              onClick={() => {
                onChange(removeSection(tabs, tab.id, section.id), text);
                onSelect({tabId: tab.id});
              }}
            >
              {t('selection.removeComponent', 'Remove component')}
            </Button>
          </Box>
        )}
      </Stack>
    );
  }

  return (
    <Stack spacing={2} sx={{p: 2}}>
      <Typography variant="overline" color="text.secondary">
        {tab.custom ? t('selection.customTab', 'Custom tab') : t('selection.tab', 'Tab')}
      </Typography>
      <FormControlLabel
        control={
          <Switch
            checked={!tab.hidden}
            disabled={readOnly}
            onChange={() => onChange(toggleTabHidden(tabs, tab.id), text)}
          />
        }
        label={t('selection.show', 'Show this tab')}
      />
      <Divider />
      {textEditor}
      {!readOnly && tab.custom && (
        <Box>
          <Button
            color="error"
            variant="outlined"
            startIcon={<Trash2 size={16} />}
            onClick={() => {
              onChange(removeTab(tabs, tab.id), text);
              onSelect({tabId: tabs.find((item: MyAccountTab) => item.id !== tab.id)?.id ?? ''});
            }}
          >
            {t('selection.removeTab', 'Remove tab')}
          </Button>
        </Box>
      )}
    </Stack>
  );
}
