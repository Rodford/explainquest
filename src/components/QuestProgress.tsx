"use client";

import { useLayoutEffect, useRef, useState } from "react";

type Props = { xp: number; levelSize: number };

export default function QuestProgress({ xp, levelSize }: Props) {
  const target = xp % levelSize;
  const previous = useRef({ xp, levelSize });
  const [shown, setShown] = useState(target);

  useLayoutEffect(() => {
    const prior = previous.current;
    previous.current = { xp, levelSize };
    // A first load, a repeated response or a correction is not a new reward.
    if (xp <= prior.xp || levelSize !== prior.levelSize ||
        !window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        !window.requestAnimationFrame) {
      setShown(target);
      return;
    }

    const from = prior.xp % levelSize;
    const levelUp = Math.floor(xp / levelSize) > Math.floor(prior.xp / levelSize);
    let frame: number;
    const start = performance.now();
    const fill = (a: number, b: number, fraction: number) =>
      a + (b - a) * (1 - (1 - fraction) ** 3);

    function draw(now: number) {
      const elapsed = Math.max(0, now - start);
      if (elapsed < 550) {
        setShown(fill(from, levelUp ? levelSize : target, elapsed / 550));
      } else if (levelUp && elapsed < 800) {
        // Briefly show the completed level before displaying the new remainder.
        setShown(levelSize);
      } else if (levelUp && target > 0 && elapsed < 1150) {
        setShown(fill(0, target, (elapsed - 800) / 350));
      } else {
        setShown(target);
        return;
      }
      frame = requestAnimationFrame(draw);
    }

    setShown(from);
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [xp, levelSize, target]);

  return <progress aria-label="XP toward next level" aria-valuenow={target}
    aria-valuetext={`${target} of ${levelSize} XP toward the next level`}
    value={shown} max={levelSize} />;
}
