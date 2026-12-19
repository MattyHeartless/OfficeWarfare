import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';

/** Mezcla clips sobre un conjunto separado de huesos del mismo personaje. */
export class AvatarAnimationLayer {
  private active = new Map<AnimationGroup, number>();
  current: AnimationGroup | null = null;
  private paused = false;

  constructor(readonly clips: readonly AnimationGroup[]) {}

  update(name: string, speed: number, elapsed: number, loop = true) {
    const next = this.clips.find((clip) => clip.name === name);
    if (!next) throw new Error(`Falta la animación de personaje ${name}.`);
    if (next !== this.current) {
      const initial = this.current ? 0 : 1;
      if (!this.active.has(next)) {
        next.start(loop, speed);
        next.setWeightForAllAnimatables(initial);
        this.active.set(next, initial);
      }
      this.current = next;
    }
    next.speedRatio = speed;
    const blend = 1 - Math.exp(-elapsed / 0.07);
    for (const [clip, weight] of this.active) {
      const target = clip === next ? 1 : 0;
      const updated = weight + (target - weight) * blend;
      clip.setWeightForAllAnimatables(updated);
      this.active.set(clip, updated);
      if (clip !== next && updated < 0.001) {
        clip.stop();
        this.active.delete(clip);
      }
    }
  }

  /** Congela los clips en marcha (personajes lejanos que no se ven) y los suelta al volver, para no gastar en animar lo que nadie mira. */
  setPaused(paused: boolean) {
    if (paused === this.paused) return;
    this.paused = paused;
    for (const clip of this.active.keys()) { if (paused) clip.pause(); else clip.play(clip.loopAnimation); }
  }

  snapshot() {
    return [...this.active].map(([clip, weight]) => ({ clip: clip.name, weight }));
  }

  dispose() {
    for (const clip of this.clips) clip.dispose();
    this.active.clear();
  }
}
