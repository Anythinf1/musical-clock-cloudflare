export type Player = {
  setOption?(module: string, option: string, value: unknown): void;
  getOptions?(): string[];
  unloadModule?(name: string): void;
  playVideo(): void; pauseVideo(): void; destroy(): void;
  mute(): void; unMute(): void; setVolume(value: number): void; getCurrentTime(): number;
  cueVideoById(value: { videoId: string; startSeconds: number }): void;
  loadVideoById(value: { videoId: string; startSeconds: number }): void;
};
type API = { Player: new (element: HTMLElement, options: {
  width: string; height: string; videoId: string;
  playerVars: Record<string, string | number>;
  events: { onApiChange?(): void; onReady(): void; onError(event: {data: number}): void; onAutoplayBlocked(): void; onStateChange(event: {data: number}): void };
}) => Player };
declare global { interface Window { YT?: API; onYouTubeIframeAPIReady?: () => void } }
let loading: Promise<API> | undefined;
export function loadYouTube(): Promise<API> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  return loading ??= new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => reject(new Error("YouTube could not load. Try a local audio file."));
    document.head.appendChild(script);
  });
}
