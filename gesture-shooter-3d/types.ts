export interface Coordinates {
  x: number;
  y: number;
}

export interface HandGesture {
  cursor: Coordinates; // 0-1 normalized screen coordinates for game aim (midpoint)
  indexTip: Coordinates; // 0-1 normalized coordinates of index finger tip for video overlay
  isLeftClick: boolean; // Index finger flick up
  isRightClick: boolean; // Thumb flick down
  detected: boolean;
}

export interface Target {
  id: string;
  position: [number, number, number];
  active: boolean;
  points: number;
}

export enum GameState {
  LOADING = 'LOADING',
  MENU = 'MENU',
  PLAYING = 'PLAYING',
  GAME_OVER = 'GAME_OVER'
}