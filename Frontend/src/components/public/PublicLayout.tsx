import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import {
  ArrowRight,
  Globe,
  Mail,
  MapPin,
  Menu,
  Phone,
  Share2,
  X,
} from "lucide-react";
import { BrandMark } from "../ui/BrandMark";
import { CONTACT_PLACEHOLDERS, PUBLIC_SERVICES } from "../../data/mockData";

const LinkedinIcon = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
    <rect width="4" height="12" x="2" y="9" />
    <circle cx="4" cy="4" r="2" />
  </svg>
);

const PUBLIC_NAV_LINKS = [
  { label: "Home", to: "/" },
  { label: "Our Services", to: "/our-services" },
  { label: "Career", to: "/career" },
  { label: "Reach Us", to: "/reach-us" },
];

export function PublicLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-dvh w-full flex flex-col bg-[#F7F5EF] text-[#181A17] overflow-x-hidden">
      {/* Top Bar Contract: [Brand Wordmark] — [4 nav links] — [Contact Us CTA] */}
      <header className="fixed top-0 left-0 right-0 z-40 w-full bg-[#F7F5EF]/95 backdrop-blur-md border-b border-[#D8D2C2]">
        <div className="w-full px-5 sm:px-8 lg:px-14 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="focus-visible:outline-2 focus-visible:outline-[#E8412C] rounded-md shrink-0"
            aria-label="Aeterna Tech Labs Home"
          >
            <BrandMark tone="dark" />
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-8 text-sm font-medium"
          >
            {PUBLIC_NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) =>
                  `relative py-1 whitespace-nowrap shrink-0 transition-colors duration-150 ${
                    isActive
                      ? "text-[#E8412C] font-semibold"
                      : "text-[#181A17]/80 hover:text-[#181A17]"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span>{item.label}</span>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 right-0 -bottom-1 h-0.5 bg-[#E8412C] rounded-full"
                      />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/reach-us"
              className="hidden sm:inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 shadow-sm focus-visible:outline-2 focus-visible:outline-[#181A17]"
            >
              <span>Contact Us</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="md:hidden p-2.5 rounded-lg bg-[#E5ECD9] text-[#181A17] hover:bg-[#9CAF88]/50 transition-colors"
              aria-label={
                mobileOpen ? "Close navigation menu" : "Open navigation menu"
              }
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden border-t border-[#D8D2C2] bg-[#FCFBF8] px-5 py-4 space-y-1.5">
            {PUBLIC_NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `block px-4 py-3 rounded-xl text-sm font-semibold transition-colors ${
                    isActive
                      ? "bg-[#9CAF88] text-[#181A17]"
                      : "text-[#181A17] hover:bg-[#E5ECD9]"
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <div className="pt-2">
              <Link
                to="/reach-us"
                onClick={() => setMobileOpen(false)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] transition-colors"
              >
                <span>Contact Us</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full pt-16">
        <Outlet />
      </main>

      {/* Rich Full-Width Footer */}
      <footer className="w-full bg-[#181A17] text-[#F7F5EF] border-t border-[#39462D]">
        <div className="w-full px-5 sm:px-8 lg:px-14 py-16">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
            {/* Brand + Description */}
            <div className="lg:col-span-4 space-y-4">
              <BrandMark tone="light" />
              <p className="text-sm text-[#F7F5EF]/80 leading-relaxed max-w-sm">
                Aeterna Tech Labs builds modern websites, mobile applications,
                e-commerce platforms, and scalable digital solutions designed to
                move businesses forward.
              </p>
              <div className="flex items-center gap-2.5 pt-1">
                <a
                  href="https://www.linkedin.com/company/aeterna-tech-labs/about/"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Visit Aeterna Tech Labs on LinkedIn"
                  aria-label="Visit Aeterna Tech Labs on LinkedIn"
                  className="w-9 h-9 rounded-lg bg-[#272B24] border border-[#9CAF88]/30 text-[#9CAF88] hover:bg-[#9CAF88] hover:text-[#181A17] flex items-center justify-center transition-colors"
                >
                  <LinkedinIcon className="w-4 h-4" />
                </a>

                <a
                  href="https://www.aeternatechlabs.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Visit Aeterna Tech Labs"
                  aria-label="Visit Aeterna Tech Labs website"
                  className="w-9 h-9 rounded-lg bg-[#272B24] border border-[#9CAF88]/30 text-[#9CAF88] hover:bg-[#9CAF88] hover:text-[#181A17] flex items-center justify-center transition-colors"
                >
                  <Globe className="w-4 h-4" />
                </a>
                <a
                  href="#social-share"
                  onClick={(e) => e.preventDefault()}
                  title="Social Channels (Configurable Placeholder)"
                  aria-label="Social link placeholder"
                  className="w-9 h-9 rounded-lg bg-[#272B24] border border-[#9CAF88]/30 text-[#9CAF88] hover:bg-[#E8412C] hover:border-[#E8412C] hover:text-[#F7F5EF] flex items-center justify-center transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                </a>
              </div>
            </div>

            {/* Quick Navigation */}
            <div className="lg:col-span-2">
              <h3 className="text-sm font-bold text-[#9CAF88] mb-4">
                Quick Links
              </h3>
              <ul className="space-y-2.5 text-sm text-[#F7F5EF]/80">
                {PUBLIC_NAV_LINKS.map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      className="hover:text-[#E8412C] transition-colors inline-flex items-center gap-1.5"
                    >
                      <span>{item.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Our Five Services */}
            <div className="lg:col-span-3">
              <h3 className="text-sm font-bold text-[#9CAF88] mb-4">
                Our Services
              </h3>
              <ul className="space-y-2.5 text-sm text-[#F7F5EF]/80">
                {PUBLIC_SERVICES.map((srv) => (
                  <li key={srv.id}>
                    <Link
                      to={`/reach-us?service=${encodeURIComponent(srv.name)}`}
                      className="hover:text-[#9CAF88] transition-colors"
                    >
                      {srv.number}. {srv.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Contact Placeholders */}
            <div className="lg:col-span-3 space-y-3">
              <h3 className="text-sm font-bold text-[#9CAF88] mb-4">
                Contact Details
              </h3>
              <div className="flex items-start gap-2.5 text-sm text-[#F7F5EF]/80">
                <Mail
                  className="w-4 h-4 text-[#E8412C] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span className="break-all">{CONTACT_PLACEHOLDERS.email}</span>
              </div>
              <div className="flex items-start gap-2.5 text-sm text-[#F7F5EF]/80">
                <Phone
                  className="w-4 h-4 text-[#9CAF88] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{CONTACT_PLACEHOLDERS.phone}</span>
              </div>
              <div className="flex items-start gap-2.5 text-sm text-[#F7F5EF]/80">
                <MapPin
                  className="w-4 h-4 text-[#9CAF88] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{CONTACT_PLACEHOLDERS.address}</span>
              </div>
              <div className="pt-2">
                <Link
                  to="/reach-us"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-[#F7F5EF] bg-[#E8412C] hover:bg-[#C4301D] transition-colors"
                >
                  <span>Start Your Project</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>

          {/* Bottom Legal Row */}
          <div className="mt-12 pt-6 border-t border-[#F7F5EF]/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#F7F5EF]/60">
            <p>
              © {new Date().getFullYear()} Aeterna Tech Labs. All rights
              reserved.
            </p>
            <div className="flex items-center gap-5">
              <span>Contact placeholders are configurable for deployment</span>
              <span aria-hidden="true">·</span>
              <Link
                to="/admin/login"
                className="text-[#9CAF88] hover:text-[#F7F5EF] transition-colors"
              >
                Admin Console
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
