// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {BuilderPanelHeader} from '@thunderid/components';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from '@wso2/oxygen-ui';
import {BoxesIcon, ChevronDownIcon, PanelsTopLeft, SearchIcon, XIcon} from '@wso2/oxygen-ui-icons-react';
import {useState, type JSX, type ReactNode} from 'react';
import {useTranslation} from 'react-i18next';
import ComponentCatalog, {type AddedComponent} from './ComponentCatalog';
import LayoutEditor from './LayoutEditor';
import type {MyAccountSection, MyAccountTab, MyAccountText} from '../models/my-account';
import {tabLabel} from '../utils/labels';
import {addSection, setText, uniqueId, usedIds} from '../utils/layoutEditing';
import type {PreviewSelection} from '../utils/previewState';

interface LayoutPanelProps {
  language: string;
  onChange: (tabs: MyAccountTab[], text: MyAccountText) => void;
  onPanelToggle: () => void;
  onSelect: (selection: PreviewSelection) => void;
  readOnly: boolean;
  selection: PreviewSelection;
  tabs: MyAccountTab[];
  text: MyAccountText;
  /** The name of the application whose My Account this is, shown under the title. */
  applicationName: string;
}

interface PanelSectionProps {
  children: ReactNode;
  description: string;
  icon: ReactNode;
  id: string;
  title: string;
}

/** One collapsible group of the panel, drawn as the flow builder's resource groups are. */
function PanelSection({children, description, icon, id, title}: PanelSectionProps): JSX.Element {
  return (
    <Accordion
      defaultExpanded
      square
      disableGutters
      sx={{backgroundColor: 'transparent', '&:before': {display: 'none'}, overflow: 'hidden', flexShrink: 0}}
    >
      <AccordionSummary
        expandIcon={<ChevronDownIcon size={14} />}
        aria-controls={`my-account-panel-${id}-content`}
        id={`my-account-panel-${id}-header`}
        sx={{
          minHeight: 48,
          '&.Mui-expanded': {minHeight: 48},
          '& .MuiAccordionSummary-content': {margin: '12px 0', gap: 1},
        }}
        slotProps={{content: {sx: {alignItems: 'center'}}}}
      >
        <Box component="span" display="inline-flex" alignItems="center" sx={{flexShrink: 0}}>
          {icon}
        </Box>
        <Stack direction="column">
          <Typography variant="subtitle2" fontWeight={600}>
            {title}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{lineHeight: 1.3}}>
            {description}
          </Typography>
        </Stack>
      </AccordionSummary>
      <AccordionDetails sx={{pt: 0, pb: 2, px: 2}}>{children}</AccordionDetails>
    </Accordion>
  );
}

/**
 * The builder's left panel, laid out as the flow builder's: the title, a search over the components, and two
 * groups. Tabs orders the menu, shows and hides tabs, adds custom ones, and lists the selected tab's components;
 * Components is the catalog they are added from, in the panel itself.
 */
export default function LayoutPanel({
  applicationName,
  language,
  onChange,
  onPanelToggle,
  onSelect,
  readOnly,
  selection,
  tabs,
  text,
}: LayoutPanelProps): JSX.Element {
  const {t} = useTranslation('myAccountConfig');
  const [search, setSearch] = useState<string>('');
  const tab: MyAccountTab | undefined = tabs.find((item: MyAccountTab) => item.id === selection.tabId);

  const addComponent = (added: AddedComponent): void => {
    if (!tab) return;
    const base: string =
      added.section.type === 'credential'
        ? (added.section.attribute ?? 'credential')
        : (added.title ?? added.section.type);
    const section: MyAccountSection = {...added.section, id: uniqueId(base, usedIds(tabs))};
    let nextText: MyAccountText = text;
    if (section.type === 'link') {
      nextText = setText(nextText, language, `sections.${section.id}.title`, added.title ?? '');
      nextText = setText(nextText, language, `sections.${section.id}.description`, added.description ?? '');
    }
    onChange(addSection(tabs, tab.id, section), nextText);
    onSelect({tabId: tab.id, sectionId: section.id});
  };

  const searchLabel: string = t('panel.search', 'Search components (e.g. passkeys, link)');

  return (
    <>
      <BuilderPanelHeader
        title={t('page.title', 'My Account')}
        handle={applicationName}
        onPanelToggle={onPanelToggle}
        hidePanelTooltip={t('layout.hidePanel', 'Hide tabs and components')}
      />

      <Box sx={{pb: 1.5, flexShrink: 0}}>
        <TextField
          fullWidth
          size="small"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={searchLabel}
          slotProps={{
            htmlInput: {'aria-label': searchLabel, type: 'search'},
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon size={16} />
                </InputAdornment>
              ),
              endAdornment: search ? (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    onClick={() => setSearch('')}
                    aria-label={t('panel.clearSearch', 'Clear search')}
                  >
                    <XIcon size={14} />
                  </IconButton>
                </InputAdornment>
              ) : undefined,
            },
          }}
        />
      </Box>

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflow: 'hidden auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 1,
          mx: -2,
          px: 2,
        }}
      >
        <PanelSection
          id="tabs"
          icon={<PanelsTopLeft size={16} />}
          title={t('panel.tabs.title', 'Tabs')}
          description={t('panel.tabs.description', 'The menu, in order, with the components in the selected tab')}
        >
          <LayoutEditor
            tabs={tabs}
            text={text}
            language={language}
            selection={selection}
            readOnly={readOnly}
            onSelect={onSelect}
            onChange={onChange}
          />
        </PanelSection>

        {!readOnly && (
          <PanelSection
            id="components"
            icon={<BoxesIcon size={16} />}
            title={t('panel.components.title', 'Components')}
            description={t('panel.components.description', 'Ready-made parts of My Account, used as they are')}
          >
            <ComponentCatalog
              tab={tab}
              tabName={tab ? tabLabel(t, tab, text, language) : ''}
              search={search}
              onAdd={addComponent}
            />
          </PanelSection>
        )}
      </Box>
    </>
  );
}
