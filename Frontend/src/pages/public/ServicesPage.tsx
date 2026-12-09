import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  LayoutTemplate,
  MonitorSmartphone,
  Palette,
  ShoppingCart,
  Smartphone,
} from 'lucide-react';
import { PUBLIC_SERVICES } from '../../data/mockData';
import { AGENCY_MEDIA } from '../../assets/mediaConfig';
import { SafeImage } from '../../components/ui/SafeImage';

const SERVICE_ICONS = {
  Smartphone,
  MonitorSmartphone,
  ShoppingCart,
  LayoutTemplate,
  Palette,
};

export function ServicesPage() {
  return (
    <div className="w-full overflow-x-hidden">
      {/* Hero Banner */}
      <section className="w-full bg-[#E5ECD9] border-b border-[#9CAF88]/50">
        <div className="w-full px-5 sm:px-8 lg:px-14 py-16 sm:py-22">
          <div className="max-w-3xl space-y-4">
            <p className="text-sm font-semibold text-[#E8412C]">What We Build</p>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-[#181A17] text-balance">
              Our Services
            </h1>
            <p className="text-base sm:text-lg text-[#272B24] leading-relaxed">
              We focus on five core digital capabilities—craft-driven websites, mobile
              applications, scalable e-commerce stores, and easy-to-manage content platforms tailored
              to real business goals.
            </p>
          </div>

          {/* Quick Jump Links */}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {PUBLIC_SERVICES.map((srv) => (
              <a
                key={srv.id}
                href={`#${srv.id}`}
                className="px-4 py-2 rounded-xl bg-[#FCFBF8] border border-[#9CAF88]/60 text-xs sm:text-sm font-semibold text-[#181A17] hover:bg-[#181A17] hover:text-[#F7F5EF] transition-colors whitespace-nowrap"
              >
                {srv.number}. {srv.name}
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Five Alternating Service Sections */}
      {PUBLIC_SERVICES.map((service, index) => {
        const Icon = SERVICE_ICONS[service.iconName];
        const media = AGENCY_MEDIA[service.imageKey];
        const isReversed = index % 2 === 1;

        const sectionThemes = [
          {
            bg: 'bg-[#F7F5EF] border-b border-[#D8D2C2]',
            frame: 'bg-[#9CAF88] border-[#7E9468]',
            heading: 'text-[#181A17]',
            body: 'text-[#52584D]',
            card: 'bg-[#FCFBF8] border-[#D8D2C2]',
            icon: 'bg-[#E8412C] text-[#F7F5EF]',
            btn: 'bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D]',
          },
          {
            bg: 'bg-[#9CAF88] border-b border-[#7E9468]',
            frame: 'bg-[#181A17] border-[#272B24]',
            heading: 'text-[#181A17]',
            body: 'text-[#181A17]/85',
            card: 'bg-[#F7F5EF] border-[#181A17]/15',
            icon: 'bg-[#181A17] text-[#9CAF88]',
            btn: 'bg-[#181A17] text-[#F7F5EF] hover:bg-[#E8412C]',
          },
          {
            bg: 'bg-[#181A17] border-b border-[#272B24]',
            frame: 'bg-[#39462D] border-[#9CAF88]/30',
            heading: 'text-[#F7F5EF]',
            body: 'text-[#F7F5EF]/80',
            card: 'bg-[#272B24] border-[#9CAF88]/25',
            icon: 'bg-[#E8412C] text-[#F7F5EF]',
            btn: 'bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D]',
          },
          {
            bg: 'bg-[#E5ECD9] border-b border-[#9CAF88]/50',
            frame: 'bg-[#FCFBF8] border-[#9CAF88]/60',
            heading: 'text-[#181A17]',
            body: 'text-[#272B24]',
            card: 'bg-[#FCFBF8] border-[#9CAF88]/60',
            icon: 'bg-[#39462D] text-[#F7F5EF]',
            btn: 'bg-[#E8412C] text-[#F7F5EF] hover:bg-[#C4301D]',
          },
          {
            bg: 'bg-[#FDECE9] border-b border-[#E8412C]/25',
            frame: 'bg-[#181A17] border-[#181A17]',
            heading: 'text-[#181A17]',
            body: 'text-[#52584D]',
            card: 'bg-[#FCFBF8] border-[#E8412C]/25',
            icon: 'bg-[#E8412C] text-[#F7F5EF]',
            btn: 'bg-[#181A17] text-[#F7F5EF] hover:bg-[#E8412C]',
          },
        ];

        const theme = sectionThemes[index % sectionThemes.length];

        return (
          <section id={service.id} key={service.id} className={`w-full ${theme.bg}`}>
            <div className="w-full px-5 sm:px-8 lg:px-14 py-16 sm:py-22">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
                {/* Visual Column */}
                <div className={`lg:col-span-6 ${isReversed ? 'lg:order-2' : ''}`}>
                  <div className={`rounded-3xl border p-4 ${theme.frame}`}>
                    <SafeImage
                      src={media.src}
                      alt={media.alt}
                      containerClassName="w-full aspect-[4/3] rounded-2xl"
                      className="w-full h-full object-cover"
                    />
                    <div className="mt-3 flex items-center justify-between px-2 text-xs font-medium">
                      <span
                        className={
                          index === 1 || index === 2 || index === 4
                            ? 'text-[#F7F5EF]'
                            : 'text-[#181A17]'
                        }
                      >
                        {media.caption}
                      </span>
                      <span className="font-mono text-[#E8412C] bg-[#F7F5EF] px-2.5 py-0.5 rounded-md font-semibold">
                        {service.number}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Content Column */}
                <div className={`lg:col-span-6 space-y-6 ${isReversed ? 'lg:order-1' : ''}`}>
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${theme.icon}`}
                    >
                      <Icon className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <div>
                      <p
                        className={`text-xs font-mono font-semibold uppercase tracking-wider ${
                          index === 2 ? 'text-[#9CAF88]' : 'text-[#E8412C]'
                        }`}
                      >
                        Service {service.number} · {service.category}
                      </p>
                      <h2
                        className={`font-display text-3xl sm:text-4xl font-bold tracking-tight ${theme.heading}`}
                      >
                        {service.name}
                      </h2>
                    </div>
                  </div>

                  <p className={`text-base sm:text-lg leading-relaxed ${theme.body}`}>
                    {service.fullDescription}
                  </p>

                  <div className={`rounded-2xl border p-5 space-y-3 ${theme.card}`}>
                    <p
                      className={`text-xs font-bold uppercase tracking-wider ${
                        index === 2 ? 'text-[#9CAF88]' : 'text-[#39462D]'
                      }`}
                    >
                      Key Deliverables & Benefits
                    </p>
                    <ul className="space-y-2.5">
                      {service.deliverables.map((item) => (
                        <li
                          key={item}
                          className={`flex items-start gap-2.5 text-sm ${
                            index === 2 ? 'text-[#F7F5EF]' : 'text-[#181A17]'
                          }`}
                        >
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              index === 2 ? 'text-[#9CAF88]' : 'text-[#E8412C]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                    <Link
                      to={`/reach-us?service=${encodeURIComponent(service.name)}`}
                      className={`inline-flex items-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${theme.btn}`}
                    >
                      <span>Enquire Now</span>
                      <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                    </Link>

                    <span
                      className={`inline-flex items-center gap-2 text-xs font-semibold ${theme.body}`}
                    >
                      <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Typical delivery: {service.engagementWindow}</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        );
      })}

      {/* Final Contact CTA */}
      <section className="w-full bg-[#E8412C] text-[#F7F5EF]">
        <div className="w-full px-5 sm:px-8 lg:px-14 py-16">
          <div className="rounded-3xl bg-[#181A17] p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F7F5EF]">
                Not sure which service combination fits your roadmap?
              </h2>
              <p className="text-sm sm:text-base text-[#F7F5EF]/80">
                Share your goals and our product team will recommend the clearest path forward.
              </p>
            </div>
            <Link
              to="/reach-us"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl text-sm font-bold text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Start Your Project</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
