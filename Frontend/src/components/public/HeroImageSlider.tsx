import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { HERO_SLIDES } from "../../assets/mediaConfig";
import { SafeImage } from "../ui/SafeImage";

const SLIDE_INTERVAL_MS = 3000;

export function HeroImageSlider() {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const slides = HERO_SLIDES;
  const count = slides.length;

  // Append a clone of the first slide so the final slide wraps seamlessly right-to-left
  const trackSlides = useMemo(() => {
    if (count <= 1) return slides;
    return [...slides, slides[0]];
  }, [count, slides]);

  const [trackIndex, setTrackIndex] = useState(0);
  const [transitionEnabled, setTransitionEnabled] = useState(true);
  const [isDocumentHidden, setIsDocumentHidden] = useState(
    typeof document !== "undefined" ? document.hidden : false,
  );

  const rafRef = useRef<number | null>(null);

  const scheduleTransitionRestore = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = requestAnimationFrame(() => {
        setTransitionEnabled(true);
        rafRef.current = null;
      });
    });
  }, []);

  const handleTrackTransitionEnd = (
    e: React.TransitionEvent<HTMLDivElement>,
  ) => {
    if (e.target !== e.currentTarget || e.propertyName !== "transform") return;
    if (count <= 1) return;

    if (trackIndex >= count) {
      setTransitionEnabled(false);
      setTrackIndex(0);
      scheduleTransitionRestore();
    }
  };

  // Pause timer while browser tab is backgrounded so slide transitions stay smooth
  useEffect(() => {
    const handleVisibility = () => {
      setIsDocumentHidden(document.hidden);
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  // Automatically advance to the next slide every 5 seconds
  useEffect(() => {
    if (count <= 1 || isDocumentHidden || prefersReducedMotion) {
      return undefined;
    }
    const intervalId = window.setInterval(() => {
      setTransitionEnabled(true);
      setTrackIndex((prev) => (prev >= count ? count : prev + 1));
    }, SLIDE_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [count, isDocumentHidden, prefersReducedMotion]);

  // Safety fallback if transitionend is skipped by the browser
  useEffect(() => {
    if (count <= 1 || prefersReducedMotion || trackIndex < count) {
      return undefined;
    }
    const fallbackId = window.setTimeout(() => {
      setTransitionEnabled(false);
      setTrackIndex(0);
      scheduleTransitionRestore();
    }, 1400);

    return () => window.clearTimeout(fallbackId);
  }, [count, prefersReducedMotion, scheduleTransitionRestore, trackIndex]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  if (prefersReducedMotion) {
    const staticSlide = slides[0];
    return (
      <div
        className="w-full rounded-3xl bg-[#E5ECD9] border border-[#9CAF88]/70 p-3 sm:p-4 shadow-sm"
        aria-label="Aeterna Tech Labs international engineering and corporate office photograph"
      >
        <div className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden bg-[#FCFBF8] border border-[#181A17]/12">
          <SafeImage
            src={staticSlide.src}
            alt={staticSlide.alt}
            loading="eager"
            containerClassName="w-full h-full"
            className={`w-full h-full object-cover ${staticSlide.objectPositionClass ?? "object-center"}`}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className="w-full rounded-3xl bg-[#E5ECD9] border border-[#9CAF88]/70 p-3 sm:p-4 shadow-sm"
      aria-label="Aeterna Tech Labs international engineering, design, and corporate office slideshow"
    >
      <div className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden bg-[#FCFBF8] border border-[#181A17]/12 select-none">
        <div
          onTransitionEnd={handleTrackTransitionEnd}
          style={{ transform: `translate3d(-${trackIndex * 100}%, 0, 0)` }}
          className={`flex w-full h-full transform-gpu will-change-transform ${
            transitionEnabled
              ? "transition-transform duration-[1100ms] ease-in-out"
              : ""
          }`}
        >
          {trackSlides.map((slide, idx) => (
            <div
              key={`${slide.id}-${idx}`}
              className="w-full h-full shrink-0 pointer-events-none"
              aria-hidden={idx !== trackIndex}
            >
              <SafeImage
                src={slide.src}
                alt={slide.alt}
                loading="eager"
                containerClassName="w-full h-full"
                className={`w-full h-full object-cover ${slide.objectPositionClass ?? "object-center"}`}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
