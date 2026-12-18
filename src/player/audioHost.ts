// SPDX-License-Identifier: MIT
export interface PlaybackOwner {
  stop(): void;
}

export interface PlayerAudioHost {
  readonly context: AudioContext;
  claim(owner: PlaybackOwner): void;
  release(owner: PlaybackOwner): void;
}
