import { motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  Code2,
  FileText,
  Layers,
  Lightbulb,
  MessageSquare,
  Palette,
  Rocket,
  Sparkles,
} from 'lucide-react';

interface ProcessIllustration2DProps {
  activeStep: number; // 0 to 4
}

export function ProcessIllustration2D({ activeStep }: ProcessIllustration2DProps) {
  const prefersReducedMotion = useReducedMotion();

  const stepLabels = [
    '01 — Info Gathering',
    '02 — Planning',
    '03 — Design',
    '04 — Development',
    '05 — Testing & Launch',
  ];

  return (
    <div
      className="relative w-full rounded-3xl bg-[#F7F5EF] border border-[#D8D2C2] p-5 sm:p-7 overflow-hidden"
      aria-label={`2D workflow illustration showing ${stepLabels[activeStep]}`}
    >
      {/* Subtle 2D background grid & brand shapes (strictly 2D) */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none opacity-45"
        viewBox="0 0 600 440"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <pattern id="aeterna-dot-grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.2" fill="#9CAF88" />
          </pattern>
        </defs>
        <rect width="600" height="440" fill="url(#aeterna-dot-grid)" />
        <circle cx="515" cy="72" r="78" fill="#E5ECD9" />
        <circle cx="84" cy="366" r="64" fill="#FDECE9" />
      </svg>

      {/* Top Stage Header Strip */}
      <div className="relative z-10 flex items-center justify-between gap-3 mb-5 pb-3 border-b border-[#D8D2C2]">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#E8412C]" aria-hidden="true" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#9CAF88]" aria-hidden="true" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#181A17]" aria-hidden="true" />
          <span className="ml-2 text-xs font-mono font-semibold text-[#39462D] tabular-nums">
            {stepLabels[activeStep]}
          </span>
        </div>
        <span className="text-xs font-semibold text-[#E8412C] tabular-nums">
          Step {activeStep + 1} of 5
        </span>
      </div>

      {/* Main 2D Composition: Flat 2D Laptop + Flat 2D Smartphone + Floating 2D UI Cards */}
      <div className="relative z-10 grid grid-cols-12 gap-4 items-end min-h-[290px] sm:min-h-[320px]">
        {/* Left/Center: 2D Laptop Frame */}
        <div className="col-span-12 sm:col-span-8 flex flex-col">
          {/* Floating Step-Specific 2D Badges above Laptop */}
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <motion.div
              animate={
                prefersReducedMotion
                  ? undefined
                  : {
                      y: activeStep === 0 ? [0, -5, 0] : 0,
                      scale: activeStep === 0 ? 1.04 : 1,
                    }
              }
              transition={{ duration: 2.2, repeat: activeStep === 0 ? Infinity : 0 }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                activeStep === 0
                  ? 'bg-[#E8412C] text-[#F7F5EF] border-[#E8412C]'
                  : 'bg-[#FCFBF8] text-[#181A17] border-[#D8D2C2]'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Goals</span>
            </motion.div>

            <motion.div
              animate={
                prefersReducedMotion
                  ? undefined
                  : {
                      y: activeStep === 1 ? [0, -5, 0] : 0,
                      scale: activeStep === 1 ? 1.04 : 1,
                    }
              }
              transition={{ duration: 2.4, repeat: activeStep === 1 ? Infinity : 0 }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                activeStep === 1
                  ? 'bg-[#9CAF88] text-[#181A17] border-[#7E9468]'
                  : 'bg-[#FCFBF8] text-[#181A17] border-[#D8D2C2]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Wireframe</span>
            </motion.div>

            <motion.div
              animate={
                prefersReducedMotion
                  ? undefined
                  : {
                      y: activeStep === 2 ? [0, -5, 0] : 0,
                      scale: activeStep === 2 ? 1.04 : 1,
                    }
              }
              transition={{ duration: 2.4, repeat: activeStep === 2 ? Infinity : 0 }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                activeStep === 2
                  ? 'bg-[#E8412C] text-[#F7F5EF] border-[#E8412C]'
                  : 'bg-[#FCFBF8] text-[#181A17] border-[#D8D2C2]'
              }`}
            >
              <Palette className="w-3.5 h-3.5" aria-hidden="true" />
              <span>UI Kit</span>
            </motion.div>

            <motion.div
              animate={
                prefersReducedMotion
                  ? undefined
                  : {
                      y: activeStep === 3 ? [0, -5, 0] : 0,
                      scale: activeStep === 3 ? 1.04 : 1,
                    }
              }
              transition={{ duration: 2.4, repeat: activeStep === 3 ? Infinity : 0 }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                activeStep === 3
                  ? 'bg-[#181A17] text-[#F7F5EF] border-[#181A17]'
                  : 'bg-[#FCFBF8] text-[#181A17] border-[#D8D2C2]'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Build</span>
            </motion.div>
          </div>

          {/* Flat 2D Laptop Screen */}
          <div className="rounded-2xl border-2 border-[#181A17] bg-[#181A17] p-2.5 shadow-sm">
            <div className="rounded-xl bg-[#FCFBF8] border border-[#D8D2C2] overflow-hidden">
              {/* Browser Header inside 2D Laptop */}
              <div className="px-3 py-2 bg-[#E5ECD9] border-b border-[#D8D2C2] flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#E8412C]" />
                  <span className="w-2 h-2 rounded-full bg-[#9CAF88]" />
                  <span className="w-2 h-2 rounded-full bg-[#181A17]/40" />
                </div>
                <div className="h-2.5 w-28 rounded-full bg-[#FCFBF8] border border-[#D8D2C2]" />
                <span className="text-[10px] font-mono text-[#39462D]">2D UI</span>
              </div>

              {/* Dynamic Step Canvas inside 2D Laptop */}
              <div className="p-4 min-h-[175px] flex flex-col justify-between gap-3">
                {activeStep === 0 && (
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-3"
                  >
                    <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#E5ECD9] border border-[#9CAF88]">
                      <MessageSquare className="w-4 h-4 text-[#181A17] shrink-0" />
                      <div className="flex-1 space-y-1">
                        <div className="h-2.5 w-3/4 rounded bg-[#181A17]" />
                        <div className="h-2 w-1/2 rounded bg-[#39462D]/50" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="p-2.5 rounded-xl bg-[#FDECE9] border border-[#E8412C]/35 flex items-center gap-2">
                        <FileText className="w-4 h-4 text-[#E8412C] shrink-0" />
                        <span className="text-[11px] font-semibold text-[#181A17]">Scope Brief</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[#F7F5EF] border border-[#D8D2C2] flex items-center gap-2">
                        <Lightbulb className="w-4 h-4 text-[#7E9468] shrink-0" />
                        <span className="text-[11px] font-semibold text-[#181A17]">User Goals</span>
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeStep === 1 && (
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="px-2.5 py-1.5 rounded-lg border-2 border-dashed border-[#7E9468] bg-[#E5ECD9]/60 text-[11px] font-semibold text-[#181A17]">
                        Sitemap
                      </div>
                      <div className="flex-1 h-0.5 bg-[#9CAF88]" />
                      <div className="px-2.5 py-1.5 rounded-lg border-2 border-dashed border-[#E8412C] bg-[#FDECE9] text-[11px] font-semibold text-[#181A17]">
                        Flows
                      </div>
                      <div className="flex-1 h-0.5 bg-[#9CAF88]" />
                      <div className="px-2.5 py-1.5 rounded-lg border-2 border-dashed border-[#181A17]/40 bg-[#F7F5EF] text-[11px] font-semibold text-[#181A17]">
                        Timeline
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="h-16 rounded-lg border border-dashed border-[#9CAF88] bg-[#F7F5EF] p-2 space-y-1.5">
                        <div className="h-2 w-8 rounded bg-[#9CAF88]" />
                        <div className="h-6 rounded bg-[#E5ECD9]" />
                      </div>
                      <div className="h-16 rounded-lg border border-dashed border-[#E8412C]/50 bg-[#FDECE9]/50 p-2 space-y-1.5">
                        <div className="h-2 w-10 rounded bg-[#E8412C]" />
                        <div className="h-6 rounded bg-[#F7F5EF]" />
                      </div>
                      <div className="h-16 rounded-lg border border-dashed border-[#9CAF88] bg-[#F7F5EF] p-2 space-y-1.5">
                        <div className="h-2 w-9 rounded bg-[#39462D]" />
                        <div className="h-6 rounded bg-[#E5ECD9]" />
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeStep === 2 && (
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-3"
                  >
                    <div className="rounded-xl bg-[#9CAF88] p-3 text-[#181A17] flex items-center justify-between">
                      <div className="space-y-1">
                        <div className="h-2.5 w-24 rounded bg-[#181A17]" />
                        <div className="h-2 w-16 rounded bg-[#181A17]/55" />
                      </div>
                      <span className="px-2.5 py-1 rounded-md bg-[#E8412C] text-[#F7F5EF] text-[10px] font-bold">
                        CTA
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-[#9CAF88] border border-[#181A17]/15" title="Sage Green" />
                      <span className="w-7 h-7 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2]" title="Warm Ivory" />
                      <span className="w-7 h-7 rounded-lg bg-[#E8412C]" title="Coral Red" />
                      <span className="text-[11px] font-semibold text-[#52584D] ml-1">
                        Brand Tokens Applied
                      </span>
                    </div>
                  </motion.div>
                )}

                {activeStep === 3 && (
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-2.5"
                  >
                    <div className="rounded-xl bg-[#181A17] p-3 font-mono text-[11px] text-[#F7F5EF] space-y-1">
                      <div className="text-[#9CAF88]">&lt;ResponsiveLayout&gt;</div>
                      <div className="pl-3 text-[#F7F5EF]/85">&lt;Header sticky /&gt;</div>
                      <div className="pl-3 text-[#E8412C]">&lt;ActionCTA variant=&quot;coral&quot; /&gt;</div>
                      <div className="text-[#9CAF88]">&lt;/ResponsiveLayout&gt;</div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#39462D]">
                      <span>Components Synced</span>
                      <span className="font-mono text-[#E8412C]">100% Responsive</span>
                    </div>
                  </motion.div>
                )}

                {activeStep === 4 && (
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-3"
                  >
                    <div className="p-3 rounded-xl bg-[#E5ECD9] border border-[#7E9468] flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <CheckCircle2 className="w-5 h-5 text-[#39462D]" />
                        <div>
                          <p className="text-xs font-bold text-[#181A17]">QA & Speed Passed</p>
                          <p className="text-[10px] text-[#39462D]">Desktop · Tablet · Mobile Ready</p>
                        </div>
                      </div>
                      <motion.div
                        animate={prefersReducedMotion ? undefined : { y: [0, -4, 0] }}
                        transition={{ duration: 1.8, repeat: Infinity }}
                        className="w-8 h-8 rounded-lg bg-[#E8412C] text-[#F7F5EF] flex items-center justify-center"
                      >
                        <Rocket className="w-4 h-4" />
                      </motion.div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-semibold">
                      <div className="py-1.5 rounded-lg bg-[#FCFBF8] border border-[#D8D2C2] text-[#181A17]">
                        99 Speed
                      </div>
                      <div className="py-1.5 rounded-lg bg-[#FCFBF8] border border-[#D8D2C2] text-[#181A17]">
                        AA Contrast
                      </div>
                      <div className="py-1.5 rounded-lg bg-[#E8412C] text-[#F7F5EF]">
                        Live Launch
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* Progress Bar across 2D Laptop Screen Bottom */}
                <div className="pt-2 border-t border-[#D8D2C2] flex items-center gap-2">
                  <div className="flex-1 h-2 rounded-full bg-[#EBE6D8] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#E8412C] transition-all duration-300"
                      style={{ width: `${(activeStep + 1) * 20}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-mono font-semibold text-[#181A17] tabular-nums">
                    {(activeStep + 1) * 20}%
                  </span>
                </div>
              </div>
            </div>
          </div>
          {/* Flat 2D Laptop Base */}
          <div className="mx-auto w-[92%] h-2.5 rounded-b-xl bg-[#9CAF88] border-x-2 border-b-2 border-[#181A17]" />
        </div>

        {/* Right: Flat 2D Smartphone Frame showing Responsive Mobile Website */}
        <div className="col-span-12 sm:col-span-4 flex justify-center sm:justify-end">
          <div className="w-[175px] rounded-[24px] border-2 border-[#181A17] bg-[#181A17] p-2 shadow-sm animate-float-slow">
            <div className="rounded-[16px] bg-[#FCFBF8] overflow-hidden border border-[#D8D2C2]">
              <div className="px-3 py-2 bg-[#9CAF88] flex items-center justify-between">
                <span className="w-6 h-1.5 rounded-full bg-[#181A17]/30" />
                <span className="text-[9px] font-mono font-bold text-[#181A17]">MOBILE</span>
              </div>
              <div className="p-3 space-y-2.5">
                <div className="rounded-lg bg-[#E5ECD9] p-2.5 space-y-1.5">
                  <div className="h-2 w-16 rounded bg-[#181A17]" />
                  <div className="h-1.5 w-24 rounded bg-[#39462D]/50" />
                  <div className="pt-1">
                    <span className="inline-block px-2 py-0.5 rounded bg-[#E8412C] text-[#F7F5EF] text-[9px] font-bold">
                      {activeStep === 4 ? 'Launched' : 'Responsive'}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="h-10 rounded-lg bg-[#F7F5EF] border border-[#D8D2C2] p-1.5">
                    <div className="w-3 h-3 rounded bg-[#9CAF88] mb-1" />
                    <div className="h-1.5 w-8 rounded bg-[#181A17]/40" />
                  </div>
                  <div className="h-10 rounded-lg bg-[#FDECE9] border border-[#E8412C]/30 p-1.5">
                    <div className="w-3 h-3 rounded bg-[#E8412C] mb-1" />
                    <div className="h-1.5 w-8 rounded bg-[#181A17]/40" />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-[#D8D2C2] text-[9px] font-semibold text-[#52584D]">
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="w-2.5 h-2.5 text-[#E8412C]" />
                    Sync Ready
                  </span>
                  <span className="font-mono text-[#181A17]">0{activeStep + 1}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
