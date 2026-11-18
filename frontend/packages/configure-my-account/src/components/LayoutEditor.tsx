// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {Box, Button, Chip, IconButton, Stack, Switch, Tooltip, Typography} from '@wso2/oxygen-ui';
import {ChevronDown, ChevronUp, Plus, Trash2} from '@wso2/oxygen-ui-icons-react';
import {useState, type JSX} from 'react';
import {useTranslation} from 'react-i18next';
import AddTabForm from './AddTabForm';
import TabIcon from './TabIcon';
import {MAX_TABS} from '../constants/catalog';
import type {MyAccountSection, MyAccountTab, MyAccountTabIcon, MyAccountText} from '../models/my-account';
import {sectionDetail, sectionName, tabLabel} from '../utils/labels';
import {
  addCustomTab,
  moveItem,
  moveSection,
  removeSection,
  removeTab,
  setText,
  toggleTabHidden,
  uniqueId,
  usedIds,
} from '../utils/layoutEditing';
import type {PreviewSelection} from '../utils/previewState';

interface LayoutEditorProps {
  /** The language the text a new tab or link adds is saved in. */
  language: string;
  onChange: (tabs: MyAccountTab[], text: MyAccountText) => void;
  onSelect: (selection: PreviewSelection) => void;
  readOnly: boolean;
  selection: PreviewSelection;
  tabs: MyAccountTab[];
  text: MyAccountText;
}

/**
 * The tabs of My Account, in order, with the components in the selected one. Tabs are moved, shown or hidden,
 * and custom ones added and removed; the selected tab's components are moved and removed here, and added from
 * the component catalog.
 */
