// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {Card, Typography} from '@thunderid/react';
import type {ReactElement} from 'react';
import {useTranslation} from 'react-i18next';
import type {AccountSection} from '../layout/accountLayout';

/** The host of an address, to name a link that has no title of its own. */
const hostOf = (url: string): string => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

/**
 * A card that opens an external page in a new tab. Its title and description are the configuration's
 * text for `sections.<id>.title` and `sections.<id>.description`.
 */
export default function LinkCard({section}: {section: AccountSection}): ReactElement {
  const {t} = useTranslation();
  const url: string = section.url ?? '';
  const description: string = t(`sections.${section.id}.description`, '');

  return (
    <Card variant="outlined" className="link-card">
      <Typography variant="h6" component="h3" fontWeight="semibold">
        {t(`sections.${section.id}.title`, hostOf(url))}
      </Typography>
      {description && (
        <Typography variant="body2" color="textSecondary">
          {description}
        </Typography>
      )}
      <a className="link-card-action" href={url} target="_blank" rel="noopener noreferrer">
        {t('link.open', 'Open')}
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M7 17L17 7" />
          <path d="M8 7h9v9" />
        </svg>
      </a>
    </Card>
  );
}
