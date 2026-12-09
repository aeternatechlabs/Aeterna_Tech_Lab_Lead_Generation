import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Headphones,
  Layers,
  LayoutTemplate,
  MonitorSmartphone,
  Palette,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  DEVELOPMENT_PROCESS_STEPS,
  PROCESS_INTRO,
  PUBLIC_SERVICES,
  WHY_CHOOSE_POINTS,
} from "../../data/mockData";
import { AGENCY_MEDIA } from "../../assets/mediaConfig";
import { SafeImage } from "../../components/ui/SafeImage";
import { ProcessIllustration2D } from "../../components/public/ProcessIllustration2D";
import { HeroImageSlider } from "../../components/public/HeroImageSlider";

const SERVICE_ICONS = {
  Smartphone,
  MonitorSmartphone,
  ShoppingCart,
  LayoutTemplate,
  Palette,
};

const WHY_ICONS = [
  Users,
  MonitorSmartphone,
  ShieldCheck,
  TrendingUp,
  Cpu,
  Headphones,
];

export function HomePage() {
  const prefersReducedMotion = useReducedMotion();
  const [activeProcessStep, setActiveProcessStep] = useState(0);
  const processStepRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Scroll-triggered highlighting for the 5 development steps
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const idx = Number((entry.target as HTMLElement).dataset.stepIndex);
            if (!Number.isNaN(idx)) {
              setActiveProcessStep(idx);
            }
          }
        });
      },
      { threshold: 0.55, rootMargin: "-10% 0px -25% 0px" },
    );

    processStepRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  const currentStep = DEVELOPMENT_PROCESS_STEPS[activeProcessStep];

  return (
    <div className="w-full overflow-x-hidden">
      {/* A. HERO SECTION */}
      <section className="relative w-full bg-[#F7F5EF] border-b border-[#D8D2C2] overflow-hidden">
        {/* Subtle 2D Decorative Brand Shapes */}
        <div
          aria-hidden="true"
          className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#9CAF88]/30 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 w-72 h-72 rounded-tr-[120px] bg-[#E5ECD9] pointer-events-none"
        />

        <div className="relative z-10 w-full px-5 sm:px-8 lg:px-14 py-12 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-10 items-center">
            {/* Left Copy Block */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="lg:col-span-5 flex flex-col justify-center gap-6"
            >
              <div className="flex items-center gap-2.5 text-sm font-semibold text-[#39462D]">
                <span
                  className="w-6 h-0.5 bg-[#E8412C] rounded-full"
                  aria-hidden="true"
                />
                <span>Aeterna Tech Labs</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#E8412C]">
                  Web, Mobile & Digital Studio
                </span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl xl:text-[52px] font-extrabold tracking-tight leading-[1.08] text-[#181A17] text-balance max-w-xl">
                Building Digital Experiences That Move Businesses Forward.
              </h1>

              <p className="text-base sm:text-lg text-[#52584D] leading-relaxed max-w-xl">
                We create modern websites, mobile applications, and digital
                solutions that help businesses grow, connect with customers, and
                build a stronger digital presence.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link
                  to="/our-services"
                  className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] rounded-xl transition-all duration-150 shadow-sm whitespace-nowrap shrink-0"
                >
                  <span>Explore Our Services</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </Link>

                <Link
                  to="/reach-us"
                  className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-[#181A17] bg-[#9CAF88] hover:bg-[#7E9468] rounded-xl transition-all duration-150 whitespace-nowrap shrink-0"
                >
                  <span>Contact Us</span>
                </Link>
              </div>

              {/* Clean unboxed capabilities summary */}
              <div className="pt-4 border-t border-[#D8D2C2] flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-[#52584D]">
                <span>Mobile Apps</span>
                <span aria-hidden="true">·</span>
                <span>Responsive Web</span>
                <span aria-hidden="true">·</span>
                <span>E-Commerce Stores</span>
                <span aria-hidden="true">·</span>
                <span>Custom CMS</span>
                <span aria-hidden="true">·</span>
                <span>Brand Web Design</span>
              </div>
            </motion.div>

            {/* Right Visual Composition: Single Horizontal Landscape Image Slider */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.08 }}
              className="lg:col-span-7 flex"
            >
              <HeroImageSlider />
            </motion.div>
          </div>
        </div>
      </section>

      {/* B. ABOUT AETERNA TECH LABS */}
      <section className="w-full bg-[#E5ECD9] border-b border-[#9CAF88]/50">
        <div className="w-full px-5 sm:px-8 lg:px-14 py-16 sm:py-22">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-6">
              <div className="relative rounded-3xl bg-[#FCFBF8] p-3 border border-[#9CAF88]/60">
                <SafeImage
                  src={AGENCY_MEDIA.aboutTeam.src}
                  alt={AGENCY_MEDIA.aboutTeam.alt}
                  containerClassName="w-full aspect-[4/3] rounded-2xl"
                  className="w-full h-full object-cover"
                />
                <div className="mt-3 px-3 py-2.5 rounded-xl bg-[#181A17] text-[#F7F5EF] flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#9CAF88]">
                    About Aeterna Tech Labs
                  </span>
                  <span className="text-[#F7F5EF]/80">
                    Design · Engineering · Launch
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-5">
              <p className="text-sm font-semibold text-[#E8412C]">Who We Are</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#181A17] text-balance">
                Turning Ideas Into Digital Solutions
              </h2>
              <p className="text-base sm:text-lg text-[#272B24] leading-relaxed">
                At Aeterna Tech Labs, we help businesses transform their ideas
                into meaningful digital experiences. From designing responsive
                websites to developing mobile applications and scalable digital
                platforms, we focus on creating solutions that combine
                functionality, performance, and great user experiences.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="rounded-2xl bg-[#FCFBF8] border border-[#9CAF88]/60 p-4">
                  <p className="text-sm font-bold text-[#181A17]">
                    Web & Commerce Craft
                  </p>
                  <p className="text-xs text-[#52584D] mt-1 leading-relaxed">
                    Responsive sites, custom CMS platforms, and
                    conversion-focused stores.
                  </p>
                </div>
                <div className="rounded-2xl bg-[#9CAF88] border border-[#7E9468] p-4">
                  <p className="text-sm font-bold text-[#181A17]">
                    Mobile & Brand Systems
                  </p>
                  <p className="text-xs text-[#181A17]/85 mt-1 leading-relaxed">
                    Fast mobile apps and expressive web designs built for
                    everyday usability.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* C. OUR SERVICES (Exact 5 Services, Asymmetric Colourful Layout) */}
      <section className="w-full bg-[#F7F5EF] border-b border-[#D8D2C2]">
        <div className="w-full px-5 sm:px-8 lg:px-14 py-16 sm:py-24">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
            <div className="space-y-3 max-w-2xl">
              <p className="text-sm font-semibold text-[#E8412C]">
                Our Services
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#181A17] text-balance">
                Five Focused Capabilities for Digital Growth
              </h2>
            </div>
            <Link
              to="/our-services"
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#181A17] hover:text-[#E8412C] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Explore Detailed Service Breakdown</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          {/* Colourful Asymmetric Bento Grid (No 5 plain white clones) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-6">
            {PUBLIC_SERVICES.map((service, index) => {
              const Icon = SERVICE_ICONS[service.iconName];
              const colSpanClass =
                index === 0
                  ? "lg:col-span-3"
                  : index === 1
                    ? "lg:col-span-3"
                    : "lg:col-span-2";

              const surfaceStyles: Record<
                string,
                {
                  card: string;
                  iconBox: string;
                  title: string;
                  desc: string;
                  meta: string;
                  btn: string;
                }
              > = {
                sage: {
                  card: "bg-[#9CAF88] border-[#7E9468]",
                  iconBox: "bg-[#181A17] text-[#F7F5EF]",
                  title: "text-[#181A17]",
                  desc: "text-[#181A17]/85",
                  meta: "text-[#181A17]/75",
                  btn: "bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D]",
                },
                ivory: {
                  card: "bg-[#FCFBF8] border-[#D8D2C2]",
                  iconBox: "bg-[#E8412C] text-[#F7F5EF]",
                  title: "text-[#181A17]",
                  desc: "text-[#52584D]",
                  meta: "text-[#39462D]",
                  btn: "bg-[#181A17] text-[#F7F5EF] hover:bg-[#39462D]",
                },
                charcoal: {
                  card: "bg-[#181A17] border-[#272B24]",
                  iconBox: "bg-[#9CAF88] text-[#181A17]",
                  title: "text-[#F7F5EF]",
                  desc: "text-[#F7F5EF]/80",
                  meta: "text-[#9CAF88]",
                  btn: "bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D]",
                },
                sageDeep: {
                  card: "bg-[#39462D] border-[#242D1C]",
                  iconBox: "bg-[#F7F5EF] text-[#181A17]",
                  title: "text-[#F7F5EF]",
                  desc: "text-[#F7F5EF]/85",
                  meta: "text-[#E5ECD9]",
                  btn: "bg-[#9CAF88] text-[#181A17] hover:bg-[#E5ECD9]",
                },
                coral: {
                  card: "bg-[#FDECE9] border-[#E8412C]/35",
                  iconBox: "bg-[#E8412C] text-[#F7F5EF]",
                  title: "text-[#181A17]",
                  desc: "text-[#52584D]",
                  meta: "text-[#C4301D]",
                  btn: "bg-[#181A17] text-[#F7F5EF] hover:bg-[#E8412C]",
                },
              };

              const style = surfaceStyles[service.tone];

              return (
                <article
                  key={service.id}
                  className={`${colSpanClass} rounded-3xl border p-7 flex flex-col justify-between gap-6 transition-transform duration-200 hover:-translate-y-1 ${style.card}`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <div
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${style.iconBox}`}
                      >
                        <Icon className="w-6 h-6" aria-hidden="true" />
                      </div>
                      <span
                        className={`text-xs font-mono font-semibold tabular-nums ${style.meta}`}
                      >
                        {service.number} / {service.category}
                      </span>
                    </div>

                    <h3
                      className={`font-display text-2xl font-bold tracking-tight ${style.title}`}
                    >
                      {service.number}. {service.name}
                    </h3>

                    <p
                      className={`text-sm sm:text-base leading-relaxed ${style.desc}`}
                    >
                      {service.shortDescription}
                    </p>
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-4">
                    <Link
                      to={`/reach-us?service=${encodeURIComponent(service.name)}`}
                      className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${style.btn}`}
                    >
                      <span>Enquire Now</span>
                      <ArrowRight
                        className="w-4 h-4 shrink-0"
                        aria-hidden="true"
                      />
                    </Link>
                    <Link
                      to="/our-services"
                      className={`text-xs font-semibold underline-offset-4 hover:underline ${style.meta}`}
                    >
                      Learn more
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* D. HOW IS IT GOING? — DEVELOPMENT PROCESS (Dedicated 2D Animated Illustration Section) */}
      <section className="w-full bg-gradient-to-br from-[#DCE5D2] via-[#E5ECD9] to-[#F7F5EF] border-b border-[#9CAF88]/50">
        <div className="w-full px-5 sm:px-8 lg:px-14 py-16 sm:py-24">
          {/* Desktop Two-Column Split: Left Heading + Intro | Right Large 2D Animated Illustration */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center mb-14">
            <div className="lg:col-span-6 space-y-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#E8412C]">
                <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Our Structured Delivery Workflow</span>
              </div>
              <h2 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-[#181A17] text-balance">
                How Is It Going?
              </h2>
              <p className="text-base text-[#272B24] leading-relaxed">
                {PROCESS_INTRO}
              </p>

              {/* Current Step Deliverables Preview */}
              <div className="rounded-2xl bg-[#FCFBF8] border border-[#9CAF88] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#181A17]">
                    Active Stage: {currentStep.stepNumber} — {currentStep.title}
                  </p>
                  <span className="text-xs font-mono font-semibold text-[#E8412C]">
                    Interactive Preview
                  </span>
                </div>
                <ul className="space-y-1.5">
                  {currentStep.deliverablePreview.map((item) => (
                    <li
                      key={item}
                      className="flex items-center gap-2 text-sm text-[#52584D]"
                    >
                      <CheckCircle2
                        className="w-4 h-4 text-[#7E9468] shrink-0"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="lg:col-span-6">
              <ProcessIllustration2D activeStep={activeProcessStep} />
            </div>
          </div>

          {/* 5 Connected Development Steps: Horizontal Timeline on Desktop, Vertical on Mobile */}
          <div className="relative">
            {/* Horizontal connector line on desktop */}
            <div
              aria-hidden="true"
              className="hidden lg:block absolute top-8 left-10 right-10 h-0.5 bg-[#9CAF88]"
            />

            <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
              {DEVELOPMENT_PROCESS_STEPS.map((step, index) => {
                const isActive = activeProcessStep === index;
                return (
                  <button
                    key={step.stepNumber}
                    ref={(el) => {
                      processStepRefs.current[index] = el;
                    }}
                    data-step-index={index}
                    type="button"
                    onClick={() => setActiveProcessStep(index)}
                    className={`relative z-10 text-left rounded-2xl p-5 border transition-all duration-200 flex flex-col gap-3 ${
                      isActive
                        ? "bg-[#181A17] text-[#F7F5EF] border-[#181A17] shadow-md -translate-y-0.5"
                        : "bg-[#FCFBF8] text-[#181A17] border-[#D8D2C2] hover:border-[#9CAF88] hover:bg-[#F7F5EF]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`w-9 h-9 rounded-xl font-mono text-xs font-bold flex items-center justify-center tabular-nums ${
                          isActive
                            ? "bg-[#E8412C] text-[#F7F5EF]"
                            : "bg-[#E5ECD9] text-[#181A17]"
                        }`}
                      >
                        {step.stepNumber}
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          isActive ? "text-[#9CAF88]" : "text-[#52584D]"
                        }`}
                      >
                        {isActive ? "Highlighted" : "Select stage"}
                      </span>
                    </div>

                    <h3
                      className={`font-display text-base font-bold ${
                        isActive ? "text-[#F7F5EF]" : "text-[#181A17]"
                      }`}
                    >
                      {step.stepNumber} — {step.title}
                    </h3>

                    <p
                      className={`text-xs sm:text-sm leading-relaxed ${
                        isActive ? "text-[#F7F5EF]/80" : "text-[#52584D]"
                      }`}
                    >
                      {step.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* E. WHY CHOOSE AETERNA TECH LABS? */}
      <section className="w-full bg-[#9CAF88] border-b border-[#7E9468]">
        <div className="w-full px-5 sm:px-8 lg:px-14 py-16 sm:py-22">
          <div className="max-w-2xl mb-12 space-y-3">
            <p className="text-sm font-bold text-[#181A17] underline decoration-[#E8412C] decoration-2 underline-offset-4">
              Why Partner With Us
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#181A17] text-balance">
              Why Choose Aeterna Tech Labs?
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {WHY_CHOOSE_POINTS.map((point, idx) => {
              const Icon = WHY_ICONS[idx % WHY_ICONS.length];
              const isCoral = point.accent === "coral";
              return (
                <div
                  key={point.title}
                  className="rounded-2xl bg-[#F7F5EF] border border-[#181A17]/15 p-6 flex items-start gap-4 transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                      isCoral
                        ? "bg-[#E8412C] text-[#F7F5EF]"
                        : "bg-[#181A17] text-[#9CAF88]"
                    }`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-display text-lg font-bold text-[#181A17]">
                      {point.title}
                    </h3>
                    <p className="text-sm text-[#52584D] leading-relaxed">
                      {point.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* F. CONTACT CALL-TO-ACTION */}
      <section className="w-full bg-[#E8412C] text-[#F7F5EF]">
        <div className="w-full px-5 sm:px-8 lg:px-14 py-16 sm:py-20">
          <div className="rounded-3xl bg-[#181A17] border border-[#F7F5EF]/15 p-8 sm:p-12 lg:p-14 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="space-y-3 max-w-2xl">
              <p className="text-sm font-semibold text-[#9CAF88]">
                Ready When You Are
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#F7F5EF] text-balance">
                Have an Idea? Let&apos;s Build Something Great Together.
              </h2>
              <p className="text-base text-[#F7F5EF]/80 leading-relaxed">
                Let&apos;s discuss your business requirements and find the right
                digital solution for your goals.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 shrink-0">
              <Link
                to="/reach-us"
                className="inline-flex items-center gap-2 px-7 py-4 rounded-xl text-sm font-bold text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Start Your Project</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
              <Link
                to="/our-services"
                className="inline-flex items-center gap-2 px-6 py-4 rounded-xl text-sm font-semibold text-[#181A17] bg-[#9CAF88] hover:bg-[#E5ECD9] transition-colors whitespace-nowrap shrink-0"
              >
                <span>View Services</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