export default function LayoutEditor({
  language,
  onChange,
  onSelect,
  readOnly,
  selection,
  tabs,
  text,
}: LayoutEditorProps): JSX.Element {
  const {t} = useTranslation('myAccountConfig');
  const [addingTab, setAddingTab] = useState<boolean>(false);

  const changeTabs = (next: MyAccountTab[]): void => onChange(next, text);

  const addTab = (name: string, icon: MyAccountTabIcon): void => {
    const id: string = uniqueId(name, usedIds(tabs));
    onChange(addCustomTab(tabs, id, icon), setText(text, language, `tabs.${id}`, name));
    onSelect({tabId: id});
    setAddingTab(false);
  };

  return (
    <Stack spacing={1}>
      {tabs.map((tab: MyAccountTab, index: number) => {
        const name: string = tabLabel(t, tab, text, language);
        const selected: boolean = selection.tabId === tab.id;
        return (
          <Box
            key={tab.id}
            sx={{
              border: 1,
              borderColor: selected ? 'primary.main' : 'divider',
              borderRadius: 1,
              bgcolor: 'background.paper',
            }}
          >
            <Stack direction="row" alignItems="center" spacing={1} sx={{px: 1, py: 0.5}}>
              <Button
                variant="text"
                color="inherit"
                onClick={() => onSelect({tabId: tab.id})}
                startIcon={<TabIcon tab={tab} />}
                aria-pressed={selected}
                sx={{flex: 1, justifyContent: 'flex-start', textTransform: 'none', minWidth: 0}}
              >
                <Typography variant="body1" noWrap sx={{fontWeight: selected ? 600 : 400}}>
                  {name}
                </Typography>
                {tab.custom && <Chip size="small" label={t('layout.custom', 'Custom')} sx={{ml: 1}} />}
              </Button>
              {!readOnly && (
                <>
                  <Tooltip title={t('layout.moveUp', 'Move up')}>
                    <span>
                      <IconButton
                        size="small"
                        aria-label={t('layout.moveTabUp', 'Move {{name}} up', {name})}
                        disabled={index === 0}
                        onClick={() => changeTabs(moveItem(tabs, index, -1))}
                      >
                        <ChevronUp size={16} />
                      </IconButton>
                    </span>
                  </Tooltip>
                  <Tooltip title={t('layout.moveDown', 'Move down')}>
                    <span>
                      <IconButton
                        size="small"
                        aria-label={t('layout.moveTabDown', 'Move {{name}} down', {name})}
                        disabled={index === tabs.length - 1}
                        onClick={() => changeTabs(moveItem(tabs, index, 1))}
                      >
                        <ChevronDown size={16} />
                      </IconButton>
                    </span>
                  </Tooltip>
                </>
              )}
              <Tooltip title={tab.hidden ? t('layout.hidden', 'Hidden') : t('layout.shown', 'Shown')}>
                <Switch
                  size="small"
                  checked={!tab.hidden}
                  disabled={readOnly}
                  onChange={() => changeTabs(toggleTabHidden(tabs, tab.id))}
                  slotProps={{input: {'aria-label': t('layout.showTab', 'Show {{name}}', {name})}}}
                />
              </Tooltip>
              {!readOnly && tab.custom && (
                <Tooltip title={t('layout.removeTab', 'Remove tab')}>
                  <IconButton
                    size="small"
                    aria-label={t('layout.removeNamedTab', 'Remove {{name}}', {name})}
                    onClick={() => {
                      changeTabs(removeTab(tabs, tab.id));
                      onSelect({tabId: tabs.find((item: MyAccountTab) => item.id !== tab.id)?.id ?? ''});
                    }}
                  >
                    <Trash2 size={16} />
                  </IconButton>
                </Tooltip>
              )}
            </Stack>

            {selected && (
              <Stack spacing={0.5} sx={{px: 1, pb: 1, pl: 4}}>
                {tab.sections.length === 0 && (
                  <Typography variant="body2" color="text.secondary" sx={{py: 1}}>
                    {t('layout.emptyTab', 'No components yet. Add them from Components below.')}
                  </Typography>
                )}
                {tab.sections.map((section: MyAccountSection, sectionIndex: number) => {
                  const component: string = sectionName(t, section);
                  const detail: string | undefined = sectionDetail(section);
                  const active: boolean = selection.sectionId === section.id;
                  return (
                    <Stack
                      key={section.id}
                      direction="row"
                      alignItems="center"
                      spacing={0.5}
                      sx={{
                        border: 1,
                        borderColor: active ? 'primary.main' : 'divider',
                        borderRadius: 1,
                        px: 1,
                      }}
                    >
                      <Button
                        variant="text"
                        color="inherit"
                        onClick={() => onSelect({tabId: tab.id, sectionId: section.id})}
                        aria-pressed={active}
                        sx={{flex: 1, justifyContent: 'flex-start', textTransform: 'none', minWidth: 0}}
                      >
                        <Stack sx={{minWidth: 0, textAlign: 'left'}}>
                          <Typography variant="body2" noWrap>
                            {component}
                          </Typography>
                          {detail && (
                            <Typography variant="caption" color="text.secondary" noWrap>
                              {detail}
                            </Typography>
                          )}
                        </Stack>
                      </Button>
                      {!readOnly && (
                        <>
                          <IconButton
                            size="small"
                            aria-label={t('layout.moveComponentUp', 'Move {{name}} up', {name: component})}
                            disabled={sectionIndex === 0}
                            onClick={() => changeTabs(moveSection(tabs, tab.id, sectionIndex, -1))}
                          >
                            <ChevronUp size={16} />
                          </IconButton>
                          <IconButton
                            size="small"
                            aria-label={t('layout.moveComponentDown', 'Move {{name}} down', {name: component})}
                            disabled={sectionIndex === tab.sections.length - 1}
                            onClick={() => changeTabs(moveSection(tabs, tab.id, sectionIndex, 1))}
                          >
                            <ChevronDown size={16} />
                          </IconButton>
                          <Tooltip title={t('layout.removeComponent', 'Remove component')}>
                            <IconButton
                              size="small"
                              aria-label={t('layout.removeNamedComponent', 'Remove {{name}}', {name: component})}
                              onClick={() => changeTabs(removeSection(tabs, tab.id, section.id))}
                            >
                              <Trash2 size={16} />
                            </IconButton>
                          </Tooltip>
                        </>
                      )}
                    </Stack>
                  );
                })}
              </Stack>
            )}
          </Box>
        );
      })}

      {!readOnly && addingTab && <AddTabForm onAdd={addTab} onCancel={() => setAddingTab(false)} />}
      {!readOnly && !addingTab && (
        <Box>
          <Button
            size="small"
            startIcon={<Plus size={16} />}
            disabled={tabs.length >= MAX_TABS}
            onClick={() => setAddingTab(true)}
          >
            {t('layout.addTab', 'Add tab')}
          </Button>
        </Box>
      )}
    </Stack>
  );
}
