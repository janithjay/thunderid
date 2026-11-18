// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {Button, MenuItem, Paper, Stack, TextField, Typography} from '@wso2/oxygen-ui';
import {useState, type JSX} from 'react';
import {useTranslation} from 'react-i18next';
import TabIcon from './TabIcon';
import {TAB_ICONS} from '../constants/catalog';
import type {MyAccountTabIcon} from '../models/my-account';

interface AddTabFormProps {
  onAdd: (name: string, icon: MyAccountTabIcon) => void;
  onCancel: () => void;
}

/**
 * Names a new tab and picks its icon, in the panel itself. The tab starts empty; components are added to it from
 * the catalog.
 */
export default function AddTabForm({onAdd, onCancel}: AddTabFormProps): JSX.Element {
  const {t} = useTranslation('myAccountConfig');
  const [name, setName] = useState<string>('');
  const [icon, setIcon] = useState<MyAccountTabIcon>('info');

  return (
    <Paper
      component="form"
      variant="outlined"
      aria-label={t('addTab.title', 'Add a tab')}
      sx={{p: 1.5}}
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() !== '') {
          onAdd(name.trim(), icon);
        }
      }}
    >
      <Stack spacing={1.5}>
        <Typography variant="subtitle2">{t('addTab.title', 'Add a tab')}</Typography>
        <TextField
          id="my-account-tab-name"
          size="small"
          label={t('addTab.name', 'Name')}
          helperText={t('addTab.nameHint', 'Shown in the menu, in the language selected under Text.')}
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          fullWidth
        />
        <TextField
          id="my-account-tab-icon"
          select
          size="small"
          label={t('addTab.icon', 'Icon')}
          value={icon}
          onChange={(event) => setIcon(event.target.value as MyAccountTabIcon)}
          fullWidth
        >
          {TAB_ICONS.map((option: MyAccountTabIcon) => (
            <MenuItem key={option} value={option}>
              <Stack direction="row" spacing={1} alignItems="center">
                <TabIcon tab={{id: option, custom: true, icon: option, sections: []}} />
                <Typography variant="body2">{t(`icons.${option}`, option)}</Typography>
              </Stack>
            </MenuItem>
          ))}
        </TextField>
        <Stack direction="row" spacing={1} justifyContent="flex-end">
          <Button size="small" onClick={onCancel}>
            {t('common:actions.cancel', 'Cancel')}
          </Button>
          <Button size="small" type="submit" variant="contained" disabled={name.trim() === ''}>
            {t('addTab.add', 'Add tab')}
          </Button>
        </Stack>
      </Stack>
    </Paper>
  );
}
