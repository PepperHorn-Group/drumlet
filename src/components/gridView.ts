import type { DragEvent } from 'react';
import type { GridLayout } from './gridLayout.js';
import type { SectionHeading, Track, VelMode } from '../state/sequencerReducer.js';
import type { Sticking } from '../state/typesSticking.js';

export interface PadRef {
  page: number;
  trackIndex: number;
  step: number;
}

/** What the rows can do. It never changes, so that a new handler in the app doesn't redraw them. */
export interface GridActions {
  selectBar: (page: number) => void;
  toggle: (pad: PadRef, clear?: boolean) => void;
  setSticking: (pad: PadRef, sticking: Sticking) => void;
  openSplit: (pad: PadRef) => void;
  togglePart: (pad: PadRef, part: number) => void;
  clearPart: (pad: PadRef, part: number) => void;
  selectStep: (page: number, step: number) => void;
  editHeading: (page: number, step: number, slot: HTMLElement) => void;
  dragHeading: (page: number, heading: SectionHeading, event: DragEvent) => void;
  dragHeadingOver: (page: number, event: DragEvent) => void;
  dropHeading: (page: number, step: number) => void;
  dragHeadingEnd: () => void;
  toggleExpand: (trackIndex: number) => void;
  changeProp: (trackIndex: number, prop: keyof Track, value: unknown) => void;
  changeVelMode: (trackIndex: number, mode: VelMode) => void;
  openSoundPicker: (trackIndex: number) => void;
  dropFile: (file: File, trackIndex: number) => void;
  pickForDelete: (trackIndex: number) => void;
}

/** How every row is drawn. It changes with the window, the meter and the tools, and never while the groove plays. */
export interface GridView {
  layout: GridLayout;
  md: boolean;
  stepsPerBar: number;
  stepsPerBeat: number;
  /** Where the beat markers change, and what the counts go by. */
  gridBeat: number;
  barsPerPage: number;
  /** Bars have their names, and the selected one is marked. */
  named: boolean;
  colWidth: string;
  /** Step numbers or counts, for a page. */
  counts: string[];
  /** Counts on the beat stand out. */
  strongBeats: boolean;
  fontSize: number;
  canSelectStep: boolean;
  canStick: boolean;
}

/** The heading that shows on a step: the last one, when an old groove has several. */
export function headingAt(headings: SectionHeading[] | undefined, step: number) {
  return headings?.filter(heading => heading.step === step).at(-1);
}
