import React, { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Check, X } from "lucide-react";
import "./tour.css";

import type { Tip } from "./GuideSteps";
export default function Tour({
  tips,
  close,
  name,
}: {
  tips: Tip[];
  close: () => void;
  name: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    box = useRef<HTMLDivElement>(null),
    ring = useRef<HTMLDivElement>(null);
  const [steps] = useState(() =>
    tips.filter(([selector]) => document.querySelector(selector)),
  );
  const [i, step] = useState(0);
  const last = i === steps.length - 1;
  useLayoutEffect(() => {
    const d = dialog.current!,
      y = window.scrollY;
    const scrollables = Array.from(
      document.querySelectorAll<HTMLElement>(".fusionBody,.parts,.twin"),
    ).map((el) => ({ el, y: el.scrollTop, x: el.scrollLeft }));
    d.showModal();
    return () => {
      d.close();
      window.scrollTo(0, y);
      scrollables.forEach(({ el, x, y }) => el.scrollTo(x, y));
    };
  }, []);
  useLayoutEffect(() => {
    const anchor = document.querySelector<HTMLElement>(steps[i][0])!;
    const pop = box.current!,
      outline = ring.current!;
    const pane = anchor.closest(".fusionBody");
    function position() {
      const w = window.innerWidth,
        h = window.innerHeight;
      const rect = anchor.getBoundingClientRect();
      const clip = pane?.getBoundingClientRect();
      const x = Math.max(5, rect.left - 5),
        y = Math.max(5, clip?.top ?? 0, rect.top - 5);
      const right = Math.min(w - 5, rect.right + 5),
        bottom = Math.min(h - 5, clip?.bottom ?? h, rect.bottom + 5);
      Object.assign(outline.style, {
        left: x + "px",
        top: y + "px",
        width: right - x + "px",
        height: bottom - y + "px",
      });
      const width = pop.offsetWidth,
        height = pop.offsetHeight;
      const below =
        h - bottom >= height + 26 || (y < height + 26 && h - bottom > y);
      const left = Math.max(
        12,
        Math.min(w - width - 12, (x + right - width) / 2),
      );
      const top = Math.max(
        12,
        Math.min(h - height - 12, below ? bottom + 15 : y - height - 15),
      );
      pop.style.left = left + "px";
      pop.style.top = top + "px";
      pop.style.setProperty(
        "--tip",
        Math.max(22, Math.min(width - 22, (x + right) / 2 - left)) + "px",
      );
      pop.dataset.side = below ? "below" : "above";
    }
    anchor.scrollIntoView({
      block: "center",
      inline: "nearest",
      behavior: "instant",
    });
    pop
      .querySelector<HTMLButtonElement>(".primary")
      ?.focus({ preventScroll: true });
    position();
    const observer = new ResizeObserver(position);
    observer.observe(anchor);
    observer.observe(pop);
    window.addEventListener("resize", position);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
    };
  }, [i, steps]);
  return createPortal(
    <dialog
      className="tour"
      ref={dialog}
      aria-labelledby="tip-title"
      aria-describedby="tip-copy"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLSelectElement) return;
        if (e.key === "ArrowRight" && !last) step(i + 1);
        if (e.key === "ArrowLeft" && i) step(i - 1);
      }}
    >
      <div className="spotlight" ref={ring} />
      <div className="tipBox" ref={box}>
        <div className="tipHead">
          <small>
            {name} · {i + 1} of {steps.length}
          </small>
          <button aria-label="Close tour" onClick={close}>
            <X />
          </button>
        </div>
        <div className="tourMeter">
          <i style={{ width: ((i + 1) * 100) / steps.length + "%" }} />
        </div>
        <div aria-live="polite" aria-atomic="true">
          <h2 id="tip-title">{steps[i][1]}</h2>
          <p id="tip-copy">{steps[i][2]}</p>
        </div>
        <div className="tipButtons">
          <label className="jump">
            Steps ▾
            <select
              aria-label="Jump to step"
              value={i}
              onChange={(e) => step(+e.target.value)}
            >
              {steps.map((s, n) => (
                <option value={n} key={n}>
                  {n + 1}. {s[1]}
                </option>
              ))}
            </select>
          </label>
          <button onClick={close}>Skip tour</button>
          <div className="grow" />
          {i > 0 && <button onClick={() => step(i - 1)}>Back</button>}
          <button
            className="primary"
            autoFocus
            onClick={() => (last ? close() : step(i + 1))}
          >
            {last ? (
              <>
                Finish <Check />
              </>
            ) : (
              <>
                Next <ArrowRight />
              </>
            )}
          </button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
