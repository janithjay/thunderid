// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

import {useEffect, useState, type ReactElement} from 'react';
import type {PreviewSelection} from './protocol';
import type {PreviewRegionKind} from '../components/PreviewRegion';

interface Region {
  id: string;
  kind: PreviewRegionKind;
}

interface Box {
  height: number;
  left: number;
  top: number;
  width: number;
}

interface PreviewOverlayProps {
  accent: string;
  labels: Record<string, string>;
  onSelect: (selection: PreviewSelection) => void;
  selection: PreviewSelection;
  /** The tab shown, which a selected component belongs to. */
  tabId: string;
}

const regionOf = (target: EventTarget | null): Region | null => {
  const element: Element | null = target instanceof Element ? target.closest('[data-preview-kind]') : null;
  const kind = element?.getAttribute('data-preview-kind') as PreviewRegionKind | null;
  const id: string | null | undefined = element?.getAttribute('data-preview-id');
  return kind && id ? {kind, id} : null;
};

// A region's element takes no part in the layout (`display: contents`), so it is measured by its children.
const boxOf = (region: Region | null): Box | null => {
  if (!region) return null;
  const element: Element | null = document.querySelector(
    `[data-preview-kind="${region.kind}"][data-preview-id="${CSS.escape(region.id)}"]`,
  );
  const rects: DOMRect[] = Array.from(element?.children ?? []).map((child: Element) => child.getBoundingClientRect());
  if (rects.length === 0) return null;
  const left: number = Math.min(...rects.map((rect: DOMRect) => rect.left));
  const top: number = Math.min(...rects.map((rect: DOMRect) => rect.top));
  return {
    left,
    top,
    width: Math.max(...rects.map((rect: DOMRect) => rect.right)) - left,
    height: Math.max(...rects.map((rect: DOMRect) => rect.bottom)) - top,
  };
};

const sameRegion = (a: Region | null, b: Region | null): boolean => a?.kind === b?.kind && a?.id === b?.id;

/**
 * Outlines the tab or component under the pointer and the selected one, and names them, as the Console's other
 * previews do. A click selects the region under it instead of acting on the page, so nothing in the preview
 * navigates or submits.
 */
export default function PreviewOverlay({
  accent,
  labels,
  onSelect,
  selection,
  tabId,
}: PreviewOverlayProps): ReactElement {
  const [hovered, setHovered] = useState<Region | null>(null);
  // Bumped when the page scrolls or resizes, so the outlines are measured again.
  const [, setFrame] = useState<number>(0);
  const selected: Region = selection.sectionId
    ? {kind: 'section', id: selection.sectionId}
    : {kind: 'tab', id: selection.tabId};

  useEffect(() => {
    const onMove = (event: MouseEvent): void => {
      const region: Region | null = regionOf(event.target);
      setHovered((current: Region | null) => (sameRegion(current, region) ? current : region));
    };
    const onLeave = (): void => setHovered(null);
    const onClick = (event: MouseEvent): void => {
      event.preventDefault();
      event.stopPropagation();
      const region: Region | null = regionOf(event.target);
      if (region) {
        onSelect(region.kind === 'tab' ? {tabId: region.id} : {tabId, sectionId: region.id});
      }
    };
    const onSubmit = (event: Event): void => event.preventDefault();
    const remeasure = (): void => setFrame((frame: number) => frame + 1);
    const observer = new ResizeObserver(remeasure);
    observer.observe(document.body);

    document.addEventListener('mousemove', onMove);
    document.documentElement.addEventListener('mouseleave', onLeave);
    document.addEventListener('click', onClick, true);
    document.addEventListener('submit', onSubmit, true);
    window.addEventListener('scroll', remeasure, true);
    return (): void => {
      observer.disconnect();
      document.removeEventListener('mousemove', onMove);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('submit', onSubmit, true);
      window.removeEventListener('scroll', remeasure, true);
    };
  }, [onSelect, tabId]);

  const outline = (region: Region | null, active: boolean): ReactElement | null => {
    const box: Box | null = boxOf(region);
    if (!region || !box) return null;
    return (
      <div
        key={`${active ? 'selected' : 'hovered'}-${region.kind}-${region.id}`}
        className={`preview-outline${active ? ' preview-outline--selected' : ''}`}
        style={{
          left: box.left - 3,
          top: box.top - 3,
          width: box.width + 6,
          height: box.height + 6,
          borderColor: accent,
        }}
      >
        <span className="preview-outline-label" style={{background: accent}}>
          {labels[`${region.kind}:${region.id}`] ?? region.id}
        </span>
      </div>
    );
  };

  return (
    <div className="preview-overlay" aria-hidden="true">
      {outline(selected, true)}
      {!sameRegion(hovered, selected) && outline(hovered, false)}
    </div>
  );
}
