'use client';

import React, { useState, useRef, useEffect } from 'react';
import type { GalleryProject, WallRect } from '@/data/projects';
import styles from './GalleryWall.module.css';

interface WallCalibratorProps {
  projects: GalleryProject[];
  stageRef: React.RefObject<HTMLDivElement | null>;
  onChangeRects: (rects: Record<string, WallRect>) => void;
}

interface DragState {
  slug: string;
  mode: 'move' | 'resize';
  startX: number;
  startY: number;
  originRect: WallRect;
}

function roundPct(value: number): number {
  return Number(Math.max(0, Math.min(100, value)).toFixed(2));
}

export function WallCalibrator({
  projects,
  stageRef,
  onChangeRects,
}: WallCalibratorProps) {
  const [rects, setRects] = useState<Record<string, WallRect>>(() =>
    Object.fromEntries(projects.map((p) => [p.slug, { ...p.wallRect }]))
  );
  const [selectedSlug, setSelectedSlug] = useState<string>(projects[0]?.slug ?? '');
  const dragRef = useRef<DragState | null>(null);

  useEffect(() => {
    onChangeRects(rects);
  }, [rects, onChangeRects]);

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      const stage = stageRef.current;
      if (!drag || !stage) {
        return;
      }
      const bounds = stage.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0) {
        return;
      }

      const dxPct = ((event.clientX - drag.startX) / bounds.width) * 100;
      const dyPct = ((event.clientY - drag.startY) / bounds.height) * 100;

      setRects((prev) => {
        const nextRect: WallRect =
          drag.mode === 'move'
            ? {
                left: roundPct(
                  Math.min(100 - drag.originRect.width, drag.originRect.left + dxPct)
                ),
                top: roundPct(
                  Math.min(100 - drag.originRect.height, drag.originRect.top + dyPct)
                ),
                width: drag.originRect.width,
                height: drag.originRect.height,
              }
            : {
                left: drag.originRect.left,
                top: drag.originRect.top,
                width: roundPct(
                  Math.max(2, Math.min(100 - drag.originRect.left, drag.originRect.width + dxPct))
                ),
                height: roundPct(
                  Math.max(2, Math.min(100 - drag.originRect.top, drag.originRect.height + dyPct))
                ),
              };
        return {
          ...prev,
          [drag.slug]: nextRect,
        };
      });
    };

    const handlePointerUp = () => {
      dragRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [stageRef]);

  const startDrag = (
    event: React.PointerEvent,
    slug: string,
    mode: 'move' | 'resize'
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const current = rects[slug];
    if (!current) {
      return;
    }
    setSelectedSlug(slug);
    dragRef.current = {
      slug,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      originRect: { ...current },
    };
  };

  return (
    <div className={styles.calibratorOverlay} data-testid="wall-calibrator-overlay">
      {projects.map((project) => {
        const rect = rects[project.slug] ?? project.wallRect;
        const isSelected = project.slug === selectedSlug;
        return (
          <div
            key={project.slug}
            className={`${styles.calibratorBox} ${isSelected ? styles.calibratorBoxSelected : ''}`}
            style={{
              left: `${rect.left}%`,
              top: `${rect.top}%`,
              width: `${rect.width}%`,
              height: `${rect.height}%`,
            }}
            onPointerDown={(e) => startDrag(e, project.slug, 'move')}
          >
            <span className={styles.calibratorLabel}>{project.catalogueNumber}</span>
            <span
              className={styles.calibratorResizeHandle}
              onPointerDown={(e) => startDrag(e, project.slug, 'resize')}
            />
          </div>
        );
      })}
    </div>
  );
}

export function WallCalibratorConsole({
  projects,
  rects,
  onReset,
}: {
  projects: GalleryProject[];
  rects: Record<string, WallRect>;
  onReset: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const snippet = JSON.stringify(
    projects.map((p) => ({
      catalogueNumber: p.catalogueNumber,
      slug: p.slug,
      wallRect: rects[p.slug] ?? p.wallRect,
    })),
    null,
    2
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <aside className={styles.calibratorPanel} aria-label="Development Frame Calibration Console">
      <div className={styles.calibratorPanelHeader}>
        <span>DEV CALIBRATION MODE (?calibrate=1) · DRAG SLOTS OR CORNER HANDLES TO TUNE % COORDS</span>
        <div className={styles.calibratorControls}>
          <button type="button" className={styles.calibratorBtn} onClick={handleCopy}>
            {copied ? 'Copied JSON Snippet' : 'Copy JSON Config'}
          </button>
          <button type="button" className={styles.calibratorBtn} onClick={onReset}>
            Reset Coords
          </button>
        </div>
      </div>
      <pre className={styles.calibratorOutput}>{snippet}</pre>
    </aside>
  );
}
